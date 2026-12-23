// Testy z ludźmi (npm run dev:playtest): każda tura to jeden wiersz JSON w logs/<id gry>.jsonl.
// Log zostaje na tym komputerze, nic nie jest wysyłane. Raport: npm run playtest:report.
// Kontekst polecenia ma format wierszy tests/parser.golden.jsonl, więc niezrozumiane polecenie
// da się dopisać do zestawu parsera jako przykład.
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
  INVENTORY, SYS, SYS_DEFAULT_PREFIX, TRADE, type Command, type GameState, type Id, type TurnResult, type World,
} from '@bornit/engine';
import type { GuardReason, NarrationEvent } from '@bornit/llm';

/** Wersja formatu wiersza. Raport czyta tylko wiersze w tej wersji. */
export const PLAYTEST_FORMAT = 1;

/** Kontekst polecenia jak w tests/parser.golden.jsonl: tylko to, co zmienia zasięg parsera w tym miejscu. */
export interface GoldenContext {
  at: Id;
  flags?: string[];
  inventory?: Id[];
  /** Postać, z którą gracz właśnie rozmawia. */
  talk?: Id;
  /** Postacie przeniesione tutaj albo stąd (null: poza grą). */
  npcs?: Record<Id, Id | null>;
  /** Przedmioty przeniesione tutaj albo stąd, poza ekwipunkiem (null: zniknęły z gry). */
  items?: Record<Id, Id | null>;
}

/**
 * Jak skończyła się tura dla gracza.
 * `no_effect`: silnik zrozumiał polecenie, ale odpowiedział tekstem „nic się nie dzieje” albo podobnym.
 * `hint`: prośba o podpowiedź (pole `hint`) albo o ogólną radę (bez pola `hint`).
 */
export type Outcome =
  | 'start' | 'action' | 'no_effect' | 'not_understood' | 'parser_timeout' | 'parser_unavailable' | 'hint' | 'after_end' | 'error';

/** Fragment ekranu: zdania jednego bloku sklejone w akapit. */
export interface ScreenBlock {
  block: number;
  kind: string;
  source: 'bielik' | 'autor';
  speaker?: Id;
  text: string;
}

export interface GuardTrace {
  rejected: { reason: GuardReason; sentence: string; detail: string }[];
  /** Fragmenty pokazane jako tekst autorski, bo Bielik zawiódł. */
  fallbacks: { why: string; speaker?: Id }[];
  /** Ile zdań autorskich dopisano z brakującymi faktami albo cytatami. */
  completed: number;
}

export interface PlaytestEntry {
  v: typeof PLAYTEST_FORMAT;
  /** Kiedy tura się skończyła (ISO). */
  at: string;
  game: string;
  /** Polecenie gracza; null: początek nowej gry. */
  input: string | null;
  /** Stan przed turą w formacie zestawów parsera. */
  context: GoldenContext;
  /** Zegar gry i pieniądze przed turą. */
  time: string;
  money: number;
  outcome: Outcome;
  /** Lokacja po turze. */
  location: Id;
  parse: { ok: boolean; reason?: string; ms?: number; raw?: string; tokens?: number } | null;
  /** Komenda tak, jak zobaczył ją silnik (po sprawdzeniu zasięgu), albo null. */
  command: Command | null;
  /** Klucze tekstów autorskich wybranych przez silnik. */
  keys: string[];
  /** Przy `no_effect`: klucz odpowiedzi, po której nic się nie stało. */
  noEffect?: string;
  events: string[];
  hint?: { id: Id; level: number };
  screen: ScreenBlock[];
  guard?: GuardTrace;
  /** Akcje, o które poprosiły postacie, i decyzja silnika. */
  intents?: { npc: Id; intent: Id; allowed: boolean }[];
  /** Czasy w ms: cała tura, pierwszy tekst na ekranie, parser. */
  ms: { total: number; first: number | null; parser: number | null };
  /** Temperatura i zakończenie po turze. */
  heat: number | null;
  ended: Id | null;
  /** Gracz zamknął kartę w trakcie tury. */
  aborted?: true;
  error?: string;
}

