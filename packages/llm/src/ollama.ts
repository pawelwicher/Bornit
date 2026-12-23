// Klient Ollamy: rozmowa przez /api/generate w trybie raw (ChatML składamy sami, patrz chatml.ts),
// pole format dla JSON Schema, strumień dla narratora, /api/tags i rozgrzewanie modelu.
// fetch można podmienić, więc testy działają bez Ollamy.
import { renderChatMl, type ChatMessage } from './chatml.ts';

export interface ChatOptions {
  /** JSON Schema odpowiedzi. Ollama nie pozwoli modelowi wyjść poza schemat. */
  format?: object;
  temperature?: number;
  numPredict?: number;
  timeoutMs: number;
}

export interface StreamOptions {
  temperature?: number;
  numPredict?: number;
  /** JSON Schema odpowiedzi (np. `{ akcja, mowa }` postaci). Tekst nadal płynie fragmentami. */
  format?: object;
  /** Limit czasu do pierwszego fragmentu tekstu. */
  firstTokenTimeoutMs: number;
  /** Limit czasu całej odpowiedzi. */
  totalTimeoutMs: number;
  /** Przerwanie z zewnątrz, np. gracz zamknął kartę: strumień kończy się błędem `aborted`. */
  signal?: AbortSignal;
}

export type StreamEvent =
  | { type: 'text'; text: string }
  | { type: 'done'; ms: number; firstTokenMs: number | null; promptTokens: number; outputTokens: number };

export type OllamaErrorKind = 'timeout' | 'unavailable' | 'http' | 'bad_response' | 'aborted';

export class OllamaError extends Error {
  override name = 'OllamaError';
  readonly kind: OllamaErrorKind;
  constructor(kind: OllamaErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.kind = kind;
  }
}

export interface OllamaClientOptions {
  url: string;
  model: string;
  keepAlive: string;
  numCtx: number;
  fetch?: typeof fetch;
}

export class OllamaClient {
  readonly url: string;
  readonly model: string;
  private readonly keepAlive: string;
  private readonly numCtx: number;
  private readonly fetchFn: typeof fetch;

  constructor(opts: OllamaClientOptions) {
    this.url = opts.url.replace(/\/+$/, '');
    this.model = opts.model;
    this.keepAlive = opts.keepAlive;
    this.numCtx = opts.numCtx;
    this.fetchFn = opts.fetch ?? globalThis.fetch;
  }

