// Parser na prawdziwym Bieliku: npm run test:llm
//
// Dwa zestawy w tym samym formacie:
// - parser.golden.jsonl: zestaw strojenia. Każdy błąd parsera z gry trafia tutaj, a prompt poprawiamy,
//   aż przejdzie.
// - parser.holdout.jsonl: zestaw kontrolny, na którym promptu NIE stroimy. Pokazuje, czy poprawki
//   uogólniają się na nowe polecenia, czy tylko uczą model zestawu strojenia.
//
// Każda linia to stan gry (lokacja, flagi, ekwipunek, rozmówca, miejsca postaci), polecenie gracza
// i oczekiwana komenda. Pole w `expect` może mieć listę dopuszczalnych wartości. Dla akcji
// niewymienione `object` i `direction` muszą być puste. Porównujemy tylko to, czego używa silnik:
// przy verb=idz liczy się kierunek, a object silnik pomija; przy innym czasowniku silnik pomija kierunek
// („wpisz kod” z direction=pracownia otwiera drzwi tak samo); `value` porównujemy tak jak silnik
// (kwota „tysiąc” to „1000”, hasło bez wielkości liter i znaków). Próg: 95% trafień, mediana < 1,5 s.
// Najdłuższy prompt musi się zmieścić w num_ctx razem z odpowiedzią, bo Ollama obcina go bez ostrzeżenia.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  buildScope, createInitialState, exitVia, loadWorld, normalizeRoles, normalizeValue, parseAmount, sanitizeCommand,
  type Command, type GameState,
} from '@bornit/engine';
import { LlmParser, loadConfig, OllamaClient } from '@bornit/llm';
import { readContent, readPrompt, REPO_ROOT } from '@bornit/content';

type Field = keyof Command;
interface GoldenLine {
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

const MIN_ACCURACY = 0.95;
const MAX_MEDIAN_MS = 1500;
/** Odpowiedź parsera (numPredict w parser-llm.ts). */
const PARSER_OUTPUT_TOKENS = 160;

const world = loadWorld(readContent());
const readSet = (file: string): GoldenLine[] => readFileSync(path.join(REPO_ROOT, 'tests', file), 'utf8')
  .split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l) as GoldenLine);
const SETS = [
  { name: 'strojenia', lines: readSet('parser.golden.jsonl') },
  { name: 'kontrolny', lines: readSet('parser.holdout.jsonl') },
];

const config = loadConfig();
const client = new OllamaClient({
  url: config.ollamaUrl, model: config.model, keepAlive: config.keepAlive, numCtx: config.numCtx,
});
const parser = new LlmParser(client, { promptTemplate: readPrompt('parser'), timeoutMs: config.parserTimeoutMs });

function stateFor(line: GoldenLine): GameState {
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
function compare(line: GoldenLine, got: Command): string[] {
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

describe(`parser LLM (${config.model})`, () => {
  beforeAll(async () => {
    const models = await client.listModels().catch(() => {
      throw new Error(`Ollama nie odpowiada pod adresem ${config.ollamaUrl}. Uruchom ją przed npm run test:llm.`);
    });
    if (!models.includes(config.model)) throw new Error(`Brak modelu ${config.model}. Pobierz: ollama pull ${config.model}`);
    await client.warmup(config.warmupTimeoutMs);
  });

  it.each(SETS)(`zestaw $name: co najmniej ${MIN_ACCURACY * 100}% trafień, mediana poniżej ${MAX_MEDIAN_MS} ms`, async ({ name, lines }) => {
    const misses: string[] = [];
    const times: number[] = [];
    let longest = { tokens: 0, at: '' };
    for (const line of lines) {
      const state = stateFor(line);
      const scope = buildScope(world, state);
      const r = await parser.parse(line.say, scope);
      if (r.ms !== undefined) times.push(r.ms);
      if (r.ok && r.promptTokens !== undefined && r.promptTokens > longest.tokens) longest = { tokens: r.promptTokens, at: line.at };
      if (!r.ok) {
        misses.push(`✗ [${line.at}] „${line.say}”: parser ${r.reason} (${r.detail ?? ''})`);
        continue;
      }
      // Porównujemy komendę tak, jak zobaczy ją silnik: po sprawdzeniu zasięgu, poprawce ról i wyjściu przez przedmiot.
      const diffs = compare(line, exitVia(world, state, normalizeRoles(world, sanitizeCommand(world, scope, r.command))));
      if (diffs.length) misses.push(`✗ [${line.at}] „${line.say}”: ${diffs.join(', ')}   ${r.raw ?? ''}`);
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)] ?? 0;
    const max = times[times.length - 1] ?? 0;
    const hits = lines.length - misses.length;
    const accuracy = hits / lines.length;
    console.log([
      '',
      `Parser LLM, zestaw ${name}: ${hits}/${lines.length} trafień (${(accuracy * 100).toFixed(1)}%), mediana ${median} ms, maksimum ${max} ms, ` +
        `najdłuższy prompt ${longest.tokens} tok. (${longest.at}, num_ctx ${config.numCtx})`,
      ...misses,
      '',
    ].join('\n'));
    expect(accuracy).toBeGreaterThanOrEqual(MIN_ACCURACY);
    expect(median).toBeLessThan(MAX_MEDIAN_MS);
    expect(longest.tokens + PARSER_OUTPUT_TOKENS).toBeLessThan(config.numCtx);
  });
});