export interface PlaytestLog {
  record(entry: PlaytestEntry): Promise<void>;
}

/** Log w katalogu: jeden plik JSONL na grę. Tury jednej gry idą po kolei, więc wiersze się nie mieszają. */
export class FileLog implements PlaytestLog {
  readonly dir: string;
  private ready: Promise<unknown> | null = null;

  constructor(dir: string) {
    this.dir = dir;
  }

  file(game: string): string {
    return path.join(this.dir, `${game}.jsonl`);
  }

  async record(entry: PlaytestEntry): Promise<void> {
    this.ready ??= mkdir(this.dir, { recursive: true });
    await this.ready;
    await appendFile(this.file(entry.game), `${JSON.stringify(entry)}\n`, 'utf8');
  }
}

/** Kontekst polecenia dla zestawów parsera: różnice względem stanu początkowego, które widać w tym miejscu. */
export function goldenContext(initial: GameState, state: GameState): GoldenContext {
  const at = state.location;
  const ctx: GoldenContext = { at };
  const flags = Object.keys(state.flags);
  if (flags.length) ctx.flags = flags;
  const inventory = Object.keys(state.items).filter((id) => state.items[id] === INVENTORY);
  if (inventory.length) ctx.inventory = inventory;
  if (state.talk.with !== null) ctx.talk = state.talk.with;
  const moved = (now: Record<Id, Id | null>, start: Record<Id, Id | null>, skip: (id: Id) => boolean) => {
    const out: Record<Id, Id | null> = {};
    for (const [id, where] of Object.entries(now)) {
      const was = start[id] ?? null;
      if (where !== was && (where === at || was === at) && !skip(id)) out[id] = where;
    }
    return Object.keys(out).length ? out : undefined;
  };
  const npcs = moved(state.npcs, initial.npcs, () => false);
  if (npcs) ctx.npcs = npcs;
  const items = moved(state.items, initial.items, (id) => state.items[id] === INVENTORY);
  if (items) ctx.items = items;
  return ctx;
}

/** Odpowiedzi silnika, po których dla gracza nic się nie stało. */
const NO_EFFECT: ReadonlySet<string> = new Set([
  SYS.nothingHappens, SYS.notHere, SYS.noExit, SYS.whereTo, SYS.needObject, SYS.readNothing, SYS.talkThing, SYS.takeFixed,
  TRADE.notForSale, TRADE.noSeller, TRADE.noBuyer,
]);

export function isNoEffect(world: World, at: Id, key: string): boolean {
  return NO_EFFECT.has(key) || key.startsWith(`${SYS_DEFAULT_PREFIX}.`) || key === world.locations[at]?.defaultText;
}

/** Klucz odpowiedzi „bez skutku” w zrozumianej turze albo null. */
function noEffectKey(world: World, before: GameState, r: TurnResult): string | null {
  return r.understood ? r.texts.find((t) => isNoEffect(world, before.location, t.key))?.key ?? null : null;
}

/** Wynik tury dla gracza, z wyniku silnika. */
export function classify(world: World, before: GameState, input: string | null, r: TurnResult): Outcome {
  if (input === null) return 'start';
  if (r.events.includes('koniec_gry')) return 'after_end';
  if (r.events.includes('parser:timeout')) return 'parser_timeout';
  if (r.events.includes('parser:unavailable')) return 'parser_unavailable';
  if (r.events.includes('meta') || r.events.some((e) => e.startsWith('podpowiedz:'))) return 'hint';
  if (!r.understood) return 'not_understood';
  return noEffectKey(world, before, r) !== null ? 'no_effect' : 'action';
}

/** Podpowiedź z tej tury (zdarzenie `podpowiedz:<id>:<stopień>`). */
function hintOf(events: string[]): { id: Id; level: number } | undefined {
  for (const e of events) {
    const m = /^podpowiedz:(.+):(\d+)$/.exec(e);
    if (m) return { id: m[1]!, level: Number(m[2]) };
  }
  return undefined;
}

