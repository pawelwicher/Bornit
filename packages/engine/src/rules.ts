// Warunki, reguły, efekty i zachowania domyślne czasowników.
// Wszystko tu jest synchroniczne i deterministyczne: ten sam stan i ta sama komenda
// zawsze dają ten sam wynik.
import { parseAmount } from './amount.ts';
import { checkAll, isVisibleHere } from './conditions.ts';
import { restoreCheckpoint, takeCheckpoint } from './save.ts';
import { npcsHere, visibleItemsHere } from './scope.ts';
import { addMinutes, laterTime, type GameState } from './state.ts';
import { fillTemplate, keyFacts, resolveTextRef, stripMarks } from './texts.ts';
import { advanceHeat, changeCounter, setHeat, setMark } from './timeline.ts';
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
 * - `system`: komunikat interfejsu („Nie rozumiem”, ekwipunek, „Dokąd?”),
 * - `card`: plansza na całym ekranie („Piątek, 4 grudnia 1987”).
 */
export type TurnTextKind = 'description' | 'narration' | 'quote' | 'speech' | 'system' | 'card';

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
  /** Wstrząs w tej turze (efekt `shake`): obraz w przeglądarce drga. */
  shake = false;
  overlays: { scene: string; layer: string }[] = [];
  /** Zegar ustawiono w tej turze (setTime, droga po mieście): zwykła minuta tury już nie dochodzi. */
  clockSet = false;
  /** Temperaturę ustawiono w tej turze (`heat.set`): tempo tury jeszcze jej nie zmienia. */
  heatSet = false;
  /** Punkt zapisu do zrobienia na końcu tury (efekt `checkpoint`). */
  checkpoint: Id | null = null;
  /** Gra wróciła do punktu zapisu: reszta efektów i zdarzeń tej tury przepada. */
  restored = false;
  private readonly world: World;
  /** Stan tej tury. Lokacja może się zmienić w trakcie (efekt `goto`), a `narrate` zależy od bieżącej. */
  private readonly state: GameState;

  constructor(world: World, state: GameState) {
    this.world = world;
    this.state = state;
  }

  /** `verbatim`: wypowiedź pokazywana dosłownie, także u postaci z głosem Bielika. */
  text(kind: TurnTextKind, key: TextKey, vars: Record<string, string> = {}, speaker?: Id, verbatim = false): void {
    const raw = this.world.texts[key];
    if (raw === undefined) throw new Error(`Brak tekstu: ${key}`);
    // Szablon może zacząć zdanie od nazwy pisanej małą literą („{name} wzrusza ramionami”).
    const filled = fillPrices(this.world, this.state, fillTemplate(raw, vars));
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
      voice: kind === 'speech' && voiced && !scriptOnly && !verbatim,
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

  /**
   * Odpowiedź sprzedawcy albo kupca. Gdy jest wariant dla niego (`t.sys.kup.cena.zenek`)
   * i to postać, mówi go ona sama; inaczej pada ogólny tekst narracji.
   */
  trader(key: TextKey, who: Id | null, vars: Record<string, string>): void {
    const own = who !== null ? `${key}.${who}` : null;
    if (own !== null && own in this.world.texts && who !== null && who in this.world.npcs) {
      this.text('speech', own, vars, who);
    } else this.reply(own !== null && own in this.world.texts ? own : key, vars);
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
  /** Stopień podpowiedzi: `{nr}` z `{z}`, a w `{tekst}` sama podpowiedź. */
  hint: 't.sys.podpowiedz',
  gameOver: 't.sys.koniec_gry',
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
  invMoney: 't.sys.inwentarz.pieniadze',
  whereTo: 't.sys.idz.dokad',
  noExit: 't.sys.idz.brak_przejscia',
  liesHere: 't.sys.lezy_tu',
  wait: 't.sys.czekaj',
  talkNpc: 't.sys.zapytaj.osoba',
  talkThing: 't.sys.zapytaj.rzecz',
} as const;

/** Teksty handlu. Muszą istnieć, gdy w świecie coś ma cenę albo kupca. Każdy może mieć wariant sprzedawcy. */
export const TRADE = {
  notForSale: 't.sys.kup.nie_na_sprzedaz',
  noSeller: 't.sys.kup.brak_sprzedawcy',
  ask: 't.sys.kup.cena',
  bought: 't.sys.kup.ok',
  tooLow: 't.sys.kup.za_malo',
  comesDown: 't.sys.kup.schodzi',
  wontBudge: 't.sys.kup.nie_zejdzie',
  insulted: 't.sys.kup.obraza',
  cantAfford: 't.sys.kup.nie_stac',
  mustBuy: 't.sys.wez.na_sprzedaz',
  noBuyer: 't.sys.sprzedaj.nikt',
  sold: 't.sys.sprzedaj.ok',
} as const;

/** Czasowniki handlu: potrzebne, gdy coś w świecie ma cenę (`kup`) albo kupca (`sprzedaj`). */
export const TRADE_VERBS = { buy: 'kup', sell: 'sprzedaj' } as const;

/** Prefiks opcjonalnych tekstów domyślnych dla czasowników bez własnego zachowania, np. `t.sys.domyslnie.wlacz`. */
export const SYS_DEFAULT_PREFIX = 't.sys.domyslnie';

/** Czasowniki, które silnik obsługuje sam. Muszą istnieć w verbs.json. */
export const SYSTEM_VERBS = [
  'patrz', 'zbadaj', 'wez', 'odloz', 'przeczytaj', 'idz', 'inwentarz', 'czekaj', 'zapytaj',
] as const;

/**
 * Czasowniki rozmowy: zaczynają rozmowę z postacią, bez obiektu w trakcie rozmowy idą do rozmówcy,
 * a bez reguły postać odpowiada od siebie. „Powiedz” jest opcjonalne (świat może go nie mieć).
 */
export const TALK_VERBS: readonly string[] = ['zapytaj', 'powiedz'];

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
  /** To, co gracz podał w poleceniu (kwota, numer, hasło). */
  value?: string | null;
  /** Temat rozmowy z listy postaci. */
  topic?: Id | null;
}

