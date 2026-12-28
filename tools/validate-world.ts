// Sprawdza spójność danych świata: npm run validate
// Kończy się kodem 1, gdy są błędy. Ostrzeżenia tylko wypisuje.
import { existsSync } from 'node:fs';
import { loadWorld, sceneRefPaths, validateWorld, WorldError, type Issue } from '@bornit/engine';
import { contentPath, readContent } from '@bornit/content';
import { TITLE_FILES } from './lib/web-assets.ts';

function main(): number {
  let issues: Issue[];
  try {
    const world = loadWorld(readContent());
    issues = validateWorld(world);
    // Grafiki sprawdza narzędzie, bo silnik nie zagląda na dysk. Brak grafiki to na razie ostrzeżenie.
    for (const loc of Object.values(world.locations)) {
      for (const path of sceneRefPaths(loc.scene)) {
        if (!existsSync(contentPath(path))) {
          issues.push({ level: 'warning', where: `lokacja ${loc.id}`, message: `brak grafiki ${path}` });
        }
      }
    }
    // Intro i ekran tytułowy idą do przeglądarki jako pliki, więc brak któregoś zatrzymałby jej start.
    for (const file of [...world.game.opening.pages.map((p) => p.scene), ...TITLE_FILES]) {
      if (!existsSync(contentPath(file))) issues.push({ level: 'error', where: 'game.json, opening', message: `brak pliku ${file}` });
    }
    // Prompty postaci też sprawdza narzędzie. Bez promptu postać nie mogłaby mówić.
    for (const npc of Object.values(world.npcs)) {
      const prompts = npc.phases.map((p) => ({ where: `faza ${p.id}`, prompt: p.prompt }));
      if (npc.arguments) prompts.push({ where: 'argumenty', prompt: npc.arguments.prompt });
      for (const { where, prompt } of prompts) {
        if (!existsSync(contentPath(prompt))) {
          issues.push({ level: 'error', where: `postać ${npc.id}, ${where}`, message: `brak pliku ${prompt}` });
        }
      }
    }
  } catch (e) {
    if (e instanceof WorldError) {
      console.error(e.message);
      return 1;
    }
    throw e;
  }

  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warning');
  for (const i of errors) console.error(`BŁĄD        ${i.where}: ${i.message}`);
  for (const i of warnings) console.log(`ostrzeżenie ${i.where}: ${i.message}`);
  console.log(`Świat: ${count(errors.length, 'błąd', 'błędy', 'błędów')}, ${count(warnings.length, 'ostrzeżenie', 'ostrzeżenia', 'ostrzeżeń')}.`);
  return errors.length ? 1 : 0;
}

process.exitCode = main();

/** Liczba z polską odmianą: 1 błąd, 2 błędy, 5 błędów, 22 błędy, 12 błędów. */
function count(n: number, one: string, few: string, many: string): string {
  const word = n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
  return `${n} ${word}`;
}