  private async request(path: string, init: { method: 'GET' | 'POST'; body?: object; timeoutMs: number }): Promise<unknown> {
    // Limit czasu obejmuje też czytanie ciała odpowiedzi, więc błędy obu kroków zamieniamy tak samo.
    const failure = (e: unknown, message: string) => {
      const name = e instanceof Error ? e.name : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        return new OllamaError('timeout', `Ollama nie odpowiedziała w ${init.timeoutMs} ms`, { cause: e });
      }
      return new OllamaError('unavailable', message, { cause: e });
    };
    let res: Response;
    try {
      const req: RequestInit = { method: init.method, signal: AbortSignal.timeout(init.timeoutMs) };
      if (init.body) {
        req.body = JSON.stringify(init.body);
        req.headers = { 'content-type': 'application/json' };
      }
      res = await this.fetchFn(`${this.url}${path}`, req);
    } catch (e) {
      throw failure(e, `Ollama nie odpowiada pod adresem ${this.url}`);
    }
    let text: string;
    try {
      text = await res.text();
    } catch (e) {
      throw failure(e, 'Ollama przerwała odpowiedź');
    }
    if (!res.ok) throw new OllamaError('http', `Ollama: HTTP ${res.status} ${text.slice(0, 200)}`);
    try {
      return JSON.parse(text);
    } catch (e) {
      throw new OllamaError('bad_response', 'Ollama zwróciła coś, co nie jest JSON-em', { cause: e });
    }
  }

  /**
   * Jedno wywołanie modelu bez strumienia. Zwraca treść odpowiedzi, czas i liczbę tokenów promptu.
   * Zakłada model w formacie ChatML (Bielik v3).
   */
  async chat(messages: ChatMessage[], opts: ChatOptions): Promise<{ content: string; ms: number; promptTokens: number }> {
    const t0 = performance.now();
    const options: Record<string, number> = { num_ctx: this.numCtx };
    if (opts.temperature !== undefined) options['temperature'] = opts.temperature;
    if (opts.numPredict !== undefined) options['num_predict'] = opts.numPredict;
    const body: Record<string, unknown> = {
      model: this.model, prompt: renderChatMl(messages), raw: true, stream: false, keep_alive: this.keepAlive, options,
    };
    if (opts.format) body['format'] = opts.format;
    const data = await this.request('/api/generate', { method: 'POST', body, timeoutMs: opts.timeoutMs }) as {
      response?: unknown;
      prompt_eval_count?: unknown;
    };
    const content = data.response;
    if (typeof content !== 'string') throw new OllamaError('bad_response', 'Brak pola response w odpowiedzi Ollamy');
    const promptTokens = typeof data.prompt_eval_count === 'number' ? data.prompt_eval_count : 0;
    return { content, ms: Math.round(performance.now() - t0), promptTokens };
  }

  /**
   * Odpowiedź modelu kawałek po kawałku. Przerwanie pętli `for await` (np. gdy strażnik odrzuci
   * zdanie) zamyka połączenie, a Ollama przestaje generować.
   */
  async *stream(messages: ChatMessage[], opts: StreamOptions): AsyncGenerator<StreamEvent> {
    const t0 = performance.now();
    const controller = new AbortController();
    let timedOut: 'first' | 'total' | null = null;
    const abortAfter = (ms: number, which: 'first' | 'total') => setTimeout(() => {
      timedOut = which;
      controller.abort();
    }, ms);
    let firstTimer: ReturnType<typeof setTimeout> | null = abortAfter(opts.firstTokenTimeoutMs, 'first');
    const totalTimer = abortAfter(opts.totalTimeoutMs, 'total');
    const timeoutError = (e: unknown) => new OllamaError('timeout', timedOut === 'first'
      ? `Bielik nie zaczął odpowiadać w ${opts.firstTokenTimeoutMs} ms`
      : `Bielik nie skończył odpowiedzi w ${opts.totalTimeoutMs} ms`, { cause: e });
    const abortedError = (e: unknown) => new OllamaError('aborted', 'Tura przerwana, zanim Bielik skończył', { cause: e });
    const external = opts.signal;
    /** Błąd połączenia (przy wysyłaniu albo czytaniu odpowiedzi) jako błąd Ollamy. */
    const transportError = (e: unknown, message: string) => {
      if (external?.aborted) return abortedError(e);
      if (timedOut) return timeoutError(e);
      return new OllamaError('unavailable', message, { cause: e });
    };
    const onAbort = () => controller.abort();
    external?.addEventListener('abort', onAbort, { once: true });
    if (external?.aborted) controller.abort();

    const options: Record<string, number> = { num_ctx: this.numCtx };
    if (opts.temperature !== undefined) options['temperature'] = opts.temperature;
    if (opts.numPredict !== undefined) options['num_predict'] = opts.numPredict;
    try {
      let res: Response;
      try {
        res = await this.fetchFn(`${this.url}/api/generate`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: this.model, prompt: renderChatMl(messages), raw: true, stream: true, keep_alive: this.keepAlive, options,
            ...(opts.format ? { format: opts.format } : {}),
          }),
          signal: controller.signal,
        });
      } catch (e) {
        throw transportError(e, `Ollama nie odpowiada pod adresem ${this.url}`);
      }
      if (!res.ok) {
        let detail: string;
        try {
          detail = (await res.text()).slice(0, 200);
        } catch (e) {
          throw transportError(e, 'Ollama przerwała odpowiedź');
        }
        throw new OllamaError('http', `Ollama: HTTP ${res.status} ${detail}`);
      }
      if (!res.body) throw new OllamaError('bad_response', 'Ollama nie zwróciła strumienia');

      // Odpowiedź to JSON wiersz po wierszu: { response, done, … }.
      const decoder = new TextDecoder();
      let buffer = '';
      let firstTokenMs: number | null = null;
      try {
        for await (const chunk of res.body) {
          buffer += decoder.decode(chunk, { stream: true });
          let nl: number;
          while ((nl = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (!line) continue;
            let data: { response?: unknown; done?: unknown; error?: unknown; prompt_eval_count?: unknown; eval_count?: unknown };
            try {
              data = JSON.parse(line) as typeof data;
            } catch (e) {
              throw new OllamaError('bad_response', 'Ollama zwróciła w strumieniu coś, co nie jest JSON-em', { cause: e });
            }
            if (typeof data.error === 'string') throw new OllamaError('http', `Ollama: ${data.error}`);
            if (typeof data.response === 'string' && data.response !== '') {
              if (firstTimer) { clearTimeout(firstTimer); firstTimer = null; }
              firstTokenMs ??= Math.round(performance.now() - t0);
              yield { type: 'text', text: data.response };
            }
            if (data.done === true) {
              yield {
                type: 'done',
                ms: Math.round(performance.now() - t0),
                firstTokenMs,
                promptTokens: typeof data.prompt_eval_count === 'number' ? data.prompt_eval_count : 0,
                outputTokens: typeof data.eval_count === 'number' ? data.eval_count : 0,
              };
              return;
            }
          }
        }
      } catch (e) {
        if (e instanceof OllamaError) throw e;
        throw transportError(e, 'Ollama przerwała odpowiedź');
      }
      throw new OllamaError('bad_response', 'Strumień Ollamy skończył się bez done');
    } finally {
      external?.removeEventListener('abort', onAbort);
      if (firstTimer) clearTimeout(firstTimer);
      clearTimeout(totalTimer);
      // Gdy odbiorca przerwał pętlę wcześniej, zamykamy połączenie, żeby Ollama przestała liczyć.
      controller.abort();
    }
  }

  /** Nazwy modeli zainstalowanych w Ollamie. */
  async listModels(timeoutMs = 3000): Promise<string[]> {
    const data = await this.request('/api/tags', { method: 'GET', timeoutMs }) as { models?: { name?: unknown }[] };
    return (data.models ?? []).map((m) => m.name).filter((n): n is string => typeof n === 'string');
  }

  /** Ładuje model do pamięci karty (pusty prompt), żeby pierwsze polecenie gracza nie czekało. */
  async warmup(timeoutMs: number): Promise<number> {
    const t0 = performance.now();
    await this.request('/api/generate', {
      method: 'POST',
      body: {
        model: this.model, stream: false, keep_alive: this.keepAlive, options: { num_ctx: this.numCtx },
      },
      timeoutMs,
    });
    return Math.round(performance.now() - t0);
  }
}
