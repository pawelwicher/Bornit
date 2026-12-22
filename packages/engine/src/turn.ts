// Pętla tury: jedyne miejsce, gdzie składa się tura. Polecenie gracza rozumie parser
// (port, w grze Bielik), a silnik sprawdza jego odpowiedź, zanim cokolwiek zmieni.
import { checkAll } from './conditions.ts';
import { talkPartner } from './npc.ts';
import {
  advanceTime, defaultAction, describeLocation, moveTo, runEvents, runRules, startTalk, SYS, TALK_VERBS, TurnOutput,
  type TurnText,
} from './rules.ts';
import { buildScope, type TurnScope } from './scope.ts';
import { addMinutes, cloneState, type GameState } from './state.ts';
import type { Id, World } from './world.ts';

/** Najdłuższe polecenie, jakie silnik przyjmuje. */
export const MAX_INPUT = 120;

/** Obiekt spoza zasięgu: gracz wymienił coś, czego tu nie ma. */
export const OTHER = 'inne';

/** Najdłuższa wartość z polecenia (kwota, numer, hasło). */
export const MAX_VALUE = 40;

export type Intent = 'akcja' | 'meta' | 'nieznane';

/** Zrozumiane polecenie. Pola jak w schemacie parsera LLM, z null zamiast „brak”. */
export interface Command {
  intent: Intent;
  verb: Id | null;
  /** Id obiektu z zasięgu, `inne` albo null. */
  object: Id | null;
  tool: Id | null;
  target: Id | null;
  direction: Id | null;
  /** Kwota, numer albo hasło z polecenia, dosłownie. Silnik tylko je porównuje. */
  value: string | null;
  /** Temat rozmowy z listy postaci w lokacji. */
  topic: Id | null;
}

export type ParseResult =
  | { ok: true; command: Command; ms?: number; raw?: string; /** Tokeny promptu, do diagnostyki. */ promptTokens?: number }
  | { ok: false; reason: 'timeout' | 'unavailable' | 'invalid'; detail?: string; ms?: number; raw?: string };

/** Port parsera. W grze implementuje go packages/llm, w testach atrapa. */
export interface ParserPort {
  parse(input: string, scope: TurnScope): Promise<ParseResult>;
}

export interface TurnPorts {
  parser: ParserPort;
}

export interface TurnResult {
  state: GameState;
  /** Czy polecenie zostało zrozumiane jako akcja (wtedy mija tura). */
  understood: boolean;
  command: Command | null;
  parse: ParseResult | null;
  texts: TurnText[];
  location: { id: Id; name: string; scene: string | null };
  /** Czy gracz zmienił lokację w tej turze. */
  moved: boolean;
  hud: { time: string; temperature: number | null };
  events: string[];
  sounds: string[];
  overlays: { scene: string; layer: string }[];
}

function result(world: World, before: GameState, state: GameState, out: TurnOutput,
  extra: { understood: boolean; command: Command | null; parse: ParseResult | null }): TurnResult {
  const loc = world.locations[state.location];
  return {
    state,
    ...extra,
    texts: out.texts,
    location: { id: state.location, name: loc?.name ?? state.location, scene: loc?.scene ?? null },
    moved: before.location !== state.location,
    hud: { time: state.time, temperature: state.temperature },
    events: out.events,
    sounds: out.sounds,
    overlays: out.overlays,
  };
}

/** Początek gry: opis lokacji startowej, bez zużycia tury. */
export function startGame(world: World, state: GameState): TurnResult {
  const out = new TurnOutput(world, state);
  describeLocation(world, state, out);
  const r = result(world, state, state, out, { understood: false, command: null, parse: null });
  return { ...r, moved: true };
}

/**
 * Sprawdza komendę z parsera względem zasięgu. Parser LLM ma enumy z zasięgu, ale silnik
 * nie ufa mu na słowo: wartość spoza zasięgu staje się `inne` (obiekt) albo null.
 */
export function sanitizeCommand(world: World, scope: TurnScope, cmd: Command): Command {
  const visible = new Set(scope.visible.map((o) => o.id));
  const held = new Set(scope.inventory.map((o) => o.id));
  const exits = new Set(scope.exits.map((e) => e.id));
  const topics = new Set(scope.topics.map((t) => t.id));
  const value = (cmd.value ?? '').trim().slice(0, MAX_VALUE);
  const pick = (id: Id | null, allowed: Set<Id>, otherwise: Id | null): Id | null =>
    id === null ? null : allowed.has(id) ? id : otherwise;
  return {
    intent: cmd.intent,
    verb: cmd.verb !== null && cmd.verb in world.verbs ? cmd.verb : null,
    object: cmd.object === OTHER ? OTHER : pick(cmd.object, new Set([...visible, ...held]), OTHER),
    tool: pick(cmd.tool, held, null),
    // Cel może być w ekwipunku: „włóż baterie do latarki”, którą gracz trzyma.
    target: pick(cmd.target, new Set([...visible, ...held]), null),
    direction: pick(cmd.direction, exits, null),
    value: value === '' ? null : value,
    topic: pick(cmd.topic ?? null, topics, null),
  };
}

