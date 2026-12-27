// Tekst gracza → wartość z zamkniętej listy. Jedno wywołanie Bielika ze schematem odpowiedzi.
//
// Schemat pilnuje kształtu odpowiedzi w Ollamie, a `read` sprawdza ją jeszcze raz w kodzie.
// Porażka (za wolno, brak Ollamy, zła odpowiedź) to zwykły wynik, nie wyjątek: gra idzie wtedy dalej
// bez Bielika, a powód trafia do logu.
import { OllamaError, type OllamaClient } from './ollama.ts';

/** Odczytana odpowiedź albo opis tego, co w niej jest nie tak. */
export type Read<T> = { value: T } | { error: string };

export interface ClassifyRequest<T> {
  prompt: string;
  /** Słowa gracza. Idą osobną wiadomością `user`, nigdy do promptu. */
  input: string;
  /** JSON Schema odpowiedzi. */
  schema: object;
  read: (data: unknown) => Read<T>;
  numPredict: number;
  timeoutMs: number;
}

export type Classified<T> =
  | { ok: true; value: T; raw: string; ms: number; promptTokens: number }
  | { ok: false; reason: 'timeout' | 'unavailable' | 'invalid'; detail: string; ms: number; raw?: string };

export async function classify<T>(client: OllamaClient, req: ClassifyRequest<T>): Promise<Classified<T>> {
  const t0 = performance.now();
  try {
    const { content, ms, promptTokens } = await client.chat(
      [{ role: 'system', content: req.prompt }, { role: 'user', content: req.input }],
      { format: req.schema, temperature: 0, numPredict: req.numPredict, timeoutMs: req.timeoutMs },
    );
    const r = readJson(content, req.read);
    if ('error' in r) return { ok: false, reason: 'invalid', detail: r.error, raw: content, ms };
    return { ok: true, value: r.value, raw: content, ms, promptTokens };
  } catch (e) {
    if (!(e instanceof OllamaError)) throw e;
    const reason = e.kind === 'timeout' || e.kind === 'unavailable' ? e.kind : 'invalid';
    return { ok: false, reason, detail: e.message, ms: Math.round(performance.now() - t0) };
  }
}

function readJson<T>(content: string, read: (data: unknown) => Read<T>): Read<T> {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    return { error: 'odpowiedź nie jest JSON-em' };
  }
  return read(data);
}
