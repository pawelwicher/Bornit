// Warunki, reguły, efekty i zachowania domyślne czasowników.
// Wszystko tu jest synchroniczne i deterministyczne: ten sam stan i ta sama komenda
// zawsze dają ten sam wynik.
import { checkAll } from './conditions.ts';
import { npcsHere, visibleItemsHere } from './scope.ts';
import { addMinutes, type GameState } from './state.ts';
import { fillTemplate, keyFacts, resolveTextRef, stripMarks } from './texts.ts';
import {
  INVENTORY, type Effect, type Id, type Rule, type TextKey, type TextRef, type World,
} from './world.ts';

// ---------- Wynik tury: teksty, zdarzenia, dźwięki ----------

/**
 * Rodzaj tekstu tury:
 * - `description`: opis lokacji i tego, co w niej jest,
 * - `narration`: wynik akcji, także odpowiedź domyślna („Bierzesz kartkę”, „Tego nie da się otworzyć”),
 * - `quote`: treść do pokazania dosłownie (kartka, napisy),
 * - `speech`: wypowiedź postaci,
 * - `system`: komunikat interfejsu („Nie rozumiem”, ekwipunek, „Dokąd?”).
 */
export type TurnTextKind = 'description' | 'narration' | 'quote' | 'speech' | 'system';

/** Rodzaje, które narrator może opowiedzieć własnymi słowami. Reszta idzie do gracza dosłownie. */
export const NARRATED_KINDS: readonly TurnTextKind[] = ['description', 'narration'];

export interface TurnText {
  kind: TurnTextKind;
  /** Klucz tekstu autorskiego. */
  key: TextKey;
  /** Tekst autorski do pokazania: fakt dla narratora i tekst awaryjny. Bez oznaczeń `**`. */
  text: string;
  /** Fakty obowiązkowe (`**…**` w tekście autorskim). Narrator musi je zawrzeć. */
  facts: string[];
  /** Czy narrator może opowiedzieć ten tekst. Nie w lokacjach `scriptOnly` i nie dla cytatów, wypowiedzi i komunikatów. */
  narrate: boolean;
  /**
   * Czy za postać mówi Bielik (`speech` postaci z fazami, poza `scriptOnly`). Tekst autorski to wtedy
   * fakty, które postać ma powiedzieć po swojemu, i wypowiedź awaryjna.
   */
  voice: boolean;
  /**
   * Swobodna rozmowa: żadna reguła nie wskazała, co postać ma powiedzieć, więc mówi od siebie,
   * a tekst autorski to tylko wypowiedź awaryjna (nie fakty do przekazania).
   */
  improvise?: true;
  /** Kto mówi (dla `speech`). */
  speaker?: Id;
}

export class TurnOutput {
  texts: TurnText[] = [];
  events: string[] = [];
  sounds: string[] = [];
  overlays: { scene: string; layer: string }[] = [];
  private readonly world: World;
  /** Stan tej tury. Lokacja może się zmienić w trakcie (efekt `goto`), a `narrate` zależy od bieżącej. */
  private readonly state: GameState;

  constructor(world: World, state: GameState) {
    this.world = world;
    this.state = state;
  }

  text(kind: TurnTextKind, key: TextKey, vars: Record<string, string> = {}, speaker?: Id): void {
    const raw = this.world.texts[key];
    if (raw === undefined) throw new Error(`Brak tekstu: ${key}`);
    // Szablon może zacząć zdanie od nazwy pisanej małą literą („{name} wzrusza ramionami”).
    const filled = fillTemplate(raw, vars);
    const plain = stripMarks(filled);
    const scriptOnly = this.world.locations[this.state.location]?.scriptOnly ?? false;
    // Ten sam warunek co isVoiced w npc.ts (tu bez importu, bo npc.ts sam korzysta z rules.ts).
    const voiced = speaker !== undefined && (this.world.npcs[speaker]?.phases.length ?? 0) > 0;
    const t: TurnText = {
      kind,
      key,
      text: plain.charAt(0).toUpperCase() + plain.slice(1),
      facts: keyFacts(filled),
      narrate: NARRATED_KINDS.includes(kind) && !scriptOnly,
      voice: kind === 'speech' && voiced && !scriptOnly,
    };
    if (speaker !== undefined) t.speaker = speaker;
    this.texts.push(t);
  }

