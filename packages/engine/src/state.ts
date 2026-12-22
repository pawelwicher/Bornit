// Stan gry. Zwykły JSON bez klas i funkcji, więc zapis gry to JSON.stringify.
import { INVENTORY, type Id, type World } from './world.ts';

/** Jedna wymiana w rozmowie: co powiedział gracz, co odpowiedziała postać i o jaką akcję poprosiła. */
export interface Exchange {
  player: string;
  npc: string;
  intent: Id;
}

/** Punkt zapisu: stan gry po turze, w której go ustawiono (bez poprzedniego punktu zapisu). */
export interface Checkpoint {
  id: Id;
  state: Omit<GameState, 'checkpoint'>;
}

/** Wersja zapisu stanu. Zapis z inną wersją nie nadaje się do wczytania. */
export const STATE_VERSION = 3;

export interface GameState {
  version: typeof STATE_VERSION;
  /** Bieżąca lokacja gracza. */
  location: Id;
  /** Liczba zrozumianych tur. */
  turn: number;
  /** Czas gry, lokalny, bez strefy: `1987-11-28T08:15`. */
  time: string;
  /** Temperatura w °C (akt II), wcześniej null. */
  temperature: number | null;
  /** O ile stopni rośnie temperatura po każdej zrozumianej turze. */
  heatRate: number;
  /** Znaczniki tur (efekt `mark`): numer tury, w której padł znacznik. */
  marks: Record<Id, number>;
  /** Liczniki (efekt `counter`), np. powietrze w aparacie. */
  counters: Record<Id, number>;
  /** Postacie, które idą z graczem, w kolejności dołączenia. */
  followers: Id[];
  /** Ostatni punkt zapisu albo null. */
  checkpoint: Checkpoint | null;
  flags: Record<string, true>;
  /** Gdzie jest przedmiot: id lokacji, `inventory` albo null (zniknął z gry). */
  items: Record<Id, Id | null>;
  /** Gdzie jest postać: id lokacji albo null. */
  npcs: Record<Id, Id | null>;
  /** Lokacje odwiedzone przez gracza, w kolejności pierwszej wizyty. */
  visited: Id[];
  /**
   * Rozmowy. `with`: postać, z którą gracz właśnie rozmawia (wypowiedzi bez imienia idą do niej).
   * `memory`: ostatnie wymiany z każdą postacią. Pamięć jest częścią zapisu gry.
   */
  talk: { with: Id | null; memory: Record<Id, Exchange[]> };
  /** Pieniądze gracza w złotych. */
  money: number;
  /** Bieżąca cena przedmiotów, o które gracz się targuje (spada przy rozsądnych ofertach). */
  asks: Record<Id, number>;
  /** Zdarzenia z events.json, które już się wydarzyły. */
  fired: Id[];
  /** Ile stopni podpowiedzi do każdej zagadki gracz już zobaczył. */
  hints: Record<Id, number>;
  /** Zakończenie gry (efekt `end`) albo null, dopóki gra trwa. */
  ended: Id | null;
}

export function createInitialState(world: World): GameState {
  const items: Record<Id, Id | null> = {};
  for (const id of Object.keys(world.items)) items[id] = null;
  const npcs: Record<Id, Id | null> = {};
  for (const id of Object.keys(world.npcs)) npcs[id] = null;
  for (const loc of Object.values(world.locations)) {
    for (const id of loc.objects) items[id] = loc.id;
    for (const id of loc.npcs) npcs[id] = loc.id;
  }
  const flags: Record<string, true> = {};
  for (const f of world.game.flags) flags[f] = true;
  return {
    version: STATE_VERSION,
    location: world.game.start.location,
    turn: 0,
    time: world.game.start.time,
    temperature: null,
    heatRate: 0,
    marks: {},
    counters: {},
    followers: [],
    checkpoint: null,
    flags,
    items,
    npcs,
    visited: [world.game.start.location],
    talk: { with: null, memory: {} },
    money: world.game.money,
    asks: {},
    fired: [],
    hints: {},
    ended: null,
  };
}

/** Głęboka kopia stanu (stan to czysty JSON). */
export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

/** Przedmioty w ekwipunku, w kolejności z items.json. */
export function inventory(state: GameState): Id[] {
  return Object.keys(state.items).filter((id) => state.items[id] === INVENTORY);
}

const TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function isGameTime(time: string): boolean {
  return TIME_RE.test(time) && !Number.isNaN(Date.parse(`${time}:00Z`));
}

/** Dodaje minuty do czasu gry. Liczone w UTC, żeby strefa i zmiana czasu nie miały wpływu. */
export function addMinutes(time: string, minutes: number): string {
  const ms = Date.parse(`${time}:00Z`) + minutes * 60_000;
  return new Date(ms).toISOString().slice(0, 16);
}

const CLOCK_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** Czy to poprawny czas dla `setTime`: pełny czas gry albo godzina dnia (`16:00`). */
export function isTimeSpec(spec: string): boolean {
  return CLOCK_RE.test(spec) || isGameTime(spec);
}

/**
 * Czas po `setTime`: godzina dnia (`16:00`) to ta godzina bieżącego dnia gry. Zegar nigdy
 * się nie cofa: gdy wskazany czas już minął, zostaje bieżący.
 */
export function laterTime(current: string, spec: string): string {
  const target = CLOCK_RE.test(spec) ? `${current.slice(0, 11)}${spec}` : spec;
  return target > current ? target : current;
}