/** Reguły pasujące do komendy w tej lokacji: bardziej szczegółowe najpierw, przy remisie wcześniejsze. */
export function matchingRules(world: World, state: GameState, cmd: RuleMatch): Rule[] {
  return world.rules
    .filter((r) => r.verbs.includes(cmd.verb)
      && (r.object === null || r.object === cmd.object)
      && (r.tool === null || r.tool === cmd.tool)
      && (r.target === null || r.target === cmd.target)
      && (r.at === null || r.at === state.location)
      && (r.topic === null || r.topic === (cmd.topic ?? null)))
    .sort((a, b) => b.specificity - a.specificity || a.order - b.order);
}

/**
 * Wykonuje pierwszą pasującą regułę ze spełnionym `when`, a gdy żadna nie ma spełnionych
 * warunków, `else` pierwszej pasującej. Zwraca false, gdy nie wykonało się nic.
 */
export function runRules(world: World, state: GameState, cmd: RuleMatch, out: TurnOutput): boolean {
  const rules = matchingRules(world, state, cmd);
  const hit = rules.find((r) => checkAll(world, state, r.when, { value: cmd.value ?? null }));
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
  const loc = world.locations[location];
  if (!loc) throw new Error(`Nieznana lokacja: ${location}`);
  if (location !== state.location) {
    // Postacie idące z graczem przechodzą razem z nim, a rozmowa z taką postacią trwa dalej.
    for (const id of state.followers) state.npcs[id] = location;
    const partner = state.talk.with;
    if (partner === null || !state.followers.includes(partner)) endTalk(world, state, out);
  }
  state.location = location;
  if (!state.visited.includes(location)) state.visited.push(location);
  out.event(`ruch:${location}`);
  // Efekty wejścia (np. zegar skacze do 16:00) przed opisem, żeby opis pasował do nowego stanu.
  for (const block of loc.onEnter) {
    if (checkAll(world, state, block.when ?? [])) applyEffects(world, state, block.effects, out);
  }
  // Po powrocie do punktu zapisu opis miejsca już padł (w restore).
  if (out.restored) return;
  describeLocation(world, state, out);
}

/**
 * Gracz zaczyna rozmowę z postacią albo ją ciągnie. Postać przez telefon staje wtedy przy graczu,
 * a poprzedni rozmówca przez telefon odkłada słuchawkę.
 */
export function startTalk(world: World, state: GameState, npc: Id, out: TurnOutput): void {
  if (state.talk.with === npc) return;
  if (state.talk.with !== null && world.npcs[state.talk.with]?.phone) endTalk(world, state, out);
  if (world.npcs[npc]?.phone) state.npcs[npc] = state.location;
  state.talk.with = npc;
  out.event(`rozmowa:${npc}`);
}

/** Koniec rozmowy. Postać przez telefon znika ze świata razem z odłożoną słuchawką. */
export function endTalk(world: World, state: GameState, out: TurnOutput): void {
  const partner = state.talk.with;
  if (partner === null) return;
  out.event(`rozmowa:-${partner}`);
  state.talk.with = null;
  if (world.npcs[partner]?.phone) state.npcs[partner] = null;
}

