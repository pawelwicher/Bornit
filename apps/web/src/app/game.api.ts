// Rozmowa z serwerem gry (apps/server) według @bornit/protocol. Tura płynie jako NDJSON,
// więc zdarzenia oddajemy w miarę, jak przychodzą.
import type { ErrorResponse, GameSnapshot, ServerEvent, TurnRequest } from '@bornit/protocol';
import { readNdjson } from './ndjson';

export class ApiError extends Error {
  override name = 'ApiError';
  /** Kod HTTP albo 0, gdy serwer nie odpowiada. */
  readonly status: number;

  constructor(status: number, message = '') {
    super(message);
    this.status = status;
  }

  /**
   * Odpowiedź nie przyszła od serwera gry: brak połączenia albo pusty 502 z proxy ng serve, gdy serwer gry
   * nie działa. Serwer gry przy każdym błędzie podaje tekst dla gracza.
   */
  get unreachable(): boolean {
    return this.status === 0 || ([502, 503, 504].includes(this.status) && this.message === '');
  }
}

/** To, czego potrzebuje stan gry. Testy podstawiają tu własny serwer. */
export interface GameServer {
  newGame(): AsyncIterable<ServerEvent>;
  turn(session: string, input: string): AsyncIterable<ServerEvent>;
  snapshot(session: string): Promise<GameSnapshot>;
}

export class GameApi implements GameServer {
  private readonly fetchFn: typeof fetch;
  private readonly base: string;

  constructor(fetchFn: typeof fetch, base = '/api') {
    this.fetchFn = fetchFn;
    this.base = base;
  }

  newGame(): AsyncGenerator<ServerEvent> {
    return this.events('/games');
  }

  turn(session: string, input: string): AsyncGenerator<ServerEvent> {
    return this.events(`/games/${encodeURIComponent(session)}/turns`, { input } satisfies TurnRequest);
  }

  async snapshot(session: string): Promise<GameSnapshot> {
    const res = await this.request('GET', `/games/${encodeURIComponent(session)}`);
    return (await res.json()) as GameSnapshot;
  }

  private async *events(path: string, body?: object): AsyncGenerator<ServerEvent> {
    const res = await this.request('POST', path, body);
    if (!res.body) throw new ApiError(0);
    try {
      yield* readNdjson<ServerEvent>(res.body);
    } catch (e) {
      // Zły JSON to błąd serwera, a urwany strumień to zerwane połączenie.
      throw e instanceof SyntaxError ? new ApiError(500) : new ApiError(0, String(e));
    }
  }

  private async request(method: string, path: string, body?: object): Promise<Response> {
    let res: Response;
    try {
      res = await this.fetchFn(
        this.base + path,
        body === undefined
          ? { method }
          : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
      );
    } catch (e) {
      throw new ApiError(0, String(e));
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as Partial<ErrorResponse> | null;
      throw new ApiError(res.status, typeof data?.error === 'string' ? data.error : '');
    }
    return res;
  }
}
