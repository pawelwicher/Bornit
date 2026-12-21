// Klient Ollamy: rozmowa przez /api/generate w trybie raw (ChatML składamy sami, patrz chatml.ts),
// pole format dla JSON Schema, /api/tags i rozgrzewanie modelu.
// fetch można podmienić, więc testy działają bez Ollamy.
import { renderChatMl, type ChatMessage } from './chatml.ts';

export interface ChatOptions {
  /** JSON Schema odpowiedzi. Ollama nie pozwoli modelowi wyjść poza schemat. */
  format?: object;
  temperature?: number;
  numPredict?: number;
  timeoutMs: number;
}

export type OllamaErrorKind = 'timeout' | 'unavailable' | 'http' | 'bad_response';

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
    let res: Response;
    try {
      const req: RequestInit = { method: init.method, signal: AbortSignal.timeout(init.timeoutMs) };
      if (init.body) {
        req.body = JSON.stringify(init.body);
        req.headers = { 'content-type': 'application/json' };
      }
      res = await this.fetchFn(`${this.url}${path}`, req);
    } catch (e) {
      const name = (e as Error).name;
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new OllamaError('timeout', `Ollama nie odpowiedziała w ${init.timeoutMs} ms`, { cause: e });
      }
      throw new OllamaError('unavailable', `Ollama nie odpowiada pod adresem ${this.url}`, { cause: e });
    }
    const text = await res.text();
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
