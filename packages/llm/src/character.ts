// Postać w wolnej rozmowie: Bielik mówi za nią, ale wie tylko to, co odsłonił silnik (npc.ts).
// Kwestie z reguł idą na ekran dosłownie (game.ts), bez Bielika.
//
// Przebieg jednej wypowiedzi:
// 1. Prompt: zasady wspólne (content/prompts/postac.md), prompt bieżącej fazy postaci, fakty,
//    które postać zna, i ostatnie wymiany jako wcześniejsze tury.
// 2. Odpowiedź to zwykły tekst: same słowa postaci. Niczego w świecie nie zmienia.
// 3. Tekst płynie strumieniem, zdanie po zdaniu przez strażnika. Postać może mówić w pierwszej
//    osobie, ale nie o grze ani o modelu. Odrzucone zdanie
//    przerywa generowanie: gdy gracz nic jeszcze nie zobaczył, Bielik mówi drugi raz z uwagą
//    w prompcie, a po drugim odrzuceniu pada tekst awaryjny. Gdy część wypowiedzi już jest
//    na ekranie, kończy się ona na ostatnim dobrym zdaniu.
// 4. Słowa gracza i postaci wracają do silnika, do pamięci rozmowy (rememberTalk).
import {
  currentPhase, spokenWords, type GameState, type Id, type TalkOutcome, type TurnText, type TurnTextKind, type World,
} from '@bornit/engine';
import { characterMessages, splitCharacterTemplate } from './context.ts';
import { checkSentence, guardContext, promptRules, type GuardReason, type PromptRules } from './guard.ts';
import { OllamaError, type OllamaClient } from './ollama.ts';
import { takeSentences } from './sentences.ts';

export type ScreenEvent =
  /** Tekst dla gracza. `block` rośnie z każdym akapitem tury, więc klient wie, gdzie zacząć nowy. */
  | { type: 'text'; block: number; kind: TurnTextKind; text: string; source: 'bielik' | 'autor'; speaker?: Id }
  /** Strażnik odrzucił zdanie (dla trybu debug i logów, nie dla gracza). */
  | { type: 'rejected'; block: number; attempt: number; sentence: string; reason: GuardReason; detail: string }
  /** Wypowiedź pokazana jako tekst autorski, bo Bielik zawiódł. */
  | { type: 'fallback'; block: number; why: string; speaker: Id }
  | { type: 'stats'; block: number; attempt: number; firstTokenMs: number | null; ms: number; promptTokens: number; outputTokens: number; speaker: Id };

export interface CharacterOptions {
  /** Wspólne zasady postaci z content/prompts/postac.md. */
  promptTemplate: string;
  /** Prompty faz: ścieżka z npcs.json (np. `prompts/henryk.md`) → treść pliku. */
  personas: Record<string, string>;
  firstTokenTimeoutMs: number;
  totalTimeoutMs: number;
  temperature?: number;
}

/** Uwaga do drugiej próby. Nie zdradza, co dokładnie było nie tak, bo to mógłby być sekret. */
const WARNINGS: Record<GuardReason, string> = {
  sekret: 'poprzednia odpowiedź mówiła o czymś, czego nie wiesz. Mów tylko o tym, co wiesz.',
  nieodkryte: 'poprzednia odpowiedź mówiła o czymś, czego nie wiesz. Mów tylko o tym, co wiesz.',
  obce_znaki: 'poprzednia odpowiedź nie była zwykłym polskim tekstem. Mów tylko po polsku, bez znaczników.',
  obcy_jezyk: 'poprzednia odpowiedź nie była po polsku. Mów tylko po polsku.',
  poza_rola: 'poprzednia odpowiedź wyszła z roli. Mów tylko jako ta postać, nigdy o grze, programie ani modelu.',
  cytat_promptu: 'poprzednia odpowiedź powtarzała twoje zasady. Odpowiedz po swojemu, jako ta postać, nie mów o zasadach.',
  za_dlugie: 'poprzednia odpowiedź była za długa. Mów krócej.',
  cena: 'poprzednia odpowiedź podała inną cenę. Podawaj tylko cenę, którą znasz, i nie schodź z niej sam.',
};

/** Myślnik dialogowy na początku wypowiedzi, jak w tekstach autorskich. */
const DASH = '— ';
const stripDash = (s: string) => s.replace(/^[\s—–-]+/, '');

/**
 * Etykieta z własną nazwą albo aliasem na początku wypowiedzi („Dyspozytor: …”, „BORNIT: …”): Bielik
 * pisze czasem jak w scenariuszu. Inny początek z dwukropkiem („Słuchaj: …”) zostaje.
 */
function stripSpeaker(sentence: string, names: string[]): string {
  const m = /^([^:.!?]{1,30}\.?):\s*/u.exec(sentence);
  const label = m?.[1]?.trim().toLocaleLowerCase('pl-PL');
  if (!m || label === undefined || !names.includes(label)) return sentence;
  return stripDash(sentence.slice(m[0].length));
}

