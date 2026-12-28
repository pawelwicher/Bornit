// Stan gry w przeglądarce: widok (lokacja, zegar, grafika), dziennik tekstu i historia poleceń.
// O świecie decyduje serwer (i zapisuje grę na dysku po każdej turze); tu jest tylko to, co gracz
// widzi. Id gry i dziennik żyją w localStorage, więc odświeżenie strony ani zamknięcie przeglądarki
// nie gubi gry. Po końcu gry „nowa gra” zaczyna od początku. Zwykła klasa na sygnałach Angulara
// (bez dekoratorów), więc da się ją testować w Vitest bez przeglądarki.
import { computed, signal, type Signal } from '@angular/core';
import type { ServerEvent, View } from '@bornit/protocol';
import { NO_CUE, type SoundCue } from './audio/director';
import { ApiError, type GameServer } from './game.api';
import { CommandHistory } from './history';
import {
  activeCard, addLine, applyEvent, EMPTY_LOG, isGameLog, restartLog, trimLog, type ActiveCard, type GameLog, type Tone,
} from './log';
import type { UiKey, UiTexts } from './ui-keys';

export const STORAGE_KEY = 'bornit.gra';
/** Tyle akapitów trzyma dziennik (ekran i localStorage). */
const MAX_PARAGRAPHS = 300;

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
  /** Null: bez zapisu (np. przeglądarka nie daje localStorage). */
  storage: KeyValueStorage | null;
}

export class GameStore {
  private readonly server: GameServer;
  private readonly ui: UiTexts;
  private readonly storage: KeyValueStorage | null;
  private readonly viewSignal = signal<View | null>(null);
  private readonly logSignal = signal<GameLog>(EMPTY_LOG);
  private readonly busySignal = signal(false);
  private readonly shakeSignal = signal(0);
  private readonly cueSignal = signal<SoundCue>(NO_CUE);
  private session: string | null = null;
  /** Polecenia, które po końcu gry zaczynają nową (t.ui.slowa_nowej_gry). */
  private readonly restartWords: ReadonlySet<string>;

  /** Lokacja, zegar i grafika po ostatniej turze. Null, zanim serwer odpowie. */
  readonly view: Signal<View | null> = this.viewSignal.asReadonly();
  readonly log: Signal<GameLog> = this.logSignal.asReadonly();
  /** Plansza na miejscu sceny (z ostatniej tury) albo null. */
  readonly card: Signal<ActiveCard | null> = computed(() => activeCard(this.logSignal()));
  /** Tura w toku: następne polecenie poczeka. */
  readonly busy: Signal<boolean> = this.busySignal.asReadonly();
  /** Gra się skończyła (ostatnia plansza i dedykacja za graczem). */
  readonly ended: Signal<boolean> = computed(() => this.viewSignal()?.ended ?? false);
  /** Licznik wstrząsów: rośnie przy każdej turze z tąpnięciem, scena drga, gdy się zmieni. */
  readonly shakes: Signal<number> = this.shakeSignal.asReadonly();
  /** Dźwięki ostatniej tury (np. dzwonek, wstrząs). Po odświeżeniu strony nic nie gra drugi raz. */
  readonly cue: Signal<SoundCue> = this.cueSignal.asReadonly();
  readonly history: CommandHistory;
  /** Czy jest gra, do której można wrócić (ekran tytułowy pokazuje wtedy „Graj dalej”). */
  get hasSave(): boolean {
    return this.session !== null;
  }

  constructor(deps: GameStoreDeps) {
    this.server = deps.server;
    this.ui = deps.ui;
    this.storage = deps.storage;
    this.restartWords = new Set(this.ui['t.ui.slowa_nowej_gry'].split(',').map(normalize).filter(Boolean));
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

  /** „Nowa gra” na ekranie tytułowym: od początku, choćby była zapisana. */
  async startNew(): Promise<void> {
    await this.exclusive(() => this.restart());
  }

  /** Polecenie gracza. False, gdy nie poszło (puste albo tura jeszcze trwa). */
  async send(input: string): Promise<boolean> {
    const text = input.trim();
    if (!text || this.busySignal()) return false;
    this.history.push(text);
    if (this.ended() && this.restartWords.has(normalize(text))) {
      await this.exclusive(() => this.restart());
      return true;
    }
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

  /**
   * Po końcu gry i z ekranu tytułowego: czysty ekran i nowa gra od garażu 117. Stara zostaje na dysku serwera. Pozycje
   * w dzienniku liczą się dalej (`restartLog`), więc maszyna do pisania pisze nową grę od początku.
   */
  private async restart(): Promise<void> {
    this.session = null;
    this.viewSignal.set(null);
    this.logSignal.update((log) => restartLog(log, 'notice', this.ui['t.ui.wskazowka_ekran']));
    await this.newGame();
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
      else if (ev.type === 'turn') {
        this.viewSignal.set(ev.view);
        if (ev.shake) this.shakeSignal.update((n) => n + 1);
        if (ev.sounds.length > 0) this.cueSignal.update((c) => ({ seq: c.seq + 1, sounds: ev.sounds, moved: ev.moved }));
      } else if (ev.type === 'end' || ev.type === 'error') ended = true;
      this.logSignal.update((log) => trimLog(applyEvent(log, ev), MAX_PARAGRAPHS));
    }
    // Strumień skończył się bez końca tury: serwer gry padł w trakcie.
    if (!ended) throw new ApiError(0);
    if (this.ended()) this.line('notice', 't.ui.nowa_gra');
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
      // Pełny albo wyłączony localStorage: gra działa dalej, tylko odświeżenie zacznie od nowa.
    }
  }
}

/** Polecenie bez wielkich liter, kropki na końcu i podwójnych spacji, do porównania ze słowami z ui.md. */
function normalize(text: string): string {
  return text.trim().toLocaleLowerCase('pl-PL').replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
}
