// Sesje gry w pamięci serwera. Gra jest lokalna i dla jednej osoby, więc wystarczy kilka sesji
// naraz (karty przeglądarki); najdawniej używana wypada z pamięci, gdy brakuje miejsca. Każda gra
// jest też zapisana na dysku (saves.ts), więc sesja spoza pamięci wraca stamtąd przy pierwszym pytaniu.
import { randomUUID } from 'node:crypto';
import type { GameState } from '@bornit/engine';
import type { SavedGame } from './saves.ts';

export interface Session {
  readonly id: string;
  state: GameState;
  /** Trwa tura: następne polecenie musi poczekać (jeden Bielik, jedna opowieść naraz). */
  busy: boolean;
  lastUsed: number;
  /** Grafiki, które gracz już widział: tylko je serwer wydaje (nazwy dalszych wariantów nie wyciekną). */
  seenScenes: Set<string>;
}

/** Skąd wziąć grę, której nie ma w pamięci. Null: nie ma takiej gry albo nie da się jej wczytać. */
export type SessionLoader = (id: string) => Promise<SavedGame | null>;

export class Sessions {
  private readonly byId = new Map<string, Session>();
  /** Gry właśnie wczytywane z dysku: dwa pytania naraz dostają tę samą sesję. */
  private readonly loading = new Map<string, Promise<Session | undefined>>();
  private readonly max: number;
  private readonly loader: SessionLoader | null;
  private readonly now: () => number;

  constructor(max: number, loader: SessionLoader | null = null, now: () => number = Date.now) {
    this.max = max;
    this.loader = loader;
    this.now = now;
  }

  get size(): number {
    return this.byId.size;
  }

  create(state: GameState): Session {
    return this.add({ id: randomUUID(), state, busy: false, lastUsed: this.now(), seenScenes: new Set() });
  }

  /** Sesja z pamięci albo z dysku. */
  async get(id: string): Promise<Session | undefined> {
    const session = this.byId.get(id);
    if (session) {
      session.lastUsed = this.now();
      return session;
    }
    if (!this.loader) return undefined;
    let pending = this.loading.get(id);
    if (!pending) {
      pending = this.load(id).finally(() => this.loading.delete(id));
      this.loading.set(id, pending);
    }
    return pending;
  }

  private async load(id: string): Promise<Session | undefined> {
    const saved = await this.loader?.(id);
    if (!saved) return undefined;
    // W czasie czytania pliku sesja mogła już wrócić do pamięci inną drogą.
    return this.byId.get(id) ?? this.add({
      id, state: saved.state, busy: false, lastUsed: this.now(), seenScenes: new Set(saved.seenScenes),
    });
  }

  private add(session: Session): Session {
    this.evict();
    this.byId.set(session.id, session);
    return session;
  }

  /** Robi miejsce na nową sesję. Sesji w trakcie tury nie usuwa. */
  private evict(): void {
    while (this.byId.size >= this.max) {
      let oldest: Session | null = null;
      for (const s of this.byId.values()) {
        if (!s.busy && (oldest === null || s.lastUsed < oldest.lastUsed)) oldest = s;
      }
      if (oldest === null) return;
      this.byId.delete(oldest.id);
    }
  }
}
