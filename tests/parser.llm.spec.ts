// Parser na prawdziwym Bieliku: npm run test:llm
//
// Dwa zestawy w tym samym formacie:
// - parser.golden.jsonl: zestaw strojenia. Każdy błąd parsera z gry trafia tutaj, a prompt poprawiamy,
//   aż przejdzie.
// - parser.holdout.jsonl: zestaw kontrolny, na którym promptu NIE stroimy. Pokazuje, czy poprawki
//   uogólniają się na nowe polecenia, czy tylko uczą model zestawu strojenia.
//
// Bielik dostaje tu każde polecenie, także te, które w grze przejmuje szybki parser. Drugi wynik,
// „w grze”, to trafność całości: szybki parser, a po nim Bielik.
//
// Każda linia to stan gry (lokacja, flagi, ekwipunek, rozmówca, miejsca postaci), polecenie gracza
// i oczekiwana komenda. Pole w `expect` może mieć listę dopuszczalnych wartości. Dla akcji
// niewymienione `object` i `direction` muszą być puste. Porównujemy tylko to, czego używa silnik:
// przy verb=idz liczy się kierunek, a object silnik pomija; przy innym czasowniku silnik pomija kierunek
// („wpisz kod” z direction=pracownia otwiera drzwi tak samo); `value` porównujemy tak jak silnik
// (kwota „tysiąc” to „1000”, hasło bez wielkości liter i znaków). Próg: 95% trafień, mediana < 1,5 s.
// Najdłuższy prompt musi się zmieścić w num_ctx razem z odpowiedzią, bo Ollama obcina go bez ostrzeżenia.
import { beforeAll, describe, expect, it } from 'vitest';
import { buildScope } from '@bornit/engine';
import { fastParse, LlmParser, loadConfig, OllamaClient } from '@bornit/llm';
import { readPrompt } from '@bornit/content';
import { compare, SETS, stateFor, world } from './support/parser-sets.ts';

const MIN_ACCURACY = 0.95;
const MAX_MEDIAN_MS = 1500;
/** Odpowiedź parsera (numPredict w parser-llm.ts). */
const PARSER_OUTPUT_TOKENS = 160;

const config = loadConfig();
const client = new OllamaClient({
  url: config.ollamaUrl, model: config.model, keepAlive: config.keepAlive, numCtx: config.numCtx,
});
const parser = new LlmParser(client, { promptTemplate: readPrompt('parser'), timeoutMs: config.parserTimeoutMs });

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
    let gameHits = 0;
    const times: number[] = [];
    let longest = { tokens: 0, at: '' };
    for (const line of lines) {
      const state = stateFor(line);
      const scope = buildScope(world, state);
      const r = await parser.parse(line.say, scope);
      const command = fastParse(line.say, scope) ?? (r.ok ? r.command : null);
      if (command && compare(line, state, scope, command).length === 0) gameHits++;
      if (r.ms !== undefined) times.push(r.ms);
      if (r.ok && r.promptTokens !== undefined && r.promptTokens > longest.tokens) longest = { tokens: r.promptTokens, at: line.at };
      if (!r.ok) {
        misses.push(`✗ [${line.at}] „${line.say}”: parser ${r.reason} (${r.detail ?? ''})`);
        continue;
      }
      const diffs = compare(line, state, scope, r.command);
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
      `W grze (szybki parser, potem Bielik): ${gameHits}/${lines.length} (${((gameHits / lines.length) * 100).toFixed(1)}%)`,
      ...misses,
      '',
    ].join('\n'));
    expect(accuracy).toBeGreaterThanOrEqual(MIN_ACCURACY);
    expect(gameHits).toBeGreaterThanOrEqual(hits);
    expect(median).toBeLessThan(MAX_MEDIAN_MS);
    expect(longest.tokens + PARSER_OUTPUT_TOKENS).toBeLessThan(config.numCtx);
  });
});