  /** Swobodna wypowiedź postaci: Bielik mówi od siebie, a tekst autorski jest awaryjny. */
  improvise(npc: Id, key: TextKey): void {
    this.text('speech', key, {}, npc);
    const t = this.texts[this.texts.length - 1];
    if (t?.voice) t.improvise = true;
  }

  /** Komunikat interfejsu z opcjonalnym wariantem dla czasownika, np. `t.sys.brak_obiektu.wez`. */
  sys(key: TextKey, verb: Id | null = null, vars: Record<string, string> = {}): void {
    this.text('system', this.variant(key, verb), vars);
  }

  /** Odpowiedź świata na akcję bez reguły („Bierzesz kartkę”). Narrator może ją opowiedzieć. */
  reply(key: TextKey, vars: Record<string, string> = {}): void {
    this.text('narration', key, vars);
  }

  private variant(key: TextKey, verb: Id | null): TextKey {
    const specific = verb !== null ? `${key}.${verb}` : null;
    return specific !== null && specific in this.world.texts ? specific : key;
  }

  event(e: string): void {
    this.events.push(e);
  }
}

/** Klucze tekstów systemowych, których silnik używa sam. Muszą istnieć w content/texts. */
export const SYS = {
  notUnderstood: 't.sys.nie_rozumiem',
  tooLong: 't.sys.za_dlugie',
  meta: 't.sys.meta',
  notHere: 't.sys.nie_widzisz',
  needObject: 't.sys.brak_obiektu',
  nothingHappens: 't.sys.nic_sie_nie_dzieje',
  takeOk: 't.sys.wez.ok',
  takeHave: 't.sys.wez.juz_masz',
  takeFixed: 't.sys.wez.nieruchome',
  takeNpc: 't.sys.wez.osoba',
  dropOk: 't.sys.odloz.ok',
  dropNotHeld: 't.sys.odloz.nie_masz',
  readNothing: 't.sys.czytaj.nic',
  invEmpty: 't.sys.inwentarz.pusty',
  invList: 't.sys.inwentarz.lista',
  whereTo: 't.sys.idz.dokad',
  noExit: 't.sys.idz.brak_przejscia',
  liesHere: 't.sys.lezy_tu',
  wait: 't.sys.czekaj',
  talkNpc: 't.sys.zapytaj.osoba',
  talkThing: 't.sys.zapytaj.rzecz',
} as const;

/** Prefiks opcjonalnych tekstów domyślnych dla czasowników bez własnego zachowania, np. `t.sys.domyslnie.wlacz`. */
export const SYS_DEFAULT_PREFIX = 't.sys.domyslnie';

/** Czasowniki, które silnik obsługuje sam. Muszą istnieć w verbs.json. */
export const SYSTEM_VERBS = [
  'patrz', 'zbadaj', 'wez', 'odloz', 'przeczytaj', 'idz', 'inwentarz', 'czekaj', 'zapytaj',
] as const;

// ---------- Opis lokacji ----------

function resolve(world: World, state: GameState, ref: TextRef | null): TextKey | null {
  return ref === null ? null : resolveTextRef(ref, (c) => checkAll(world, state, c));
}

/**
 * Opis bieżącej lokacji: tekst lokacji, potem `hereText` widocznych postaci i przedmiotów,
 * na końcu „Leży tu: …” dla przenośnych przedmiotów bez `hereText`. `hereText` działa tylko
 * w lokacji, w której przedmiot leży od początku, bo opisuje jego miejsce („W skrzyni leży klucz”).
 */
