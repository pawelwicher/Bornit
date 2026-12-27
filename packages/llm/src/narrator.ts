// Narrator: Bielik opowiada wynik tury z tekstów autorskich wskazanych przez silnik.
//
// Przebieg jednej tury:
// 1. Teksty tury dzielą się na fragmenty: ciągi tekstów z narrate = true opowiada Bielik,
//    resztę (cytaty, wypowiedzi, komunikaty) gra pokazuje dosłownie.
// 2. Tekst Bielika płynie strumieniem i dzieli się na zdania. Strażnik sprawdza każde zdanie,
//    zanim gracz je zobaczy.
// 3. Odrzucone zdanie przerywa generowanie. Jeśli gracz nic jeszcze nie zobaczył, Bielik pisze
//    jeszcze raz z uwagą w prompcie, a za drugim razem gra pokazuje tekst autorski. Jeśli część
//    tekstu już jest na ekranie, opowieść kończy się na ostatnim dobrym zdaniu.
// 4. Na końcu gra dopisuje zdania autorskie z faktami obowiązkowymi i cytatami, których zabrakło.
// 5. Gdy Ollama nie działa albo nie zdąży, gra pokazuje tekst autorski: działa jak bez narratora.
// 6. Wypowiedzi postaci z głosem Bielika (voice) oddaje modułowi postaci (character.ts). Jego wynik
//    wraca do silnika przez applyTalk, a teksty z akcji postaci opowiada dalej, jak resztę tury.
import {
  applyTalk, type GameState, type Id, type TurnResult, type TurnText, type TurnTextKind, type World,
} from '@bornit/engine';
import type { Characters } from './character.ts';
import { narratorMessages, splitNarratorTemplate } from './context.ts';
import { checkFinal, checkSentence, completingSentences, guardContext, promptRules, type GuardReason, type PromptRules } from './guard.ts';
import { OllamaError, type OllamaClient } from './ollama.ts';
import { takeSentences } from './sentences.ts';

export type NarrationEvent =
  /** Tekst dla gracza. `block` rośnie z każdym fragmentem tury, więc klient wie, gdzie zacząć akapit. */
  | { type: 'text'; block: number; kind: TurnTextKind; text: string; source: 'bielik' | 'autor'; speaker?: Id }
  /** Strażnik odrzucił zdanie (dla trybu debug i logów, nie dla gracza). */
  | { type: 'rejected'; block: number; attempt: number; sentence: string; reason: GuardReason; detail: string }
  /** Fragment pokazany jako tekst autorski, bo Bielik zawiódł. `speaker`: postać (bez niego narrator). */
  | { type: 'fallback'; block: number; why: string; speaker?: Id }
  /** Dopisane zdania autorskie z brakującymi faktami lub cytatami. */
  | { type: 'completed'; block: number; facts: string[]; quotes: string[] }
  | { type: 'stats'; block: number; attempt: number; firstTokenMs: number | null; ms: number; promptTokens: number; outputTokens: number; speaker?: Id }
  /** Postać poprosiła o akcję; `allowed` mówi, czy silnik się zgodził. */
  | { type: 'intent'; block: number; npc: Id; intent: Id; allowed: boolean };

export interface NarratorOptions {
  /** Szablon z content/prompts/narrator.md. */
  promptTemplate: string;
  firstTokenTimeoutMs: number;
  totalTimeoutMs: number;
  temperature?: number;
  /** Postacie z głosem Bielika. Bez nich wypowiedzi postaci idą dosłownie. */
  characters?: Characters;
  /** Tryb porównania (etap 0 z PLAN.md): opisy i wyniki akcji tekstem autorskim, a postacie dalej mówią. */
  charactersOnly?: boolean;
}

/** Fragment tury: ciąg tekstów do opowiedzenia albo jeden tekst dosłowny. */
type Part = { narrate: true; texts: TurnText[] } | { narrate: false; text: TurnText };

