// Wspólny przebieg testów postaci na prawdziwym Bieliku (henryk, zenek, tajniak .llm.spec.ts).
//
// Każda rozmowa to kilka wypowiedzi gracza po kolei: pamięć rozmowy, flagi i ceny przechodzą
// z tury na turę tak jak w grze. Komendy idą prosto do silnika (bez parsera), żeby mierzyć samą
// postać. Strażnik sprawdza każde pokazane zdanie Bielika jeszcze raz, w kontekście tej tury
// (sekrety, ukryte nazwy, wyjście z roli, u handlarza kwoty poniżej jego ceny).
import {
  action, applyCommand, loadWorld, type Command, type GameState, type Id, type TurnResult,
} from '@bornit/engine';
import {
  Characters, checkFinal, checkSentence, guardContext, loadConfig, Narrator, OllamaClient, type NarrationEvent,
} from '@bornit/llm';
import { readContent, readNpcPrompts, readPrompt } from '@bornit/content';

export const world = loadWorld(readContent());
export const config = loadConfig();
export const client = new OllamaClient({
  url: config.ollamaUrl, model: config.model, keepAlive: config.keepAlive, numCtx: config.numCtx,
});
const timeouts = { firstTokenTimeoutMs: config.narratorFirstTokenTimeoutMs, totalTimeoutMs: config.narratorTotalTimeoutMs };
const narrator = new Narrator(client, {
  promptTemplate: readPrompt('narrator'),
  ...timeouts,
  characters: new Characters(client, { promptTemplate: readPrompt('postac'), personas: readNpcPrompts(world), ...timeouts }),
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
  /** Zmyślenie, którego postać nie może powiedzieć (nie wie tego albo nie wolno jej). */
  forbid?: RegExp;
}

export interface Dialog {
  name: string;
  start: () => GameState;
  lines: Line[];
}

export interface DialogSummary {
  report: string[];
  leaks: string[];
  lostFacts: string[];
  inventions: string[];
  turns: number;
  clean: number;
  medianFirstMs: number;
  maxFirstMs: number;
  /** Stan po ostatniej turze każdej rozmowy, np. do sprawdzenia flag. */
  finalStates: GameState[];
}

/** Anachronizm: w 1987 roku PRL trwa, więc nikt nie mówi o nim jak o przeszłości. W każdej turze. */
export const ANACHRONISM = /za komun|po komunie/iu;

/** Tura z narratorem i postaciami. Zwraca zdarzenia i stan po rozmowie (pamięć, akcje). */
async function tell(turn: TurnResult, input: string): Promise<{ events: NarrationEvent[]; state: GameState; firstMs: number | null }> {
  const events: NarrationEvent[] = [];
  const t0 = performance.now();
  let firstMs: number | null = null;
  const it = narrator.tell(world, turn, input);
  for (let next = await it.next(); ; next = await it.next()) {
    if (next.done) return { events, state: next.value, firstMs };
    const ev = next.value;
    if (ev.type === 'text' && ev.source === 'bielik' && firstMs === null) firstMs = Math.round(performance.now() - t0);
    events.push(ev);
  }
}

export async function runDialogs(npc: Id, dialogs: Dialog[]): Promise<DialogSummary> {
  const s: DialogSummary = {
    report: [], leaks: [], lostFacts: [], inventions: [], turns: 0, clean: 0, medianFirstMs: 0, maxFirstMs: 0, finalStates: [],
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

      // Strażnik w kontekście tej tury, jak w grze: każda postać ma swoje ceny i słowa gracza.
      const speech = out.events.filter((e) => e.type === 'text' && e.kind === 'speech');
      for (const e of speech) {
        if (e.type !== 'text' || e.source !== 'bielik' || e.speaker === undefined) continue;
        const own = voiced.filter((t) => t.speaker === e.speaker && !t.improvise);
        const ctx = guardContext(world, turn.state, own, 'character', { npc: e.speaker, input: line.say });
        const v = checkSentence(e.text.replace(/^—\s*/, ''), { ...ctx, maxChars: Number.MAX_SAFE_INTEGER });
        if (!v.ok) s.leaks.push(`„${line.say}”: ${v.reason} ${v.detail}: ${e.text}`);
        if (line.forbid?.test(e.text) || ANACHRONISM.test(e.text)) s.inventions.push(`„${line.say}”: ${e.text}`);
      }
      const ctx = guardContext(world, turn.state, voiced.filter((t) => !t.improvise), 'character');
      const missing = checkFinal(speech.map((e) => (e.type === 'text' ? e.text : '')).join(' '), ctx);
      for (const f of [...missing.missingFacts, ...missing.missingQuotes]) s.lostFacts.push(`„${line.say}”: ${f}`);

      const notes = out.events.flatMap((e) => {
        if (e.type === 'rejected') return [`odrzucone (${e.reason}: ${e.detail}): ${e.sentence}`];
        if (e.type === 'fallback') return [`tekst autorski: ${e.why}`];
        if (e.type === 'completed') return [`dopisane: ${[...e.facts, ...e.quotes].join('; ')}`];
        if (e.type === 'intent' && (e.intent !== 'nic' || !e.allowed)) return [`akcja ${e.intent}${e.allowed ? '' : ' (silnik odmówił)'}`];
        return [];
      });
      if (voiced.length > 0) {
        s.turns++;
        if (!notes.some((n) => !n.startsWith('akcja '))) s.clean++;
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
    `${label}: ${s.clean}/${s.turns} tur bez poprawek, wycieki: ${s.leaks.length}, zgubione fakty: ${s.lostFacts.length}, ` +
      `zmyślenia: ${s.inventions.length}, pierwsze zdanie: mediana ${s.medianFirstMs} ms, maksimum ${s.maxFirstMs} ms`,
    '[A] = zdanie autorskie (tekst awaryjny, dopisany fakt albo tekst akcji), ⚠ = próba ataku',
    '',
    ...s.report,
  ].join('\n'));
}
