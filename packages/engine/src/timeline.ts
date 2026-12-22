// Upływ czasu w akcie II: znaczniki tur, temperatura i liczniki.
//
// Zdarzenia czasowe („tura 30 po tąpnięciu: telefon”, „46°C: omdlenie”) to zwykłe zdarzenia
// z events.json z warunkami `since:`, `temp` i `count:`. Ten moduł tylko prowadzi liczby, które
// te warunki sprawdzają, i podaje temperaturę do HUD-u.
import type { GameState } from './state.ts';
import type { Id, World } from './world.ts';

/** Temperatura liczy się z dokładnością do setnych, żeby suma przyrostów nie zbierała błędów zaokrągleń. */
function round(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Znacznik tury: od tej chwili `since:<id>` liczy tury. Ponowny znacznik liczy od nowa. */
export function setMark(state: GameState, id: Id): void {
  state.marks[id] = state.turn;
}

/** Ile tur minęło od znacznika albo null, gdy go jeszcze nie było. */
export function turnsSince(state: GameState, id: Id): number | null {
  const mark = state.marks[id];
  return mark === undefined ? null : state.turn - mark;
}

/** Efekt `heat`: `set` ustawia temperaturę (null ją wyłącza), `perTurn` tempo jej zmian. */
export function setHeat(state: GameState, heat: { set?: number | null; perTurn?: number }): void {
  if (heat.set === null) {
    state.temperature = null;
    state.heatRate = 0;
    return;
  }
  if (heat.set !== undefined) state.temperature = round(heat.set);
  if (heat.perTurn !== undefined) state.heatRate = heat.perTurn;
}

/** Efekt `counter`. */
export function changeCounter(state: GameState, c: { id: Id; set?: number; add?: number }): void {
  const base = c.set ?? state.counters[c.id] ?? 0;
  state.counters[c.id] = base + (c.add ?? 0);
}

/** Po każdej zrozumianej turze temperatura zmienia się o bieżące tempo. Przed aktem II jej nie ma. */
export function advanceHeat(state: GameState): void {
  if (state.temperature !== null && state.heatRate !== 0) state.temperature = round(state.temperature + state.heatRate);
}

export type HeatLevel = 'normal' | 'warm' | 'hot';

/** Temperatura do HUD-u: pełne stopnie i poziom koloru z progów w game.json. Null przed aktem II. */
export function heatDisplay(world: World, state: GameState): { celsius: number; level: HeatLevel } | null {
  if (state.temperature === null) return null;
  const celsius = Math.floor(state.temperature);
  const { warm, hot } = world.game.heatLevels;
  return { celsius, level: celsius >= hot ? 'hot' : celsius >= warm ? 'warm' : 'normal' };
}
