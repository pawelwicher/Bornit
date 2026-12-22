// Sesje gry w pamięci serwera. Gra jest lokalna i dla jednej osoby, więc wystarczy kilka sesji
// naraz (karty przeglądarki); najdawniej używana wypada, gdy brakuje miejsca. Restart serwera
// kończy wszystkie gry: zapis do slotów przyjdzie w późniejszym kamieniu milowym.
import { randomUUID } from 'node:crypto';
import type { GameState } from '@bornit/engine';

export interface Session {
  readonly id: string;
  state: GameState;
  /** Trwa tura: następne polecenie musi poczekać (jeden Bielik, jedna opowieść naraz). */
  busy: boolean;
  lastUsed: number;
  /** Grafiki, które gracz już widział: tylko je serwer wydaje (nazwy dalszych wariantów nie wyciekną). */
  seenScenes: Set<string>;
}

export class Sessions {
  private readonly byId = new Map<string, Session>();
  private readonly max: number;
  private readonly now: () => number;

  constructor(max: number, now: () => number = Date.now) {
    this.max = max;
    this.now = now;
  }

  get size(): number {
    return this.byId.size;
  }

  create(state: GameState): Session {
    this.evict();
    const session: Session = { id: randomUUID(), state, busy: false, lastUsed: this.now(), seenScenes: new Set() };
    this.byId.set(session.id, session);
    return session;
  }

  get(id: string): Session | undefined {
    const session = this.byId.get(id);
    if (session) session.lastUsed = this.now();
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
