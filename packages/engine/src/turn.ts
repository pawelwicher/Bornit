// Pętla tury: jedyne miejsce, gdzie składa się tura. Polecenie gracza rozumie parser
// (port, w grze szybki parser, a po nim Bielik), a silnik sprawdza jego odpowiedź, zanim cokolwiek zmieni.
import { countArgument, openArguments, type ArgumentPort, type ArgumentVerdict } from './arguments.ts';
import { currentAmbient } from './audio.ts';
import { checkAll, normalizeValue } from './conditions.ts';
import { takeHint } from './hints.ts';
import {
  advanceTime, commitCheckpoint, defaultAction, describeLocation, moveTo, runEvents, runRules, startTalk, SYS, TALK_VERBS,
  TurnOutput, type TurnText,
} from './rules.ts';
import { buildScope, talkPartner, visibleExits, type TurnScope } from './scope.ts';
import { currentScene } from './scenes.ts';
import { addMinutes, cloneState, type GameState } from './state.ts';
import { heatDisplay, type HeatLevel } from './timeline.ts';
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
  | {
    ok: true; command: Command; ms?: number; raw?: string;
    /** Tokeny promptu, do diagnostyki. */
    promptTokens?: number;
    /** Polecenie zrozumiał szybki parser, bez modelu. */
    fast?: true;
  }
  | { ok: false; reason: 'timeout' | 'unavailable' | 'invalid'; detail?: string; ms?: number; raw?: string };

/** Port parsera. W grze implementuje go packages/llm, w testach atrapa. */
export interface ParserPort {
  parse(input: string, scope: TurnScope): Promise<ParseResult>;
}

export interface TurnPorts {
  parser: ParserPort;
  /** Bez niego argumenty przeciw postaciom się nie liczą, a rozmowa toczy się zwyczajnie. */
  arguments?: ArgumentPort | null;
}

export interface TurnResult {
  state: GameState;
  /** Czy polecenie zostało zrozumiane jako akcja (wtedy mija tura). */
  understood: boolean;
  command: Command | null;
  parse: ParseResult | null;
  /** Ocena argumentów, gdy silnik o nią pytał, do diagnostyki. */
  verdict?: ArgumentVerdict;
  texts: TurnText[];
  location: { id: Id; name: string; scene: string | null; ambient: Id | null };
  /** Czy gracz zmienił lokację w tej turze. */
  moved: boolean;
  /** Zegar i temperatura (w akcie II) do nagłówka. */
  hud: { time: string; heat: { celsius: number; level: HeatLevel } | null };
  events: string[];
  sounds: string[];
  /** Wstrząs w tej turze: obraz w przeglądarce drga. */
  shake: boolean;
  overlays: { scene: string; layer: string }[];
  /** Gra wróciła w tej turze do punktu zapisu: tego, co się w niej stało, nie było. */
  restored: boolean;
  /** Zakończenie, gdy gra się skończyła (w tej albo wcześniejszej turze), inaczej null. */
  ended: Id | null;
}

function result(world: World, before: GameState, state: GameState, out: TurnOutput,
  extra: { understood: boolean; command: Command | null; parse: ParseResult | null }): TurnResult {
  const loc = world.locations[state.location];
  return {
    state,
    ...extra,
    texts: out.texts,
    location: {
      id: state.location, name: loc?.name ?? state.location, scene: currentScene(world, state), ambient: currentAmbient(world, state),
    },
    moved: before.location !== state.location,
    hud: { time: state.time, heat: heatDisplay(world, state) },
    events: out.events,
    sounds: out.sounds,
    shake: out.shake,
    overlays: out.overlays,
    restored: out.restored,
    ended: state.ended,
  };
}

/** Gra skończona: polecenie nic już nie zmienia, gracz dostaje tylko komunikat o końcu gry. */
function afterEnd(world: World, state: GameState, out: TurnOutput, parse: ParseResult | null): TurnResult {
  out.event('koniec_gry');
  out.sys(SYS.gameOver);
  return result(world, state, state, out, { understood: false, command: null, parse });
}

/**
 * Pytanie o grę: kolejny stopień podpowiedzi do bieżącej zagadki albo ogólna rada, gdy żadna
 * podpowiedź nie pasuje. Podpowiedź nie zużywa tury.
 */