export function describeLocation(world: World, state: GameState, out: TurnOutput): void {
  const loc = world.locations[state.location];
  if (!loc) throw new Error(`Nieznana lokacja: ${state.location}`);
  const key = resolve(world, state, loc.text);
  if (key !== null) out.text('description', key);
  for (const id of npcsHere(world, state)) {
    const k = resolve(world, state, world.npcs[id]?.hereText ?? null);
    if (k !== null) out.text('description', k);
  }
  const loose: string[] = [];
  for (const id of visibleItemsHere(world, state)) {
    const item = world.items[id];
    if (!item) continue;
    const k = loc.objects.includes(id) ? resolve(world, state, item.hereText) : null;
    if (k !== null) out.text('description', k);
    else if (item.portable) loose.push(item.name);
  }
  if (loose.length) out.text('description', SYS.liesHere, { lista: loose.join(', ') });
}

// ---------- Reguły ----------

export interface RuleMatch {
  verb: Id;
  object: Id | null;
  tool: Id | null;
  target: Id | null;
}

/** Reguły pasujące do komendy w tej lokacji: bardziej szczegółowe najpierw, przy remisie wcześniejsze. */
export function matchingRules(world: World, state: GameState, cmd: RuleMatch): Rule[] {
  return world.rules
    .filter((r) => r.verbs.includes(cmd.verb)
      && (r.object === null || r.object === cmd.object)
      && (r.tool === null || r.tool === cmd.tool)
      && (r.target === null || r.target === cmd.target)
      && (r.at === null || r.at === state.location))
    .sort((a, b) => b.specificity - a.specificity || a.order - b.order);
}

/**
 * Wykonuje pierwszą pasującą regułę ze spełnionym `when`, a gdy żadna nie ma spełnionych
 * warunków, `else` pierwszej pasującej. Zwraca false, gdy nie wykonało się nic.
 */
export function runRules(world: World, state: GameState, cmd: RuleMatch, out: TurnOutput): boolean {
  const rules = matchingRules(world, state, cmd);
  const hit = rules.find((r) => checkAll(world, state, r.when));
  if (hit) {
    out.event(`regula:${hit.id}`);
    applyEffects(world, state, hit.effects, out);
    return true;
  }
  const fallback = rules.find((r) => r.else !== null);
  if (fallback?.else) {
    out.event(`regula:${fallback.id}:else`);
    applyEffects(world, state, fallback.else, out);
    return true;
  }
  return false;
}

// ---------- Efekty ----------

export function moveTo(world: World, state: GameState, location: Id, out: TurnOutput): void {
  if (!(location in world.locations)) throw new Error(`Nieznana lokacja: ${location}`);
  if (location !== state.location) endTalk(state, out);
  state.location = location;
  if (!state.visited.includes(location)) state.visited.push(location);
  out.event(`ruch:${location}`);
  describeLocation(world, state, out);
}

/** Gracz zaczyna rozmowę z postacią albo ją ciągnie. */
export function startTalk(state: GameState, npc: Id, out: TurnOutput): void {
  if (state.talk.with === npc) return;
  state.talk.with = npc;
  out.event(`rozmowa:${npc}`);
}

export function endTalk(state: GameState, out: TurnOutput): void {
  if (state.talk.with === null) return;
  out.event(`rozmowa:-${state.talk.with}`);
  state.talk.with = null;
}