/** Wykonuje zrozumianą komendę. Synchronicznie i deterministycznie, bez LLM. */
export function applyCommand(world: World, before: GameState, raw: Command, parse: ParseResult | null = null): TurnResult {
  const state = cloneState(before);
  const out = new TurnOutput(world, state);
  const cmd = sanitizeCommand(world, buildScope(world, before), raw);
  const done = (understood: boolean) => result(world, before, state, out, { understood, command: cmd, parse });

  if (cmd.intent === 'meta') {
    out.event('meta');
    out.sys(SYS.meta);
    return done(false);
  }
  // Kierunek z parsera liczy się jako chęć ruchu, nawet gdy silnik go odrzucił (wyjście spoza zasięgu).
  const wantsMove = raw.direction !== null && (cmd.verb === 'idz' || cmd.verb === null);
  if (cmd.intent !== 'akcja' || (cmd.verb === null && !wantsMove)) {
    out.event('nie_rozumiem');
    out.sys(SYS.notUnderstood);
    return done(false);
  }

  if (wantsMove || cmd.verb === 'idz') {
    const exit = cmd.direction !== null ? world.locations[state.location]?.exits[cmd.direction] : undefined;
    // „Dokąd?” tylko przy gołym „idź”. Gdy gracz wymienił miejsce, którego nie ma wśród wyjść
    // (parser oddaje wtedy sam obiekt albo „inne”), przejścia po prostu nie ma.
    if (raw.direction === null) out.sys(cmd.object !== null ? SYS.noExit : SYS.whereTo);
    else if (!exit) out.sys(SYS.noExit);
    else if (!checkAll(world, state, exit.when ?? [])) {
      out.event(`zablokowane:${cmd.direction}`);
      if (exit.else) out.text('narration', exit.else);
      else out.sys(SYS.noExit);
    } else {
      // Droga po mieście trwa dłużej niż zwykła tura: jej minuty zastępują minutę tury.
      if (exit.minutes) {
        state.time = addMinutes(state.time, exit.minutes);
        out.clockSet = true;
      }
      moveTo(world, state, exit.to, out);
    }
  } else if (cmd.object === OTHER) {
    out.event('nie_widzisz');
    out.reply(SYS.notHere);
  } else {
    // „Zapytaj” i „powiedz” bez obiektu w trakcie rozmowy to wypowiedź do rozmówcy.
    const talking = TALK_VERBS.includes(cmd.verb ?? '');
    const object = talking && cmd.object === null ? talkPartner(world, state) : cmd.object;
    const match = { verb: cmd.verb ?? '', object, tool: cmd.tool, target: cmd.target, value: cmd.value, topic: cmd.topic };
    if (talking && object !== null && object in world.npcs) startTalk(state, object, out);
    if (!runRules(world, state, match, out)) defaultAction(world, state, match, out);
  }

  advanceTime(world, state, out);
  runEvents(world, state, out);
  return done(true);
}

/** Pełna tura: polecenie gracza → parser (port) → silnik. */
export async function runTurn(world: World, state: GameState, input: string, ports: TurnPorts): Promise<TurnResult> {
  const text = input.trim();
  const out = new TurnOutput(world, state);
  if (text === '') return result(world, state, state, out, { understood: false, command: null, parse: null });
  if (text.length > MAX_INPUT) {
    out.event('za_dlugie');
    out.sys(SYS.tooLong);
    return result(world, state, state, out, { understood: false, command: null, parse: null });
  }
  const parse = await ports.parser.parse(text, buildScope(world, state));
  if (!parse.ok) {
    out.event(`parser:${parse.reason}`);
    out.sys(SYS.notUnderstood);
    return result(world, state, state, out, { understood: false, command: null, parse });
  }
  return applyCommand(world, state, parse.command, parse);
}

/** Pomocnik dla testów i atrap: komenda akcji z samymi potrzebnymi polami. */
export function action(verb: Id | null, fields: Partial<Omit<Command, 'intent' | 'verb'>> = {}): Command {
  return { intent: 'akcja', verb, object: null, tool: null, target: null, direction: null, value: null, topic: null, ...fields };
}
