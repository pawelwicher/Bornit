// BORNIT w terminalu: npm run play
// npm run play:debug (albo node tools/play-cli.ts --debug) pokazuje odpowiedź parsera, zdarzenia silnika,
// decyzje strażnika, czasy i tokeny. node tools/play-cli.ts --no-narrator pokazuje same teksty autorskie
// (jak przed kamieniem milowym 2). Uwaga: Windows PowerShell 5.1 zjada „--” w „npm run play -- --debug”.
//
// Wymaga Ollamy z Bielikiem (adres i model: packages/llm/src/config.ts, zmienne BORNIT_*).
// Bez Ollamy kończy się czytelnym komunikatem i kodem 1.
import readline from 'node:readline';
import {
  createInitialState, loadWorld, runTurn, startGame, WorldError, type GameState, type TurnResult, type World,
} from '@bornit/engine';
import {
  Characters, LlmParser, loadConfig, Narrator, OllamaClient, OllamaError, type NarrationEvent,
} from '@bornit/llm';
import { readContent, readNpcPrompts, readPrompt } from './lib/read-content.ts';
import {
  formatClock, formatHeader, formatTexts, painter, TextFlow, uiList, uiText, WIDTH,
} from './lib/terminal.ts';

const debug = process.argv.includes('--debug');
const useNarrator = !process.argv.includes('--no-narrator');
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

/** Wiersz diagnostyki narratora, postaci i strażnika (tylko w trybie --debug). */
function debugLine(ev: NarrationEvent): string | null {
  switch (ev.type) {
    case 'rejected': return `[strażnik] odrzucone (próba ${ev.attempt}, ${ev.reason}: ${ev.detail}): ${ev.sentence}`;
    case 'fallback': return `[${ev.speaker ?? 'narrator'}] tekst autorski: ${ev.why}`;
    case 'completed': return `[strażnik] dopisane z tekstu autorskiego: ${[...ev.facts, ...ev.quotes.map((q) => `„${q}”`)].join('; ')}`;
    case 'intent': return `[${ev.npc}] akcja ${ev.intent}${ev.allowed ? '' : ': silnik odmówił'}`;
    case 'stats': return `[${ev.speaker ?? 'narrator'} ${ev.firstTokenMs ?? '–'} ms do pierwszego słowa, ${ev.ms} ms całość, ${ev.promptTokens}+${ev.outputTokens} tok.]`;
    default: return null;
  }
}

/** Pokazuje turę. Zwraca stan gry po rozmowie z postacią (pamięć, akcje postaci). */
async function show(world: World, r: TurnResult, input: string, narrator: Narrator | null): Promise<GameState> {
  let state = r.state;
  if (debug && r.parse) {
    const p = r.parse;
    const cost = [p.ms !== undefined ? `${p.ms} ms` : null, p.ok && p.promptTokens ? `${p.promptTokens} tok.` : null]
      .filter(Boolean).join(', ');
    dim(`[parser ${cost}] ${p.ok ? (p.raw ?? '') : `${p.reason}: ${p.detail ?? ''}`}`);
    if (r.command) {
      const c = r.command;
      const fields = (['object', 'tool', 'target', 'direction'] as const)
        .filter((f) => c[f] !== null).map((f) => `${f}=${c[f]}`);
      dim(`[silnik] ${[c.intent, c.verb ?? '', ...fields].filter(Boolean).join(' ')}` +
        (r.events.length ? ` · zdarzenia: ${r.events.join(', ')}` : ''));
    }
  }
  if (r.moved) {
    print('', ...formatHeader(r.location.name, formatClock(r.hud.time, uiList(world, 't.ui.dni_tygodnia')), paint));
  }
  if (narrator) {
    const flow = new TextFlow((s) => process.stdout.write(s), paint);
    const events = narrator.tell(world, r, input);
    for (let next = await events.next(); ; next = await events.next()) {
      if (next.done) {
        state = next.value;
        break;
      }
      const ev = next.value;
      if (ev.type === 'text') {
        flow.text(ev);
        continue;
      }
      const line = debug ? debugLine(ev) : null;
      if (line) {
        flow.end();
        dim(line);
      }
    }
    flow.end();
  } else {
    print(...formatTexts(r.texts, paint));
  }
  if (r.parse && !r.parse.ok && r.parse.reason !== 'invalid') {
    dim(uiText(world, r.parse.reason === 'timeout' ? 't.ui.parser_za_wolno' : 't.ui.parser_bez_ollamy'));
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

  const parser = new LlmParser(client, { promptTemplate: readPrompt('parser'), timeoutMs: config.parserTimeoutMs });
  const timeouts = { firstTokenTimeoutMs: config.narratorFirstTokenTimeoutMs, totalTimeoutMs: config.narratorTotalTimeoutMs };
  const narrator = useNarrator
    ? new Narrator(client, {
      promptTemplate: readPrompt('narrator'),
      ...timeouts,
      characters: new Characters(client, { promptTemplate: readPrompt('postac'), personas: readNpcPrompts(world), ...timeouts }),
    })
    : null;
  const exitWords = new Set(uiList(world, 't.ui.slowa_wyjscia').map((w) => w.toLocaleLowerCase('pl-PL')));
  let state = createInitialState(world);
  state = await show(world, startGame(world, state), '', narrator);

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
    const r = await runTurn(world, state, input, { parser });
    state = await show(world, r, input, narrator);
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