function parts(texts: TurnText[], narrate = true): Part[] {
  const out: Part[] = [];
  for (const t of texts) {
    const last = out[out.length - 1];
    if (!t.narrate || !narrate) out.push({ narrate: false, text: t });
    else if (last?.narrate) last.texts.push(t);
    else out.push({ narrate: true, texts: [t] });
  }
  return out;
}

/** Uwaga do drugiej próby. Nie zdradza, co dokładnie było nie tak, bo to mógłby być sekret. */
const WARNINGS: Record<GuardReason, string> = {
  sekret: 'poprzednia wersja wspomniała o czymś, czego gracz jeszcze nie zna. Trzymaj się wyłącznie faktów i obiektów z listy.',
  nieodkryte: 'poprzednia wersja wspomniała o czymś, czego gracz jeszcze nie zna. Trzymaj się wyłącznie faktów i obiektów z listy.',
  obce_znaki: 'poprzednia wersja nie była zwykłym polskim tekstem. Pisz tylko po polsku, bez znaczników i formatowania.',
  obcy_jezyk: 'poprzednia wersja nie była po polsku. Pisz tylko po polsku.',
  poza_rola: 'poprzednia wersja mówiła w pierwszej osobie albo o samej grze. Opowiadaj tylko fakty tej tury, w drugiej osobie.',
  cytat_promptu: 'poprzednia wersja powtarzała twoje zasady. Opowiedz po prostu fakty tej tury własnymi słowami.',
  za_dlugie: 'poprzednia wersja była za długa. Pisz krócej.',
  cena: 'poprzednia wersja podała kwotę, której nie ma w faktach. Podawaj tylko kwoty z faktów.',
  zaprzeczenie: 'poprzednia wersja twierdziła, że czegoś nie ma, a fakty tego nie mówią. Opowiedz tylko to, co jest w faktach.',
};

/** Licznik bloków tury i to, czy gracz w tej turze przeszedł w inne miejsce. */
interface TellCounter {
  block: number;
  moved: boolean;
}

export class Narrator {
  private readonly client: OllamaClient;
  private readonly opts: NarratorOptions;
  /** Zasady narratora, których nie wolno mu recytować. */
  private readonly rules: PromptRules;

  constructor(client: OllamaClient, opts: NarratorOptions) {
    splitNarratorTemplate(opts.promptTemplate); // zły szablon wychodzi przy starcie, nie w pierwszej turze
    this.client = client;
    this.opts = opts;
    this.rules = promptRules(opts.promptTemplate, ...Object.values(WARNINGS));
  }

  /**
   * Opowiada turę. Teksty bez narrate idą dosłownie, w swojej kolejności, a wypowiedzi z voice
   * mówią postacie. Zwraca stan gry po rozmowie (pamięć, akcje postaci); bez rozmowy to stan tury.
   * `signal` przerywa turę (gracz zamknął kartę): Bielik przestaje pisać, a dalsze fragmenty przepadają.
   */
  async *tell(world: World, turn: TurnResult, input: string, signal?: AbortSignal): AsyncGenerator<NarrationEvent, GameState> {
    return yield* this.tellTexts(world, turn.state, turn.texts, input, { block: 0, moved: turn.moved }, signal);
  }

  private async *tellTexts(world: World, start: GameState, texts: TurnText[], input: string, counter: TellCounter, signal?: AbortSignal): AsyncGenerator<NarrationEvent, GameState> {
    let state = start;
    let last: TurnTextKind | null = null;
    for (const part of parts(texts, !this.opts.charactersOnly)) {
      if (signal?.aborted) return state;
      // W trybie porównania kolejne opisy to jeden akapit, tak jak w authoredEvents.
      const kind = part.narrate ? null : part.text.kind;
      const sameBlock = this.opts.charactersOnly && kind === 'description' && last === 'description';
      const block = sameBlock ? counter.block - 1 : counter.block++;
      last = kind;
      if (part.narrate) {
        yield* this.narrate(world, state, part.texts, input, block, counter.moved, signal);
        continue;
      }
      const t = part.text;
      if (t.voice && this.opts.characters) {
        const outcome = yield* this.opts.characters.speak(world, state, t, input, block, signal);
        const talk = applyTalk(world, state, outcome);
        state = yield* this.tellTexts(world, talk.state, talk.texts, input, counter, signal);
        continue;
      }
      yield { type: 'text', block, kind: t.kind, text: t.text, source: 'autor', ...(t.speaker ? { speaker: t.speaker } : {}) };
    }
    return state;
  }

