// Stan gry w przeglądarce: widok (lokacja, zegar, grafika), dziennik tekstu i historia poleceń.
// O świecie decyduje serwer; tu jest tylko to, co gracz widzi. Sesja i dziennik żyją
// w sessionStorage, więc odświeżenie strony nie gubi gry. Zwykła klasa na sygnałach Angulara
// (bez dekoratorów), więc da się ją testować w Vitest bez przeglądarki.
import { computed, signal, type Signal } from '@angular/core';
import type { ServerEvent, View } from '@bornit/protocol';
import { ApiError, type GameServer } from './game.api';
import { CommandHistory } from './history';
import { activeCard, addLine, applyEvent, EMPTY_LOG, isGameLog, trimLog, type ActiveCard, type GameLog, type Tone } from './log';
import type { UiKey, UiTexts } from './ui-keys';

export const STORAGE_KEY = 'bornit.gra';
/** Tyle akapitów trzyma dziennik (ekran i sessionStorage). */
export const MAX_PARAGRAPHS = 300;

interface SavedGame {
  version: 1;
  session: string | null;
  log: GameLog;
  history: string[];
}

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface GameStoreDeps {
  server: GameServer;
  ui: UiTexts;
  /** Null: bez zapisu (np. przeglądarka nie daje sessionStorage). */
  storage: KeyValueStorage | null;
}

export class GameStore {
  private readonly server: GameServer;
  private readonly ui: UiTexts;
  private readonly storage: KeyValueStorage | null;
  private readonly viewSignal = signal<View | null>(null);
  private readonly logSignal = signal<GameLog>(EMPTY_LOG);
  private readonly busySignal = signal(false);
  private session: string | null = null;

  /** Lokacja, zegar i grafika po ostatniej turze. Null, zanim serwer odpowie. */
  readonly view: Signal<View | null> = this.viewSignal.asReadonly();
  readonly log: Signal<GameLog> = this.logSignal.asReadonly();
  /** Plansza na miejscu sceny (z ostatniej tury) albo null. */
  readonly card: Signal<ActiveCard | null> = computed(() => activeCard(this.logSignal()));
  /** Tura w toku: następne polecenie poczeka. */
  readonly busy: Signal<boolean> = this.busySignal.asReadonly();
  readonly history: CommandHistory;

  constructor(deps: GameStoreDeps) {
    this.server = deps.server;
    this.ui = deps.ui;
    this.storage = deps.storage;
    const saved = this.load();
    this.history = new CommandHistory(saved?.history ?? []);
    if (saved) {
      this.session = saved.session;
      this.logSignal.set(saved.log);
    }
  }

  /** Wejście na stronę: wraca do zapisanej gry albo zaczyna nową. */
  async start(): Promise<void> {
    await this.exclusive(async () => {
      if (this.session) {
        try {
          this.viewSignal.set((await this.server.snapshot(this.session)).view);
          return;
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 404)) return this.fail(e);
          // Serwer gry wystartował od nowa i nie zna tej gry.
          this.line('notice', 't.ui.gra_od_nowa');
          this.session = null;
        }
      } else if (this.logSignal().paragraphs.length === 0) {
        this.line('notice', 't.ui.wskazowka_ekran');
      }
      await this.newGame();
    });
  }

  /** Polecenie gracza. False, gdy nie poszło (puste albo tura jeszcze trwa). */
  async send(input: string): Promise<boolean> {
    const text = input.trim();
    if (!text || this.busySignal()) return false;
    this.history.push(text);
    await this.exclusive(async () => {
      this.append('echo', `> ${text}`);
      if (!this.session) {
        // Na początku serwer nie odpowiadał. Polecenie było pisane na ślepo, więc gra po prostu zaczyna się teraz.
        await this.newGame();
        return;
      }
      try {
        await this.play(this.server.turn(this.session, text));
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) return this.fail(e);
        this.line('notice', 't.ui.gra_od_nowa');
        this.session = null;
        await this.newGame();
      }
    });
    return true;
  }

  private async newGame(): Promise<void> {
    try {
      await this.play(this.server.newGame());
    } catch (e) {
      this.fail(e);
    }
  }

  /** Zdarzenia tury po kolei: sesja, widok, tekst. */
  private async play(events: AsyncIterable<ServerEvent>): Promise<void> {
    let ended = false;
    for await (const ev of events) {
      if (ev.type === 'start') this.session = ev.session;
      else if (ev.type === 'turn') this.viewSignal.set(ev.view);
      else if (ev.type === 'end' || ev.type === 'error') ended = true;
      this.logSignal.update((log) => trimLog(applyEvent(log, ev), MAX_PARAGRAPHS));
    }
    // Strumień skończył się bez końca tury: serwer gry padł w trakcie.
    if (!ended) throw new ApiError(0);
  }

  private fail(e: unknown): void {
    if (e instanceof ApiError && e.unreachable) this.line('error', 't.ui.serwer_nie_odpowiada');
    // Serwer gry podaje tekst dla gracza, np. że Bielik jeszcze opowiada albo że polecenie jest za długie.
    else if (e instanceof ApiError && e.message) this.append('error', e.message);
    else this.line('error', 't.ui.blad_serwera');
    if (!(e instanceof ApiError)) console.error(e);
  }

  private async exclusive(task: () => Promise<void>): Promise<void> {
    this.busySignal.set(true);
    try {
      await task();
    } finally {
      this.busySignal.set(false);
      this.save();
    }
  }

  private line(tone: Tone, key: UiKey): void {
    this.append(tone, this.ui[key]);
  }

  private append(tone: Tone, text: string): void {
    this.logSignal.update((log) => trimLog(addLine(log, tone, text), MAX_PARAGRAPHS));
  }

  private load(): SavedGame | null {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw) as Partial<SavedGame>;
      if (saved.version !== 1 || !isGameLog(saved.log) || !Array.isArray(saved.history)) return null;
      if (saved.session !== null && typeof saved.session !== 'string') return null;
      return {
        version: 1, session: saved.session ?? null, log: saved.log,
        history: saved.history.filter((h): h is string => typeof h === 'string'),
      };
    } catch {
      return null;
    }
  }

  private save(): void {
    const saved: SavedGame = {
      version: 1, session: this.session, log: this.logSignal(), history: [...this.history.entries],
    };
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Pełny albo wyłączony sessionStorage: gra działa dalej, tylko odświeżenie zacznie od nowa.
    }
  }
}
