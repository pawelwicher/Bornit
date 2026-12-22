// Warunki i widoczność. Są w jednym module, bo zależą od siebie nawzajem:
// warunek `here:x` pyta o widoczność, a widoczność przedmiotu zależy od jego `visibleWhen`.
import type { GameState } from './state.ts';
import { INVENTORY, type Condition, type Id, type World } from './world.ts';

const FLAG_RE = /^(!?)(flag|has|here|at):([a-z0-9_]+)$/;
const MONEY_RE = /^money(>=|<)(\d+)$/;
const TIME_RE = /^time(>=|<)((?:\d{4}-\d{2}-\d{2}T)?(?:[01]\d|2[0-3]):[0-5]\d)$/;
const VALUE_RE = /^value=(.+)$/s;
const SINCE_RE = /^(since|count):([a-z0-9_]+)(>=|<)(\d+)$/;
const TEMP_RE = /^temp(>=|<)(\d+(?:\.\d+)?)$/;

export type ParsedCondition =
  | { kind: 'flag' | 'has' | 'here' | 'at'; negated: boolean; arg: string }
  | { kind: 'money'; op: '>=' | '<'; amount: number }
  /** `since`: tury od znacznika `arg`, `count`: wartość licznika `arg`. */
  | { kind: 'since' | 'count'; arg: string; op: '>=' | '<'; amount: number }
  /** Temperatura w °C. */
  | { kind: 'temp'; op: '>=' | '<'; amount: number }
  /** `time` to godzina dnia (`16:00`) albo pełny czas (`1987-12-04T22:47`). */
  | { kind: 'time'; op: '>=' | '<'; time: string }
  /** Dozwolone wartości, już znormalizowane (normalizeValue). */
  | { kind: 'value'; values: string[] };

/** Dodatkowe dane do warunków z bieżącego polecenia. */
export interface ConditionContext {
  /** To, co gracz podał w poleceniu (kwota, numer, hasło). */
  value?: string | null;
}

export function parseCondition(cond: Condition): ParsedCondition | null {
  let m = FLAG_RE.exec(cond);
  if (m) return { kind: m[2] as 'flag' | 'has' | 'here' | 'at', negated: m[1] === '!', arg: m[3] ?? '' };
  m = MONEY_RE.exec(cond);
  if (m) return { kind: 'money', op: m[1] as '>=' | '<', amount: Number(m[2]) };
  m = TIME_RE.exec(cond);
  if (m) return { kind: 'time', op: m[1] as '>=' | '<', time: m[2] ?? '' };
  m = VALUE_RE.exec(cond);
  if (m) {
    // `value=20031963|20 marca 1963`: każda z wartości po kresce pasuje.
    const values = (m[1] ?? '').split('|').map(normalizeValue);
    return values.every((v) => v !== '') ? { kind: 'value', values } : null;
  }
  m = SINCE_RE.exec(cond);
  if (m) return { kind: m[1] as 'since' | 'count', arg: m[2] ?? '', op: m[3] as '>=' | '<', amount: Number(m[4]) };
  m = TEMP_RE.exec(cond);
  if (m) return { kind: 'temp', op: m[1] as '>=' | '<', amount: Number(m[2]) };
  return null;
}

function compare(n: number, op: '>=' | '<', amount: number): boolean {
  return op === '>=' ? n >= amount : n < amount;
}

/**
 * Wartość z polecenia do porównań: bez wielkości liter, spacji i znaków przestankowych,
 * więc „34-51-2” to „34512”, a „Złota Jesień!” to „złotajesień”.
 */
export function normalizeValue(value: string): string {
  return value.toLocaleLowerCase('pl-PL').replace(/[^\p{L}\p{N}]/gu, '');
}

export function checkCondition(world: World, state: GameState, cond: Condition, ctx: ConditionContext = {}): boolean {
  const c = parseCondition(cond);
  if (!c) throw new Error(`Zły warunek: ${cond}`);
  switch (c.kind) {
    case 'money': return compare(state.money, c.op, c.amount);
    case 'count': return compare(state.counters[c.arg] ?? 0, c.op, c.amount);
    case 'since': {
      // Przed znacznikiem (np. przed tąpnięciem) nie ma czego liczyć: oba warianty są fałszywe.
      const mark = state.marks[c.arg];
      return mark !== undefined && compare(state.turn - mark, c.op, c.amount);
    }
    case 'temp': return state.temperature !== null && compare(state.temperature, c.op, c.amount);
    case 'time': {
      // Godzina dnia porównuje się z godziną bieżącego dnia gry, pełny czas z pełnym czasem.
      const now = c.time.length === 5 ? state.time.slice(11) : state.time;
      return c.op === '>=' ? now >= c.time : now < c.time;
    }
    case 'value': return ctx.value != null && c.values.includes(normalizeValue(ctx.value));
    default: break;
  }
  let result: boolean;
  switch (c.kind) {
    case 'flag': result = state.flags[c.arg] === true; break;
    case 'has': result = state.items[c.arg] === INVENTORY; break;
    case 'here': result = isVisibleHere(world, state, c.arg); break;
    default: result = state.location === c.arg; break;
  }
  return c.negated ? !result : result;
}

export function checkAll(world: World, state: GameState, conds: Condition[], ctx: ConditionContext = {}): boolean {
  return conds.every((c) => checkCondition(world, state, c, ctx));
}

/** Czy przedmiot albo postać jest widoczna w bieżącej lokacji (nie w ekwipunku). */
export function isVisibleHere(world: World, state: GameState, id: Id): boolean {
  if (id in world.npcs) return state.npcs[id] === state.location;
  const item = world.items[id];
  if (!item || state.items[id] !== state.location) return false;
  return checkAll(world, state, item.visibleWhen);
}