export function applyEffects(world: World, state: GameState, effects: Effect[], out: TurnOutput): void {
  for (const e of effects) {
    if ('text' in e) out.text('narration', e.text);
    else if ('say' in e) out.text('speech', e.say.text, {}, e.say.npc);
    else if ('endTalk' in e) endTalk(state, out);
    else if ('setFlag' in e) { state.flags[e.setFlag] = true; out.event(`flaga:${e.setFlag}`); }
    else if ('clearFlag' in e) { delete state.flags[e.clearFlag]; out.event(`flaga:-${e.clearFlag}`); }
    else if ('take' in e) { state.items[e.take] = INVENTORY; out.event(`wez:${e.take}`); }
    else if ('drop' in e) { state.items[e.drop] = state.location; out.event(`odloz:${e.drop}`); }
    else if ('moveItem' in e) state.items[e.moveItem.item] = e.moveItem.to;
    else if ('goto' in e) moveTo(world, state, e.goto, out);
    else if ('setTime' in e) state.time = e.setTime;
    else if ('overlay' in e) out.overlays.push(e.overlay);
    else if ('sound' in e) out.sounds.push(e.sound);
  }
}

// ---------- Zachowania domyślne czasowników ----------

/** Co silnik robi, gdy żadna reguła nie pasuje. Obiekt jest już sprawdzony: jest w zasięgu albo null. */
export function defaultAction(world: World, state: GameState, cmd: RuleMatch, out: TurnOutput): void {
  const { verb, object } = cmd;
  const item = object !== null ? world.items[object] : undefined;
  const npc = object !== null ? world.npcs[object] : undefined;
  const name = item?.name ?? npc?.name ?? '';
  const acc = item?.acc ?? npc?.acc ?? '';

  if (verb === 'inwentarz') {
    const names = Object.keys(world.items)
      .filter((id) => state.items[id] === INVENTORY)
      .map((id) => world.items[id]?.name ?? id);
    if (names.length) out.sys(SYS.invList, null, { lista: names.join(', ') });
    else out.sys(SYS.invEmpty);
    return;
  }
  if (verb === 'czekaj') return out.reply(SYS.wait);
  if (verb === 'patrz' && object === null) return describeLocation(world, state, out);

  if (object === null) return out.sys(SYS.needObject, verb);

  switch (verb) {
    case 'patrz':
    case 'zbadaj': {
      const ref = item?.text ?? npc?.text ?? null;
      const key = resolve(world, state, ref);
      if (key !== null) out.text('narration', key);
      return;
    }
    case 'wez':
      if (npc) return out.reply(SYS.takeNpc, { name, acc });
      if (state.items[object] === INVENTORY) return out.reply(SYS.takeHave, { name, acc });
      if (!item?.portable) return out.reply(SYS.takeFixed, { name, acc });
      state.items[object] = INVENTORY;
      out.event(`wez:${object}`);
      return out.reply(SYS.takeOk, { name, acc });
    case 'odloz':
      if (state.items[object] !== INVENTORY) return out.reply(SYS.dropNotHeld, { name, acc });
      state.items[object] = state.location;
      out.event(`odloz:${object}`);
      return out.reply(SYS.dropOk, { name, acc });
    case 'przeczytaj': {
      const key = resolve(world, state, item?.readText ?? null);
      if (key !== null) out.text('quote', key);
      else out.reply(SYS.readNothing, { name, acc });
      return;
    }
    case 'zapytaj':
      // Postać z głosem Bielika rozmawia swobodnie; bez niego (albo bez Ollamy) pada tekst awaryjny.
      if (npc && npc.phases.length > 0) {
        const key = resolve(world, state, npc.fallbackText);
        if (key !== null) return out.improvise(npc.id, key);
      }
      return out.reply(npc ? SYS.talkNpc : SYS.talkThing, { name, acc });
    default: {
      // Najpierw stała odpowiedź lokacji (np. w scenach scriptOnly), potem tekst czasownika, potem ogólny.
      const loc = world.locations[state.location];
      const specific = `${SYS_DEFAULT_PREFIX}.${verb}`;
      const key = loc?.defaultText ?? (specific in world.texts ? specific : SYS.nothingHappens);
      out.reply(key, { name, acc });
    }
  }
}

/** Przesuwa turę i czas po zrozumianym poleceniu. */
export function advanceTime(world: World, state: GameState): void {
  state.turn += 1;
  state.time = addMinutes(state.time, world.game.minutesPerTurn);
}