export function applyEffects(world: World, state: GameState, effects: Effect[], out: TurnOutput): void {
  for (const e of effects) {
    if (out.restored) return;
    if ('text' in e) out.text('narration', e.text);
    else if ('quote' in e) out.text('quote', e.quote);
    else if ('say' in e) out.text('speech', e.say.text, {}, e.say.npc, e.say.verbatim === true);
    else if ('startTalk' in e) startTalk(world, state, e.startTalk, out);
    else if ('endTalk' in e) endTalk(world, state, out);
    else if ('setFlag' in e) { state.flags[e.setFlag] = true; out.event(`flaga:${e.setFlag}`); }
    else if ('clearFlag' in e) { delete state.flags[e.clearFlag]; out.event(`flaga:-${e.clearFlag}`); }
    else if ('take' in e) { state.items[e.take] = INVENTORY; out.event(`wez:${e.take}`); }
    else if ('drop' in e) { state.items[e.drop] = state.location; out.event(`odloz:${e.drop}`); }
    else if ('moveItem' in e) state.items[e.moveItem.item] = e.moveItem.to;
    else if ('goto' in e) moveTo(world, state, e.goto, out);
    else if ('setTime' in e) { state.time = laterTime(state.time, e.setTime); out.clockSet = true; }
    else if ('moveNpc' in e) moveNpc(world, state, e.moveNpc.npc, e.moveNpc.to, out);
    else if ('money' in e) { state.money = Math.max(0, state.money + e.money); out.event(`pieniadze:${e.money}`); }
    else if ('card' in e) out.text('card', e.card);
    else if ('improvise' in e) talkFreely(world, state, e.improvise, out);
    else if ('overlay' in e) out.overlays.push(e.overlay);
    else if ('sound' in e) out.sounds.push(e.sound);
    else if ('shake' in e) { out.shake = true; out.event('wstrzas'); }
    else if ('end' in e) { state.ended = e.end; out.event(`koniec:${e.end}`); }
    else if ('mark' in e) { setMark(state, e.mark); out.event(`znacznik:${e.mark}`); }
    else if ('heat' in e) { setHeat(state, e.heat); if (e.heat.set != null) out.heatSet = true; out.event(`temperatura:${state.temperature ?? '-'}:${state.heatRate}`); }
    else if ('counter' in e) { changeCounter(state, e.counter); out.event(`licznik:${e.counter.id}:${state.counters[e.counter.id]}`); }
    else if ('checkpoint' in e) out.checkpoint = e.checkpoint;
    else if ('restore' in e) restore(world, state, out);
    else if ('follow' in e) follow(state, e.follow, out);
    else if ('unfollow' in e) unfollow(state, e.unfollow, out);
  }
}

/** Powrót do punktu zapisu, a po nim opis miejsca, w którym gracz się znalazł. */
function restore(world: World, state: GameState, out: TurnOutput): void {
  const id = restoreCheckpoint(state);
  out.event(`powrot:${id ?? '-'}`);
  if (id === null) return;
  out.restored = true;
  out.checkpoint = null;
  describeLocation(world, state, out);
}

/** Na końcu tury (także po akcji postaci): punkt zapisu z efektu `checkpoint`, chyba że gra właśnie wróciła do poprzedniego. */
export function commitCheckpoint(state: GameState, out: TurnOutput): void {
  if (out.checkpoint === null || out.restored) return;
  takeCheckpoint(state, out.checkpoint);
  out.event(`zapis:${out.checkpoint}`);
}

function follow(state: GameState, npc: Id, out: TurnOutput): void {
  state.npcs[npc] = state.location;
  if (!state.followers.includes(npc)) state.followers.push(npc);
  out.event(`idzie_z_toba:${npc}`);
}

function unfollow(state: GameState, npc: Id, out: TurnOutput): void {
  if (!state.followers.includes(npc)) return;
  state.followers = state.followers.filter((id) => id !== npc);
  out.event(`idzie_z_toba:-${npc}`);
}

function moveNpc(world: World, state: GameState, npc: Id, to: Id | null, out: TurnOutput): void {
  // Postać przeniesiona przez skrypt przestaje iść z graczem.
  unfollow(state, npc, out);
  state.npcs[npc] = to;
  if (state.talk.with === npc && to !== state.location) endTalk(world, state, out);
  out.event(`postac:${npc}:${to ?? '-'}`);
}

