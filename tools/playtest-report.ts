// Raport z testów z ludźmi: npm run playtest:report
// Czyta logi z logs/*.jsonl (albo z katalogu ze zmiennej BORNIT_LOGS), które zapisuje npm run dev:playtest,
// i zapisuje logs/raport.md: niezrozumiane polecenia, polecenia bez skutku, podpowiedzi, strażnik, czasy,
// przebieg każdej gry i kandydaci do zestawów parsera (bez poleceń, które już w nich są).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '@bornit/content';
import { buildReport, candidateKey, parseLog } from '../apps/server/src/playtest-report.ts';
import type { PlaytestEntry } from '../apps/server/src/playtest.ts';

const SETS = ['parser.golden.jsonl', 'parser.holdout.jsonl'];

/** Polecenia z zestawów parsera, żeby nie wracały jako kandydaci. */
function knownCommands(): Set<string> {
  const known = new Set<string>();
  for (const file of SETS) {
    for (const line of readFileSync(path.join(REPO_ROOT, 'tests', file), 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const { at, say } = JSON.parse(line) as { at: string; say: string };
      known.add(candidateKey(at, say));
    }
  }
  return known;
}

function main(): number {
  const dir = process.env['BORNIT_LOGS'] ?? path.join(REPO_ROOT, 'logs');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort() : [];
  if (!files.length) {
    console.log(`Brak logów w ${dir}. Testy z ludźmi zapisuje npm run dev:playtest.`);
    return 0;
  }
  const entries: PlaytestEntry[] = [];
  let skipped = 0;
  for (const f of files) {
    const log = parseLog(readFileSync(path.join(dir, f), 'utf8'));
    entries.push(...log.entries);
    skipped += log.skipped;
  }
  const out = path.join(dir, 'raport.md');
  writeFileSync(out, buildReport(entries, { generated: new Date(), files: files.length, skipped, known: knownCommands() }), 'utf8');
  const games = new Set(entries.map((e) => e.game)).size;
  const commands = entries.filter((e) => e.input !== null).length;
  console.log(`Raport: ${out} (gry: ${games}, polecenia: ${commands}${skipped ? `, pominięte wiersze: ${skipped}` : ''}).`);
  return 0;
}

process.exitCode = main();