/** Zbiera jedną turę w wiersz logu: wynik silnika, ekran gracza, decyzje strażnika i czasy. */
export class TurnTrace {
  private readonly t0 = performance.now();
  private readonly context: GoldenContext;
  private readonly time: string;
  private readonly money: number;
  private result: TurnResult | null = null;
  private first: number | null = null;
  private readonly screen: ScreenBlock[] = [];
  private readonly guard: GuardTrace = { rejected: [], fallbacks: [], completed: 0 };
  private readonly intents: { npc: Id; intent: Id; allowed: boolean }[] = [];
  private readonly world: World;
  private readonly game: string;
  private readonly input: string | null;
  private readonly before: GameState;

  constructor(world: World, initial: GameState, game: string, input: string | null, before: GameState) {
    this.world = world;
    this.game = game;
    this.input = input;
    this.before = before;
    this.context = goldenContext(initial, before);
    this.time = before.time;
    this.money = before.money;
  }

  onResult(r: TurnResult): void {
    this.result = r;
  }

  onEvent(ev: NarrationEvent): void {
    switch (ev.type) {
      case 'text': {
        this.first ??= Math.round(performance.now() - this.t0);
        const last = this.screen[this.screen.length - 1];
        if (last && last.block === ev.block && last.source === ev.source && last.speaker === ev.speaker) {
          last.text = `${last.text} ${ev.text.trim()}`.trim();
        } else {
          this.screen.push({ block: ev.block, kind: ev.kind, source: ev.source, ...(ev.speaker ? { speaker: ev.speaker } : {}), text: ev.text.trim() });
        }
        break;
      }
      case 'rejected':
        this.guard.rejected.push({ reason: ev.reason, sentence: ev.sentence, detail: ev.detail });
        break;
      case 'fallback':
        this.guard.fallbacks.push({ why: ev.why, ...(ev.speaker ? { speaker: ev.speaker } : {}) });
        break;
      case 'completed':
        this.guard.completed += ev.facts.length + ev.quotes.length;
        break;
      case 'intent':
        this.intents.push({ npc: ev.npc, intent: ev.intent, allowed: ev.allowed });
        break;
      default:
        break;
    }
  }

  finish(end: { aborted: boolean; error?: string }): PlaytestEntry {
    const r = this.result;
    const p = r?.parse ?? null;
    const guarded = this.guard.rejected.length > 0 || this.guard.fallbacks.length > 0 || this.guard.completed > 0;
    const hint = r ? hintOf(r.events) : undefined;
    const outcome = r ? classify(this.world, this.before, this.input, r) : 'error';
    const quiet = r && outcome === 'no_effect' ? noEffectKey(this.world, this.before, r) : null;
    return {
      v: PLAYTEST_FORMAT,
      at: new Date().toISOString(),
      game: this.game,
      input: this.input,
      context: this.context,
      time: this.time,
      money: this.money,
      outcome,
      location: r?.state.location ?? this.before.location,
      parse: p && {
        ok: p.ok,
        ...(p.ok ? {} : { reason: p.reason }),
        ...(p.ms !== undefined ? { ms: Math.round(p.ms) } : {}),
        ...(p.raw !== undefined ? { raw: p.raw } : {}),
        ...(p.ok && p.promptTokens !== undefined ? { tokens: p.promptTokens } : {}),
      },
      command: r?.command ?? null,
      keys: r?.texts.map((t) => t.key) ?? [],
      ...(quiet !== null ? { noEffect: quiet } : {}),
      events: r?.events ?? [],
      ...(hint ? { hint } : {}),
      screen: this.screen,
      ...(guarded ? { guard: this.guard } : {}),
      ...(this.intents.length ? { intents: this.intents } : {}),
      ms: { total: Math.round(performance.now() - this.t0), first: this.first, parser: p?.ms !== undefined ? Math.round(p.ms) : null },
      heat: r?.state.temperature ?? this.before.temperature,
      ended: r?.state.ended ?? this.before.ended,
      ...(end.aborted ? { aborted: true as const } : {}),
      ...(end.error !== undefined ? { error: end.error } : {}),
    };
  }
}