/** Postać odpowiada od siebie: Bielik, gdy ma fazy, inaczej tekst awaryjny albo wzruszenie ramion. */
function talkFreely(world: World, state: GameState, id: Id, out: TurnOutput): void {
  const npc = world.npcs[id];
  if (!npc) throw new Error(`Nieznana postać: ${id}`);
  if (npc.phases.length > 0) {
    const key = resolve(world, state, npc.fallbackText);
    if (key !== null) return out.improvise(npc.id, key);
  }
  out.reply(SYS.talkNpc, { name: npc.name, acc: npc.acc });
}

// ---------- Zdarzenia ----------

/** Zdarzenia z events.json po zrozumianej turze. Bez `repeat` każde zdarza się raz na grę. */
export function runEvents(world: World, state: GameState, out: TurnOutput): void {
  for (const e of world.events) {
    if (out.restored) return;
    if (!e.repeat && state.fired.includes(e.id)) continue;
    if (!checkAll(world, state, e.when)) continue;
    out.event(`zdarzenie:${e.id}`);
    if (!e.repeat) state.fired.push(e.id);
    applyEffects(world, state, e.effects, out);
  }
}

// ---------- Handel ----------

/** Bieżąca cena przedmiotu na sprzedaż (po targowaniu) albo null, gdy nie jest już na sprzedaż. */
export function currentAsk(world: World, state: GameState, id: Id): number | null {
  const item = world.items[id];
  if (!item || item.price === null || state.items[id] === INVENTORY) return null;
  return state.asks[id] ?? item.price;
}

const PRICE_REF = /\{(cena|skup):([a-z0-9_]+)\}/g;

/**
 * Wstawia ceny z items.json w miejsce `{cena:przedmiot}` (bieżąca cena sprzedawcy, także po
 * targowaniu) i `{skup:przedmiot}` (ile kupiec da graczowi). Dzięki temu liczby żyją tylko
 * w danych przedmiotów, a teksty i wiedza postaci zawsze podają aktualną cenę.
 */
export function fillPrices(world: World, state: GameState, text: string): string {
  return text.replace(PRICE_REF, (m, kind: string, id: string) => {
    const item = world.items[id];
    const n = kind === 'cena' ? currentAsk(world, state, id) ?? item?.price ?? null : item?.sellTo?.price ?? null;
    return n === null ? m : String(n);
  });
}

/** Odwołania do cen w tekście (do walidacji). */
export function priceRefs(text: string): { kind: 'cena' | 'skup'; id: Id }[] {
  return [...text.matchAll(PRICE_REF)].map((m) => ({ kind: m[1] as 'cena' | 'skup', id: m[2] ?? '' }));
}

/**
 * Ceny w rozmowie z postacią, dla strażnika. `floor` to najniższa bieżąca cena tego, co postać
 * sprzedaje: postać nie może obiecać mniej, niż silnik przyjmie. `known` to kwoty, które wolno
 * powiedzieć mimo to (ceny innych rzeczy w zasięgu, skup od gracza). Null: postać nic nie sprzedaje.
 */
export function tradePrices(world: World, state: GameState, npc: Id): { floor: number; known: number[] } | null {
  const asks = Object.values(world.items)
    .filter((i) => i.seller === npc)
    .map((i) => currentAsk(world, state, i.id))
    .filter((n): n is number => n !== null);
  if (asks.length === 0) return null;
  const known = Object.values(world.items).flatMap((i) => {
    const out: number[] = [];
    if (i.sellTo?.buyer === npc) out.push(i.sellTo.price);
    const ask = i.seller !== npc && isVisibleHere(world, state, i.id) ? currentAsk(world, state, i.id) : null;
    if (ask !== null) out.push(ask);
    return out;
  });
  return { floor: Math.min(...asks), known };
}

/**
 * Nowa cena po zbyt niskiej ofercie: w pół drogi do oferty, w górę do pełnych 10 zł, nie niżej
 * niż minimum. Oferta tuż pod ceną też ją obniża, więc do minimum da się dojść bez zgadywania.
 */
export function haggle(ask: number, offer: number, min: number): number {
  return Math.max(min, Math.ceil((ask + offer) / 2 / 10) * 10);
}

function present(world: World, state: GameState, id: Id): boolean {
  return id in world.npcs ? npcsHere(world, state).includes(id) : isVisibleHere(world, state, id);
}

