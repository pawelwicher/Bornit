// Warunki i widoczność. Są w jednym module, bo zależą od siebie nawzajem:
// warunek `here:x` pyta o widoczność, a widoczność przedmiotu zależy od jego `visibleWhen`.
import type { GameState } from './state.ts';
import { INVENTORY, type Condition, type Id, type World } from './world.ts';

const CONDITION_RE = /^(!?)(flag|has|here|at):([a-z0-9_]+)$/;

export function parseCondition(cond: Condition): { negated: boolean; kind: string; arg: string } | null {
  const m = CONDITION_RE.exec(cond);
  return m ? { negated: m[1] === '!', kind: m[2] ?? '', arg: m[3] ?? '' } : null;
}

export function checkCondition(world: World, state: GameState, cond: Condition): boolean {
  const c = parseCondition(cond);
  if (!c) throw new Error(`Zły warunek: ${cond}`);
  let result: boolean;
  switch (c.kind) {
    case 'flag': result = state.flags[c.arg] === true; break;
    case 'has': result = state.items[c.arg] === INVENTORY; break;
    case 'here': result = isVisibleHere(world, state, c.arg); break;
    default: result = state.location === c.arg; break;
  }
  return c.negated ? !result : result;
}

export function checkAll(world: World, state: GameState, conds: Condition[]): boolean {
  return conds.every((c) => checkCondition(world, state, c));
}

/** Czy przedmiot albo postać jest widoczna w bieżącej lokacji (nie w ekwipunku). */
export function isVisibleHere(world: World, state: GameState, id: Id): boolean {
  if (id in world.npcs) return state.npcs[id] === state.location;
  const item = world.items[id];
  if (!item || state.items[id] !== state.location) return false;
  return checkAll(world, state, item.visibleWhen);
}
