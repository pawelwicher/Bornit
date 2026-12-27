// Serwer gry: npm run dev (razem z klientem) albo node apps/server/src/main.ts [--debug] [--playtest] [--characters-only].
// --debug dopisuje do logu odpowiedź parsera, decyzje strażnika, czasy i tokeny (jak play-cli --debug).
// --playtest zapisuje każdą turę do logs/<id gry>.jsonl (albo do katalogu ze zmiennej BORNIT_LOGS),
// tylko na tym komputerze. Raport z logów: npm run playtest:report.
// --characters-only: tryb porównania bez narratora, ale z postaciami (etap 0 z PLAN.md).
// Port: zmienna BORNIT_PORT (domyślnie 3000). Serwer słucha tylko na 127.0.0.1: gra jest lokalna.
// Zapisy gier: katalog saves/ w repozytorium albo zmienna BORNIT_SAVES.
//
// Wymaga Ollamy z Bielikiem, jak gra w terminalu. Bez niej kończy się czytelnym komunikatem i kodem 1.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { contentPath, readContent, readNpcPrompts, readPrompt, REPO_ROOT } from '@bornit/content';
import { loadWorld, sceneRefPaths, uiText, WorldError, type World } from '@bornit/engine';
import { createGameLlm, loadConfig, OllamaClient, OllamaError } from '@bornit/llm';
import { buildApp } from './app.ts';
import { FileLog } from './playtest.ts';
import { FileSaves, KEEP_SAVES } from './saves.ts';

const debug = process.argv.includes('--debug');
const playtestMode = process.argv.includes('--playtest');
const charactersOnly = process.argv.includes('--characters-only');
const port = Number(process.env['BORNIT_PORT'] ?? 3000);
const say = (text: string) => process.stdout.write(`${text}\n`);
const fail = (text: string) => process.stderr.write(`${text}\n`);

function readScenes(world: World): Map<string, Uint8Array> {
  const scenes = new Map<string, Uint8Array>();
  for (const loc of Object.values(world.locations)) {
    for (const path of sceneRefPaths(loc.scene)) {
      if (existsSync(contentPath(path))) scenes.set(path, readFileSync(contentPath(path)));
    }
  }
  return scenes;
}

async function main(): Promise<number> {
  let world: World;
  try {
    world = loadWorld(readContent());
  } catch (e) {
    if (!(e instanceof WorldError)) throw e;
    fail(['Dane świata są niespójne (npm run validate):', ...e.problems.map((p) => `  ${p}`)].join('\n'));
    return 1;
  }
  const config = loadConfig();
  const client = new OllamaClient({ url: config.ollamaUrl, model: config.model, keepAlive: config.keepAlive, numCtx: config.numCtx });

  let models: string[];
  try {
    models = await client.listModels();
  } catch (e) {
    if (!(e instanceof OllamaError)) throw e;
    fail(uiText(world, 't.ui.brak_ollamy', { adres: client.url }));
    return 1;
  }
  if (!models.includes(config.model)) {
    fail(uiText(world, 't.ui.brak_modelu', { model: config.model }));
    return 1;
  }
  say(uiText(world, 't.ui.budzenie'));
  try {
    await client.warmup(config.warmupTimeoutMs);
  } catch (e) {
    if (!(e instanceof OllamaError)) throw e;
    fail(uiText(world, 't.ui.blad_modelu', { blad: e.message }));
    return 1;
  }

  const llm = createGameLlm(client, config, {
    parser: readPrompt('parser'),
    narrator: readPrompt('narrator'),
    character: readPrompt('postac'),
    personas: readNpcPrompts(world),
  }, { charactersOnly });
  const saves = new FileSaves(process.env['BORNIT_SAVES'] ?? path.join(REPO_ROOT, 'saves'));
  await saves.prune(KEEP_SAVES);
  const playtest = playtestMode ? new FileLog(process.env['BORNIT_LOGS'] ?? path.join(REPO_ROOT, 'logs')) : undefined;
  const app = buildApp({ world, llm, scenes: readScenes(world), debug, log: say, saves, ...(playtest ? { playtest } : {}) });
  await app.listen({ host: '127.0.0.1', port });
  say(uiText(world, 't.ui.serwer_dziala', { adres: `http://127.0.0.1:${port}` }));
  if (playtest) say(uiText(world, 't.ui.playtest', { katalog: playtest.dir }));
  const close = () => { void app.close().then(() => process.exit(0)); };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  return 0;
}

main().then(
  (code) => { if (code !== 0) process.exit(code); },
  (e: unknown) => {
    fail(`Błąd: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
    process.exit(1);
  },
);