function hint(world: World, state: GameState, out: TurnOutput): void {
  const step = takeHint(world, state);
  if (step === null) {
    out.event('meta');
    out.sys(SYS.meta);
    return;
  }
  out.event(`podpowiedz:${step.hint.id}:${step.level}`);
  out.sys(SYS.hint, null, {
    nr: String(step.level), z: String(step.hint.texts.length), tekst: world.texts[step.text] ?? '',
  });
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

/**
 * „Wspinaj się po drabinie”, „przejdź przez pęknięcie”: parser daje `idz` z przedmiotem i bez kierunku.
 * Gdy widoczne wyjście prowadzi przez ten przedmiot (`via`), silnik bierze to wyjście.
 */
export function exitVia(world: World, state: GameState, cmd: Command): Command {
  const object = cmd.object;
  if (cmd.verb !== 'idz' || cmd.direction !== null || object === null) return cmd;
  const exit = visibleExits(world, state).find(([, e]) => e.via?.includes(object));
  return exit ? { ...cmd, direction: exit[0] } : cmd;
}

/**
 * Parser myli role przy czynnościach z odbiorcą („sprzedaj interfejs Zenkowi” daje object=zenek,
 * tool=interfejs). Silnik poprawia tylko układy, które inaczej nie mają sensu:
 * - daj, sprzedaj, kup: postać w object, a rzecz w tool albo target, więc rzecz idzie do object,
 *   a postać do target;
 * - wloz: narzędzie tu nic nie znaczy, a parser rozrzuca rzecz i pojemnik po object, tool i target.
 *   Silnik bierze ten układ, który zna jakaś reguła, a bez takiej reguły pierwszy sensowny;
 * - powiedz, zapytaj: przedmiot w tool i postać w object to pokazanie rzeczy (daj), chyba że gracz
 *   mówi coś innego niż nazwę tej rzeczy (wtedy to zwykła rozmowa);
 * - wpisz z postacią w object to rozmowa (zapytaj): gracz pisze do BORNIT-a na klawiaturze terminala.
 */
export function normalizeRoles(world: World, cmd: Command): Command {
  const isNpc = (id: Id | null): id is Id => id !== null && id in world.npcs;
  const isItem = (id: Id | null): id is Id => id !== null && id in world.items;
  const { verb, object, tool, target } = cmd;
  if ((verb === 'daj' || verb === 'sprzedaj' || verb === 'kup') && isNpc(object)) {
    const thing = verb === 'kup' ? [target, tool].find(isItem) : [tool, target].find(isItem);
    if (thing !== undefined) return { ...cmd, object: thing, tool: null, target: object };
  }
  if (verb === 'wloz') {
    const candidates: [Id | null, Id | null][] = [
      [object, target], [tool, object], [tool, target], [object, tool], [target, object], [target, tool],
    ];
    const pairs = candidates.filter((p): p is [Id, Id] => isItem(p[0]) && isItem(p[1]) && p[0] !== p[1]);
    const known = pairs.find(([o, t]) => world.rules.some((r) => r.verbs.includes('wloz') && r.object === o && (r.target ?? t) === t));
    if (known) return { ...cmd, object: known[0], tool: null, target: known[1] };
    if (isItem(tool)) {
      const [o, t] = pairs[0] ?? [tool, object];
      return { ...cmd, object: o, tool: null, target: t };
    }
  }
  if (verb === 'wpisz' && isNpc(object) && 'zapytaj' in world.verbs) {
    return normalizeRoles(world, { ...cmd, verb: 'zapytaj' });
  }
  if ((verb === 'powiedz' || verb === 'zapytaj') && 'daj' in world.verbs && isNpc(object) && isItem(tool) && namesItem(world, tool, cmd.value ?? null)) {
    return { ...cmd, verb: 'daj', object: tool, tool: null, target: object, value: null };
  }
  return cmd;
}

/** Wartość z polecenia jest pusta albo to tylko nazwa przedmiotu („kartka ze schowka”). */
function namesItem(world: World, id: Id, value: string | null): boolean {
  if (value === null) return true;
  const item = world.items[id];
  const v = normalizeValue(value);
  return item !== undefined && [item.name, item.acc, ...item.aliases].some((n) => normalizeValue(n) === v);
}

/** Komenda z parsera sprawdzona względem zasięgu, z poprawionymi rolami. */
function readyCommand(world: World, state: GameState, raw: Command): Command {
  return exitVia(world, state, normalizeRoles(world, sanitizeCommand(world, buildScope(world, state), raw)));
}

/** Do kogo gracz mówi: postać z polecenia albo bieżący rozmówca. Null, gdy polecenie to nie rozmowa. */
function addressee(world: World, state: GameState, cmd: Command): Id | null {
  if (cmd.intent !== 'akcja' || !TALK_VERBS.includes(cmd.verb ?? '')) return null;
  const object = cmd.object ?? talkPartner(world, state);
  return object !== null && object in world.npcs ? object : null;
}

/**
 * Wykonuje zrozumianą komendę. Synchronicznie i deterministycznie, bez LLM.
 * `argument`: argument przeciw rozmówcy rozpoznany w słowach gracza (`TurnPorts.arguments`).
 */
export function applyCommand(
  world: World, before: GameState, raw: Command, parse: ParseResult | null = null, argument: Id | null = null,
): TurnResult {
  const state = cloneState(before);
  const out = new TurnOutput(world, state);
  if (before.ended !== null) return afterEnd(world, before, out, parse);
  const cmd = readyCommand(world, before, raw);
  const done = (understood: boolean) => result(world, before, state, out, { understood, command: cmd, parse });

  if (cmd.intent === 'meta') {
    hint(world, state, out);
    return done(false);
  }
  // Kierunek z parsera liczy się jako chęć ruchu, nawet gdy silnik go odrzucił (wyjście spoza zasięgu).
  const named = raw.direction ?? cmd.direction;
  const wantsMove = named !== null && (cmd.verb === 'idz' || cmd.verb === null);
  if (cmd.intent !== 'akcja' || (cmd.verb === null && !wantsMove)) {
    out.event('nie_rozumiem');
    out.sys(SYS.notUnderstood);
    return done(false);
  }

  if (wantsMove || cmd.verb === 'idz') {
    const exit = cmd.direction !== null ? world.locations[state.location]?.exits[cmd.direction] : undefined;
    // „Dokąd?” tylko przy gołym „idź”. Gdy gracz wymienił miejsce, którego nie ma wśród wyjść
    // (parser oddaje wtedy sam obiekt albo „inne”), przejścia po prostu nie ma.
    if (named === null) {
      // „Wejdź do budki”, gdy żadne wyjście nie prowadzi przez budkę: ruch do przedmiotu może
      // obsłużyć reguła z czasownikiem idz (epilog na rynku).
      const toObject = cmd.object !== null && cmd.object !== OTHER
        && runRules(world, state, { verb: 'idz', object: cmd.object, tool: cmd.tool, target: cmd.target, value: cmd.value, topic: cmd.topic }, out);
      if (!toObject) out.sys(cmd.object !== null ? SYS.noExit : SYS.whereTo);
    } else if (!exit) out.sys(SYS.noExit);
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
    const listener = addressee(world, state, cmd);
    const object = listener ?? cmd.object;
    const match = { verb: cmd.verb ?? '', object, tool: cmd.tool, target: cmd.target, value: cmd.value, topic: cmd.topic };
    // Argument przeciw rozmówcy ma pierwszeństwo przed regułami tematów („To rury”).
    const said = listener !== null ? openArguments(world, before, listener).find((a) => a.id === argument) : undefined;
    if (listener !== null) startTalk(world, state, listener, out);
    if (listener !== null && said) countArgument(world, state, listener, said, out);
    else if (!runRules(world, state, match, out)) defaultAction(world, state, match, out);
  }

  // Po powrocie do punktu zapisu stan jest już stanem po tamtej turze: czas i zdarzenia nie idą dalej.
  if (!out.restored) {
    advanceTime(world, state, out);
    runEvents(world, state, out);
  }
  commitCheckpoint(state, out);
  return done(true);
}

/** Pełna tura: polecenie gracza → parser (port) → ocena argumentów (port, tylko gdy jest co oceniać) → silnik. */
export async function runTurn(world: World, state: GameState, input: string, ports: TurnPorts): Promise<TurnResult> {
  const text = input.trim();
  const out = new TurnOutput(world, state);
  // Po końcu gry parser już nie pracuje: każde polecenie dostaje ten sam komunikat.
  if (state.ended !== null && text !== '') return afterEnd(world, state, out, null);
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
  const listener = ports.arguments ? addressee(world, state, readyCommand(world, state, parse.command)) : null;
  const candidates = listener !== null ? openArguments(world, state, listener) : [];
  const prompt = listener !== null ? world.npcs[listener]?.arguments?.prompt : undefined;
  if (!ports.arguments || prompt === undefined || candidates.length === 0) return applyCommand(world, state, parse.command, parse);
  const verdict = await ports.arguments.find(text, prompt, candidates);
  return { ...applyCommand(world, state, parse.command, parse, verdict.ok ? verdict.id : null), verdict };
}

/** Pomocnik dla testów i atrap: komenda akcji z samymi potrzebnymi polami. */
export function action(verb: Id | null, fields: Partial<Omit<Command, 'intent' | 'verb'>> = {}): Command {
  return { intent: 'akcja', verb, object: null, tool: null, target: null, direction: null, value: null, topic: null, ...fields };
}