function buy(world: World, state: GameState, cmd: RuleMatch, out: TurnOutput): void {
  const item = cmd.object !== null ? world.items[cmd.object] : undefined;
  const name = item?.name ?? world.npcs[cmd.object ?? '']?.name ?? '';
  if (!item || item.price === null) return out.reply(TRADE.notForSale, { name, acc: item?.acc ?? name });
  const vars = { name: item.name, acc: item.acc };
  if (state.items[item.id] === INVENTORY) return out.reply(SYS.takeHave, vars);
  const seller = item.seller;
  if (seller === null || !present(world, state, seller)) return out.reply(TRADE.noSeller, vars);
  if (seller in world.npcs) startTalk(world, state, seller, out);

  const named = item.id in state.asks;
  const ask = state.asks[item.id] ?? item.price;
  const offer = parseAmount(cmd.value);
  const say = (key: TextKey, cena: number) =>
    out.trader(key, seller, { ...vars, cena: String(cena), oferta: String(offer ?? ''), kwota: String(state.money) });

  // Bez kwoty: przy stałej cenie gracz kupuje, przy targowaniu najpierw słyszy cenę, a za drugim razem bierze.
  // Oferta powyżej ceny: handlarz bierze swoją cenę, więc gracz nie przepłaci i nie utknie bez pieniędzy.
  const offered = offer ?? (item.minPrice === null || named ? ask : null);
  if (offered === null) {
    state.asks[item.id] = ask;
    return say(TRADE.ask, ask);
  }
  const price = Math.min(offered, ask);
  if (price > state.money) return say(TRADE.cantAfford, price);
  if (price >= ask) {
    state.money -= price;
    state.items[item.id] = INVENTORY;
    delete state.asks[item.id];
    out.event(`kup:${item.id}:${price}`);
    say(TRADE.bought, price);
    return applyEffects(world, state, item.onBuy, out);
  }
  if (item.minPrice === null) return say(TRADE.tooLow, ask);
  if (price < item.minPrice / 2) {
    state.asks[item.id] = ask;
    return say(TRADE.insulted, ask);
  }
  const next = haggle(ask, price, item.minPrice);
  state.asks[item.id] = next;
  out.event(`targ:${item.id}:${next}`);
  say(next < ask ? TRADE.comesDown : TRADE.wontBudge, next);
}

function sell(world: World, state: GameState, cmd: RuleMatch, out: TurnOutput): void {
  const item = cmd.object !== null ? world.items[cmd.object] : undefined;
  const name = item?.name ?? world.npcs[cmd.object ?? '']?.name ?? '';
  if (!item || state.items[item.id] !== INVENTORY) return out.reply(SYS.dropNotHeld, { name, acc: item?.acc ?? name });
  const deal = item.sellTo;
  if (deal === null || !present(world, state, deal.buyer)) return out.reply(TRADE.noBuyer, { name, acc: item.acc });
  state.items[item.id] = null;
  state.money += deal.price;
  out.event(`sprzedaj:${item.id}:${deal.price}`);
  out.trader(TRADE.sold, deal.buyer, { name: item.name, acc: item.acc, cena: String(deal.price) });
  applyEffects(world, state, item.onSell, out);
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
    if (state.money > 0) out.sys(SYS.invMoney, null, { kwota: String(state.money) });
    if (!names.length && state.money === 0) out.sys(SYS.invEmpty);
    return;
  }
  if (verb === 'czekaj') return out.reply(SYS.wait);
  if (verb === 'patrz' && object === null) return describeLocation(world, state, out);

  if (object === null) return out.sys(SYS.needObject, verb);
  if (verb === TRADE_VERBS.buy) return buy(world, state, cmd, out);
  if (verb === TRADE_VERBS.sell) return sell(world, state, cmd, out);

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
      if (item.price !== null) return out.reply(TRADE.mustBuy, { name, acc });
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
    case 'powiedz':
      // Postać z głosem Bielika rozmawia swobodnie; bez niego (albo bez Ollamy) pada tekst awaryjny.
      if (npc) return talkFreely(world, state, npc.id, out);
      return out.reply(SYS.talkThing, { name, acc });
    default: {
      // Najpierw stała odpowiedź lokacji (np. w scenach scriptOnly), potem tekst czasownika, potem ogólny.
      const loc = world.locations[state.location];
      const specific = `${SYS_DEFAULT_PREFIX}.${verb}`;
      const key = loc?.defaultText ?? (specific in world.texts ? specific : SYS.nothingHappens);
      out.reply(key, { name, acc });
    }
  }
}

/**
 * Przesuwa turę, czas i temperaturę po zrozumianym poleceniu. Gdy zegar albo temperaturę ustawiono
 * w tej turze, zostają, jak są.
 */
export function advanceTime(world: World, state: GameState, out?: TurnOutput): void {
  state.turn += 1;
  if (!out?.clockSet) state.time = addMinutes(state.time, world.game.minutesPerTurn);
  if (!out?.heatSet) advanceHeat(state);
}
