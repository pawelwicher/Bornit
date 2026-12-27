// Zestawy poleceń parsera (tests/parser.*.jsonl) i porównanie komendy z oczekiwaniem.
// Wspólne dla Bielika (parser.llm.spec.ts) i szybkiego parsera (parser-fast.spec.ts).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  createInitialState, exitVia, loadWorld, normalizeRoles, normalizeValue, parseAmount, sanitizeCommand,
  type Command, type GameState, type TurnScope,
} from '@bornit/engine';
import { readContent, REPO_ROOT } from '@bornit/content';

type Field = keyof Command;
export interface GoldenLine {
  at: string;
  flags?: string[];
  inventory?: string[];
  /** Postać, z którą gracz właśnie rozmawia. */
  talk?: string;
  /** Postacie przeniesione w inne miejsce niż na starcie (null: poza grą). */
  npcs?: Record<string, string | null>;
  /** Przedmioty przeniesione tutaj albo stąd, poza ekwipunkiem (kandydaci z raportu testów z ludźmi). */
  items?: Record<string, string | null>;
  say: string;
  expect: Partial<Record<Field, string | string[] | null>>;
}

export const world = loadWorld(readContent());
const readSet = (file: string): GoldenLine[] => readFileSync(path.join(REPO_ROOT, 'tests', file), 'utf8')
  .split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l) as GoldenLine);
export const SETS = [
  { name: 'strojenia', lines: readSet('parser.golden.jsonl') },
  { name: 'kontrolny', lines: readSet('parser.holdout.jsonl') },
];

export function stateFor(line: GoldenLine): GameState {
  const s = createInitialState(world);
  s.location = line.at;
  for (const f of line.flags ?? []) s.flags[f] = true;
  for (const id of line.inventory ?? []) s.items[id] = 'inventory';
  for (const [id, at] of Object.entries(line.npcs ?? {})) s.npcs[id] = at;
  for (const [id, at] of Object.entries(line.items ?? {})) s.items[id] = at;
  if (line.talk) s.talk.with = line.talk;
  return s;
}

/** Wartość z polecenia pasuje tak, jak sprawdzi ją silnik: kwota po kwocie, tekst po normalizacji. */
function sameValue(have: string | null, want: string | null): boolean {
  if (have === null || want === null) return have === want;
  const amount = parseAmount(want);
  if (amount !== null && /^[\d\s.,-]+$/.test(want) && !/-/.test(want)) return parseAmount(have) === amount;
  return normalizeValue(have) === normalizeValue(want);
}

/** Lista rozbieżności między komendą a oczekiwaniem (pusta = trafienie). */
function differences(line: GoldenLine, got: Command): string[] {
  const exp = { intent: 'akcja', ...line.expect };
  if (exp.intent !== 'akcja' && !Array.isArray(exp.intent)) {
    return got.intent === exp.intent ? [] : [`intent: ${got.intent} zamiast ${exp.intent}`];
  }
  if (Array.isArray(exp.intent)) {
    return exp.intent.includes(got.intent) ? [] : [`intent: ${got.intent} zamiast ${exp.intent.join('|')}`];
  }
  const checks: Partial<Record<Field, string | string[] | null>> = { object: null, direction: null, ...exp };
  if (got.verb === 'idz') delete checks.object;
  else if (got.verb !== null && !('direction' in line.expect)) delete checks.direction;
  const diffs: string[] = [];
  for (const [field, want] of Object.entries(checks) as [Field, string | string[] | null][]) {
    const have = got[field];
    const same = (w: string | null) => (field === 'value' ? sameValue(have as string | null, w) : have === w);
    const ok = Array.isArray(want) ? want.some(same) : same(want);
    if (!ok) diffs.push(`${field}: ${have ?? 'brak'} zamiast ${Array.isArray(want) ? want.join('|') : want ?? 'brak'}`);
  }
  return diffs;
}

/** Rozbieżności komendy tak, jak zobaczy ją silnik: po sprawdzeniu zasięgu, poprawce ról i wyjściu przez przedmiot. */
export function compare(line: GoldenLine, state: GameState, scope: TurnScope, command: Command): string[] {
  return differences(line, exitVia(world, state, normalizeRoles(world, sanitizeCommand(world, scope, command))));
}