export class Characters {
  private readonly client: OllamaClient;
  private readonly opts: CharacterOptions;
  /** Wspólne zasady postaci (postac.md), których nie wolno recytować. Opis postaci wolno. */
  private readonly rules: PromptRules;

  constructor(client: OllamaClient, opts: CharacterOptions) {
    splitCharacterTemplate(opts.promptTemplate); // zły szablon wychodzi przy starcie, nie w rozmowie
    this.client = client;
    this.opts = opts;
    this.rules = promptRules(opts.promptTemplate, ...Object.values(WARNINGS));
  }

  /** Prompt bieżącej fazy postaci. Brak pliku to błąd konfiguracji, nie Bielika. */
  private persona(world: World, state: GameState, npc: Id): string {
    const phase = currentPhase(world, state, npc);
    const text = phase ? this.opts.personas[phase.prompt] : undefined;
    if (text === undefined) throw new Error(`Brak promptu postaci ${npc}: ${phase?.prompt ?? '(postać nie ma faz)'}`);
    return text;
  }

  /**
   * Wolna wypowiedź postaci w tej turze. `text` to tekst awaryjny z silnika (voice = true).
   * Zwraca wymianę do pamięci rozmowy.
   */
  async *speak(world: World, state: GameState, text: TurnText, input: string, block: number, signal?: AbortSignal): AsyncGenerator<ScreenEvent, TalkOutcome> {
    const npc = text.speaker;
    if (npc === undefined) throw new Error(`Wypowiedź ${text.key} nie ma mówiącego`);
    const persona = this.persona(world, state, npc);
    const def = world.npcs[npc];
    const names = def ? [def.name, ...def.aliases].map((n) => n.toLocaleLowerCase('pl-PL')) : [];
    const ctx = guardContext(world, state, { npc, input }, this.rules);
    const shown: string[] = [];
    const line = (sentence: string): ScreenEvent => ({
      type: 'text', block, kind: 'speech', speaker: npc, source: 'bielik',
      text: shown.length === 1 ? `${DASH}${sentence}` : sentence,
    });
    const outcome = (): TalkOutcome => ({ npc, player: input, said: shown.join(' ') });
    const fallback = function* (why: string): Generator<ScreenEvent, TalkOutcome> {
      yield { type: 'fallback', block, why, speaker: npc };
      shown.length = 0;
      shown.push(spokenWords(text.text));
      yield { type: 'text', block, kind: 'speech', speaker: npc, source: 'autor', text: text.text };
      return outcome();
    };
    let warning: string | undefined;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const messages = characterMessages({
        template: this.opts.promptTemplate, persona, world, state, npc, input, ...(warning ? { warning } : {}),
      });
      let buffer = '';
      let rejected: GuardReason | null = null;
      const release = function* (sentences: string[]): Generator<ScreenEvent, boolean> {
        for (const raw of sentences) {
          const sentence = shown.length === 0 ? stripSpeaker(stripDash(raw), names) : raw;
          if (!sentence) continue;
          const v = checkSentence(sentence, ctx, shown.join(' ').length);
          if (!v.ok) {
            rejected = v.reason;
            yield { type: 'rejected', block, attempt, sentence, reason: v.reason, detail: v.detail };
            return false;
          }
          shown.push(sentence);
          yield line(sentence);
        }
        return true;
      };

      try {
        for await (const ev of this.client.stream(messages, {
          temperature: this.opts.temperature ?? 0.6,
          // Polski tekst to około 2,5 znaku na token, plus zapas.
          numPredict: Math.ceil(ctx.maxChars / 2) + 20,
          firstTokenTimeoutMs: this.opts.firstTokenTimeoutMs,
          totalTimeoutMs: this.opts.totalTimeoutMs,
          ...(signal ? { signal } : {}),
        })) {
          if (ev.type === 'done') {
            yield* release(takeSentences(buffer, true).sentences);
            yield { type: 'stats', block, attempt, firstTokenMs: ev.firstTokenMs, ms: ev.ms, promptTokens: ev.promptTokens, outputTokens: ev.outputTokens, speaker: npc };
            break;
          }
          const { sentences, rest } = takeSentences(buffer + ev.text);
          buffer = rest;
          // Przerwanie pętli zamyka strumień, więc Bielik przestaje pisać odrzucony tekst.
          if (!(yield* release(sentences))) break;
        }
      } catch (e) {
        if (!(e instanceof OllamaError)) throw e;
        if (shown.length === 0) return yield* fallback(e.message);
        break;
      }
      if (rejected !== null && shown.length === 0 && attempt === 1) {
        warning = WARNINGS[rejected];
        continue;
      }
      if (shown.length === 0) {
        return yield* fallback(rejected ? `strażnik odrzucił obie próby (${rejected})` : 'Bielik nic nie powiedział');
      }
      break;
    }

    return outcome();
  }
}
