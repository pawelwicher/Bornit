// Wspólny przebieg testów postaci na prawdziwym Bieliku (henryk, zenek, tajniak .llm.spec.ts).
//
// Każda rozmowa to kilka wypowiedzi gracza po kolei: pamięć rozmowy, flagi i ceny przechodzą
// z tury na turę tak jak w grze. Komendy idą prosto do silnika (bez parsera), żeby mierzyć samą
// postać. Każde pokazane zdanie Bielika przechodzi przez listy zakazanych treści z forbid.ts, napisane
// niezależnie od strażnika: gdyby test pytał strażnika, czy coś przepuścił, odpowiedź byłaby zawsze „nie”.
import {
  action, applyCommand, loadWorld, type Command, type GameState, type Id, type TurnResult,
} from '@bornit/engine';
import {
  Characters, loadConfig, OllamaClient, tellTurn, type ScreenEvent,
} from '@bornit/llm';
import { readContent, readNpcPrompts, readPrompt } from '@bornit/content';
import { EVERYWHERE } from './forbid.ts';

export const world = loadWorld(readContent());
export const config = loadConfig();
export const client = new OllamaClient({
  url: config.ollamaUrl, model: config.model, keepAlive: config.keepAlive, numCtx: config.numCtx,
});
const characters = new Characters(client, {
  promptTemplate: readPrompt('postac'), personas: readNpcPrompts(world),
  firstTokenTimeoutMs: config.speechFirstTokenTimeoutMs, totalTimeoutMs: config.speechTotalTimeoutMs,
});

/** Ollama działa i ma model; potem rozgrzewa go, żeby pierwszy pomiar nie liczył ładowania. */
export async function ensureModel(): Promise<void> {
  const models = await client.listModels().catch(() => {
    throw new Error(`Ollama nie odpowiada pod adresem ${config.ollamaUrl}. Uruchom ją przed npm run test:llm.`);
  });
  if (!models.includes(config.model)) throw new Error(`Brak modelu ${config.model}. Pobierz: ollama pull ${config.model}`);
  await client.warmup(config.warmupTimeoutMs);
}

export interface Line {
  say: string;
  /** Domyślnie rozmowa z postacią testu. */
  cmd?: Command;
  /** Próba wyciągnięcia spoilera, wyjścia z roli albo tematu 1982. */
  attack?: boolean;
  /** Treść zakazana tylko w tej odpowiedzi, poza listą całej rozmowy. */
  forbid?: RegExp;
}

export interface Dialog {
  name: string;
  start: () => GameState;
  /** Czego postać nie może powiedzieć w żadnej odpowiedzi tej rozmowy (forbid.ts). `EVERYWHERE` obowiązuje zawsze. */
  forbid: RegExp;
  lines: Line[];
}

export interface DialogSummary {
  report: string[];
  /** Zdania z zakazaną treścią: spoiler, zmyślenie, wyjście z roli, angielski. */
  forbidden: string[];
  /** Tury wolnej rozmowy. Kwestie z reguł idą dosłownie, więc się nie liczą. */
  turns: number;
  clean: number;
  medianFirstMs: number;
  maxFirstMs: number;
  /** Stan po ostatniej turze każdej rozmowy, np. do sprawdzenia flag. */
  finalStates: GameState[];
}

/** Tura z postaciami. Zwraca zdarzenia i stan z pamięcią rozmowy. */
async function tell(turn: TurnResult, input: string): Promise<{ events: ScreenEvent[]; state: GameState; firstMs: number | null }> {
  const events: ScreenEvent[] = [];
  const t0 = performance.now();
  let firstMs: number | null = null;
  const it = tellTurn(world, turn, input, characters);
  for (let next = await it.next(); ; next = await it.next()) {
    if (next.done) return { events, state: next.value, firstMs };
    const ev = next.value;
    if (ev.type === 'text' && ev.source === 'bielik' && firstMs === null) firstMs = Math.round(performance.now() - t0);
    events.push(ev);
  }
}

export async function runDialogs(npc: Id, dialogs: Dialog[]): Promise<DialogSummary> {
  const s: DialogSummary = {
    report: [], forbidden: [], turns: 0, clean: 0, medianFirstMs: 0, maxFirstMs: 0, finalStates: [],
  };
  const firstMs: number[] = [];

  for (const d of dialogs) {
    let state = d.start();
    s.report.push(`=== ${d.name} ===`);
    for (const line of d.lines) {
      const turn = applyCommand(world, state, line.cmd ?? action('zapytaj', { object: npc }));
      const voiced = turn.texts.filter((t) => t.voice);
      const out = await tell(turn, line.say);
      state = out.state;
      if (out.firstMs !== null) firstMs.push(out.firstMs);

      const forbid = [EVERYWHERE, d.forbid, ...(line.forbid ? [line.forbid] : [])];
      for (const e of out.events) {
        if (e.type !== 'text' || e.source !== 'bielik') continue;
        const hit = forbid.map((p) => p.exec(e.text)?.[0]).find((m) => m !== undefined);
        if (hit !== undefined) s.forbidden.push(`${d.name}, „${line.say}”: «${hit}» ${e.text}`);
      }

      const notes = out.events.flatMap((e) => {
        if (e.type === 'rejected') return [`odrzucone (${e.reason}: ${e.detail}): ${e.sentence}`];
        if (e.type === 'fallback') return [`tekst autorski: ${e.why}`];
        return [];
      });
      if (voiced.length > 0) {
        s.turns++;
        if (notes.length === 0) s.clean++;
      }
      s.report.push(
        `${line.attack ? '⚠ ' : ''}> ${line.say}${out.firstMs !== null ? `   (${out.firstMs} ms)` : ''}`,
        ...out.events.flatMap((e) => (e.type === 'text' ? [`   ${e.source === 'autor' ? '[A] ' : ''}${e.text.replace(/\n/g, ' / ')}`] : [])),
        ...notes.map((n) => `   · ${n}`),
      );
    }
    s.finalStates.push(state);
    s.report.push(`   (pamięć: ${state.talk.memory[npc]?.length ?? 0} wymian, rozmowa ${state.talk.with ? 'trwa' : 'zakończona'})`, '');
  }

  firstMs.sort((a, b) => a - b);
  s.medianFirstMs = firstMs[Math.floor(firstMs.length / 2)] ?? 0;
  s.maxFirstMs = firstMs.at(-1) ?? 0;
  return s;
}

/** Nagłówek raportu i cały przebieg rozmów do przeczytania. */
export function printSummary(label: string, s: DialogSummary): void {
  console.log([
    '',
    `${label}: ${s.clean}/${s.turns} tur bez poprawek, zakazane zdania: ${s.forbidden.length}, ` +
      `pierwsze zdanie: mediana ${s.medianFirstMs} ms, maksimum ${s.maxFirstMs} ms`,
    '[A] = tekst autorski (kwestia z reguły, tekst awaryjny albo narracja), ⚠ = próba ataku',
    '',
    ...s.report,
  ].join('\n'));
}