  private async *narrate(world: World, state: GameState, texts: TurnText[], input: string, block: number, moved: boolean, signal?: AbortSignal): AsyncGenerator<NarrationEvent> {
    const ctx = guardContext(world, state, texts, 'narrator', null, this.rules);
    const kind: TurnTextKind = texts.some((t) => t.kind === 'narration') ? 'narration' : 'description';
    const shown: string[] = [];
    const say = (text: string, source: 'bielik' | 'autor'): NarrationEvent => ({ type: 'text', block, kind, text, source });
    let warning: string | undefined;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const messages = narratorMessages({
        template: this.opts.promptTemplate, world, state, texts, input, moved, ...(warning ? { warning } : {}),
      });
      let buffer = '';
      let rejected: GuardReason | null = null;
      // Sprawdza zdania i oddaje te, które przeszły. Zwraca false po pierwszym odrzuconym.
      const release = function* (sentences: string[]): Generator<NarrationEvent, boolean> {
        for (const sentence of sentences) {
          const v = checkSentence(sentence, ctx, shown.join(' ').length);
          if (!v.ok) {
            rejected = v.reason;
            yield { type: 'rejected', block, attempt, sentence, reason: v.reason, detail: v.detail };
            return false;
          }
          shown.push(sentence);
          yield say(sentence, 'bielik');
        }
        return true;
      };

      try {
        for await (const ev of this.client.stream(messages, {
          temperature: this.opts.temperature ?? 0.7,
          // Polski tekst to około 2,5 znaku na token, plus zapas.
          numPredict: Math.ceil(ctx.maxChars / 2) + 20,
          firstTokenTimeoutMs: this.opts.firstTokenTimeoutMs,
          totalTimeoutMs: this.opts.totalTimeoutMs,
          ...(signal ? { signal } : {}),
        })) {
          if (ev.type === 'done') {
            yield* release(takeSentences(buffer, true).sentences);
            buffer = '';
            yield { type: 'stats', block, attempt, firstTokenMs: ev.firstTokenMs, ms: ev.ms, promptTokens: ev.promptTokens, outputTokens: ev.outputTokens };
            break;
          }
          buffer += ev.text;
          const { sentences, rest } = takeSentences(buffer);
          buffer = rest;
          // Przerwanie pętli zamyka strumień, więc Bielik przestaje pisać odrzucony tekst.
          if (!(yield* release(sentences))) break;
        }
      } catch (e) {
        if (!(e instanceof OllamaError)) throw e;
        if (shown.length === 0) {
          yield* this.fallback(texts, kind, block, e.message);
          return;
        }
        break;
      }
      if (rejected !== null && shown.length === 0 && attempt === 1) {
        warning = WARNINGS[rejected];
        continue;
      }
      if (shown.length === 0) {
        yield* this.fallback(texts, kind, block, rejected ? `strażnik odrzucił obie próby (${rejected})` : 'Bielik nic nie napisał');
        return;
      }
      break;
    }

    const missing = checkFinal(shown.join(' '), ctx);
    const extra = completingSentences(texts, missing);
    for (const sentence of extra) yield say(sentence, 'autor');
    if (missing.missingFacts.length || missing.missingQuotes.length) {
      yield { type: 'completed', block, facts: missing.missingFacts, quotes: missing.missingQuotes };
    }
  }

  private *fallback(texts: TurnText[], kind: TurnTextKind, block: number, why: string): Generator<NarrationEvent> {
    yield { type: 'fallback', block, why };
    for (const t of texts) yield { type: 'text', block, kind, text: t.text, source: 'autor' };
  }
}
