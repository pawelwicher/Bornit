// BORNIT w terminalu: npm run play
// npm run play:debug (albo node tools/play-cli.ts --debug) pokazuje odpowiedź parsera, zdarzenia silnika,
// decyzje strażnika, czasy i tokeny. node tools/play-cli.ts --no-narrator pokazuje same teksty autorskie
// (jak przed kamieniem milowym 2), a --characters-only teksty autorskie i postacie z głosem Bielika. Uwaga: Windows PowerShell 5.1 zjada „--” w „npm run play -- --debug”.
//
// Wymaga Ollamy z Bielikiem (adres i model: packages/llm/src/config.ts, zmienne BORNIT_*).
// Bez Ollamy kończy się czytelnym komunikatem i kodem 1.
import readline from 'node:readline';
import { readContent, readNpcPrompts, readPrompt } from '@bornit/content';
import {
  createInitialState, loadWorld, WorldError, type GameState, type TurnResult, type World,
} from '@bornit/engine';
import {
  createGameLlm, describeEvent, describeResult, loadConfig, OllamaClient, OllamaError, playTurn, type GameLlm,
} from '@bornit/llm';
import {
  formatClock, formatHeader, painter, TextFlow, uiList, uiText, WIDTH,
} from './lib/terminal.ts';

const debug = process.argv.includes('--debug');
const useNarrator = !process.argv.includes('--no-narrator');
const charactersOnly = process.argv.includes('--characters-only');
const paint = painter(Boolean(process.stdout.isTTY) && !process.env['NO_COLOR']);
const print = (...lines: string[]) => { for (const l of lines) process.stdout.write(`${l}\n`); };
const fail = (...lines: string[]) => { for (const l of lines) process.stderr.write(`${paint('red3', l)}\n`); };
const dim = (text: string) => print(paint('g3', text));

function loadGame(): World | null {
  try {
    return loadWorld(readContent());
  } catch (e) {
    if (!(e instanceof WorldError)) throw e;
    fail('Dane świata są niespójne (npm run validate):', ...e.problems.map((p) => `  ${p}`));
    return null;
  }
}

/** Nagłówek lokacji i (w trybie --debug) odpowiedź parsera z komendą po sprawdzeniu przez silnik. */
function showResult(world: World, r: TurnResult): void {
  if (debug) for (const line of describeResult(r)) dim(line);
  if (r.moved) {
    const clock = formatClock(r.hud.time, uiList(world, 't.ui.dni_tygodnia'));
    print('', ...formatHeader(r.location.name, clock, paint, WIDTH, r.hud.heat));
  }
}

/** Gra turę i pokazuje ją. Zwraca stan gry po rozmowie z postacią (pamięć, akcje postaci). */
async function show(world: World, state: GameState, input: string | null, llm: GameLlm): Promise<GameState> {
  const flow = new TextFlow((s) => process.stdout.write(s), paint);
  let result: TurnResult | null = null;
  const events = playTurn(world, state, input, llm);
  for (let next = await events.next(); ; next = await events.next()) {
    if (next.done) {
      state = next.value;
      break;
    }
    const ev = next.value;
    if (ev.type === 'result') {
      result = ev.result;
      showResult(world, result);
    } else if (ev.type === 'text') {
      flow.text(ev);
    } else {
      const line = debug ? describeEvent(ev) : null;
      if (line) {
        flow.end();
        dim(line);
      }
    }
  }
  flow.end();
  const parse = result?.parse;
  if (parse && !parse.ok && parse.reason !== 'invalid') {
    dim(uiText(world, parse.reason === 'timeout' ? 't.ui.parser_za_wolno' : 't.ui.parser_bez_ollamy'));
  }
  return state;
}

async function main(): Promise<number> {
  const world = loadGame();
  if (!world) return 1;
  const config = loadConfig();
  const client = new OllamaClient({
    url: config.ollamaUrl, model: config.model, keepAlive: config.keepAlive, numCtx: config.numCtx,
  });

  print(paint('cu5', uiText(world, 't.ui.tytul')), paint('g4', uiText(world, 't.ui.wskazowka')));
  if (debug && process.stdout.columns !== undefined && process.stdout.columns < WIDTH) {
    dim(`[okno ma ${process.stdout.columns} kolumn, gra pisze wiersze do ${WIDTH} znaków]`);
  }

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

  dim(uiText(world, 't.ui.budzenie'));
  try {
    const ms = await client.warmup(config.warmupTimeoutMs);
    if (debug) dim(`[model gotowy po ${ms} ms]`);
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
  }, { narrator: useNarrator, charactersOnly });
  const exitWords = new Set(uiList(world, 't.ui.slowa_wyjscia').map((w) => w.toLocaleLowerCase('pl-PL')));
  let state = await show(world, createInitialState(world), null, llm);

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
  // Readline zamyka się sam na końcu wejścia (potok) albo po Ctrl+C, także w trakcie tury.
  // Wtedy dokończamy turę i wiersze już wczytane, ale nie pokazujemy znaku zachęty.
  let open = true;
  rl.on('close', () => { open = false; });
  rl.on('SIGINT', () => rl.close());
  rl.setPrompt(paint('och3', '> '));
  const prompt = () => { if (open) rl.prompt(); };
  print('');
  prompt();
  for await (const input of rl) {
    // Przy poleceniach z potoku terminal ich nie wyświetla, więc dopisujemy je, żeby zapis gry był czytelny.
    if (!process.stdin.isTTY) print(paint('och3', input));
    if (exitWords.has(input.trim().replace(/[.!]+$/, '').toLocaleLowerCase('pl-PL'))) break;
    state = await show(world, state, input, llm);
    // Po zakończeniu (plansza i dedykacja już na ekranie) gra nie czeka na następne polecenie.
    if (state.ended !== null) break;
    print('');
    prompt();
  }
  rl.close();
  print('', paint('g4', uiText(world, 't.ui.koniec')));
  return 0;
}

main().then(
  (code) => { process.exitCode = code; },
  (e: unknown) => {
    fail(`Błąd: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
    process.exitCode = 1;
  },
);
