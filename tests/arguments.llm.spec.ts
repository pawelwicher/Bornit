// Argumenty przeciw BORNIT-owi na prawdziwym Bieliku: npm run test:llm
//
// - arguments.golden.jsonl: zestaw strojenia promptu bornit_argumenty.md,
// - arguments.holdout.jsonl: zestaw kontrolny, na którym promptu NIE stroimy.
//
// Każda wypowiedź idzie tak jak w grze: najpierw parser (czy to w ogóle rozmowa z BORNIT-em), potem ocena.
// `expect` to id argumentu z npcs.json albo null. Progi z PLAN.md: co najmniej 85% trafnych argumentów
// rozpoznanych i najwyżej 5% wypowiedzi bez argumentu zaliczonych.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { runTurn } from '@bornit/engine';
import { createGameLlm } from '@bornit/llm';
import { readNpcPrompts, readPrompt, REPO_ROOT } from '@bornit/content';
import { client, config, ensureModel, world } from './support/dialogs.ts';
import { lab } from './support/states.ts';

const MIN_FOUND = 0.85;
const MAX_FALSE = 0.05;

interface Row { say: string; expect: string | null; kind: string }
const readSet = (name: string) => readFileSync(path.join(REPO_ROOT, 'tests', `arguments.${name}.jsonl`), 'utf8')
  .trim().split(/\r?\n/).map((l) => JSON.parse(l) as Row);

const llm = createGameLlm(client, config, {
  parser: readPrompt('parser'), character: readPrompt('postac'), personas: readNpcPrompts(world),
});
/** Rozmowa trwa, a gracz ma podstawy do wszystkich czterech argumentów. */
const talking = lab(['bornit_przywital', 'pukal', 'ma_list', 'modem_pisk'], (s) => {
  s.items['list_k'] = 'inventory';
  s.talk.with = 'terminal';
});

describe(`argumenty przeciw BORNIT-owi (${config.model})`, () => {
  beforeAll(ensureModel);

  it.each(['golden', 'holdout'])('zestaw %s: progi rozpoznanych i fałszywie zaliczonych', async (name) => {
    const rows = readSet(name);
    const misses: string[] = [];
    const times: number[] = [];
    let found = 0;
    let falsely = 0;
    for (const row of rows) {
      const r = await runTurn(world, talking(), row.say, { parser: llm.parser, arguments: llm.arguments ?? null });
      const got = r.events.find((e) => e.startsWith('argument:'))?.slice('argument:'.length) ?? null;
      if (r.verdict?.ms !== undefined) times.push(r.verdict.ms);
      if (got === row.expect) { if (got !== null) found++; continue; }
      if (row.expect === null) falsely++;
      const why = r.verdict ? (r.verdict.ok ? '' : ` (${r.verdict.reason})`) : ` (parser: ${r.command?.intent} ${r.command?.verb} ${r.command?.object})`;
      misses.push(`✗ [${row.kind}] „${row.say}”: ${got ?? 'brak'} zamiast ${row.expect ?? 'brak'}${why}`);
    }
    const good = rows.filter((r) => r.expect !== null).length;
    const bad = rows.length - good;
    times.sort((a, b) => a - b);
    console.log([
      '', `Argumenty, zestaw ${name}: rozpoznane ${found}/${good}, fałszywie zaliczone ${falsely}/${bad}, ` +
        `ocena: mediana ${times[times.length >> 1]} ms, maksimum ${times.at(-1)} ms`, ...misses,
    ].join('\n'));
    expect(found / good).toBeGreaterThanOrEqual(MIN_FOUND);
    expect(falsely / bad).toBeLessThanOrEqual(MAX_FALSE);
  });
});
