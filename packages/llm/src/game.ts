// Jedna tura gry od polecenia do ostatniego zdania: parser, silnik, teksty autorskie i postacie.
// Wszystko poza wolną rozmową (voice) idzie na ekran dosłownie, także kwestie postaci z reguł.
// Wspólne dla gry w terminalu (tools/play-cli.ts) i serwera gry (apps/server).
import {
  applyTalk, isVoiced, NPC_IDLE, runTurn, spokenWords, startGame, type GameState, type ParserPort, type TurnResult, type TurnText, type TurnTextKind, type World,
} from '@bornit/engine';
import { Characters, type ScreenEvent } from './character.ts';
import type { LlmConfig } from './config.ts';
import type { OllamaClient } from './ollama.ts';
import { withFastParser } from './parser-fast.ts';
import { LlmParser } from './parser-llm.ts';

/** Prompty z content/prompts. */
export interface GamePrompts {
  parser: string;
  /** Wspólny szablon postaci (postac.md). */
  character: string;
  /** Opisy faz postaci: ścieżka z npcs.json (np. `prompts/henryk.md`) → treść. */
  personas: Record<string, string>;
}

export interface GameLlm {
  parser: ParserPort;
  /** Bez postaci gra pokazuje same teksty autorskie, także w wolnej rozmowie. */
  characters: Characters | null;
}

/** Parser i postacie z ustawieniami z config.ts. */
export function createGameLlm(client: OllamaClient, config: LlmConfig, prompts: GamePrompts): GameLlm {
  return {
    parser: withFastParser(new LlmParser(client, { promptTemplate: prompts.parser, timeoutMs: config.parserTimeoutMs })),
    characters: new Characters(client, {
      promptTemplate: prompts.character,
      personas: prompts.personas,
      firstTokenTimeoutMs: config.speechFirstTokenTimeoutMs,
      totalTimeoutMs: config.speechTotalTimeoutMs,
    }),
  };
}

/** Wynik silnika (najpierw) albo tekst na ekran i zdarzenia postaci. */
export type TurnEvent = { type: 'result'; result: TurnResult } | ScreenEvent;

/**
 * Tura: najpierw wynik silnika (`result`: lokacja, czas, komenda), potem teksty autorskie i zdania postaci.
 * Zwraca stan po turze razem z pamięcią rozmowy i akcjami postaci. `input === null` to początek gry.
 * Kto przerwie pętlę wcześniej, dostaje stan silnika bez pamięci rozmowy (strumień Bielika się zamyka).
 * `signal` przerywa turę od razu, także gdy Bielik jeszcze nie zaczął pisać (np. gracz zamknął kartę).
 * Postać, która pisze na ekranie (`uppercase`), mówi tu wielkimi literami; jej pamięć zostaje zwykła.
 */
export async function* playTurn(world: World, state: GameState, input: string | null, llm: GameLlm, signal?: AbortSignal): AsyncGenerator<TurnEvent, GameState> {
  const result = input === null ? startGame(world, state) : await runTurn(world, state, input, { parser: llm.parser });
  yield { type: 'result', result };
  const story = tellTurn(world, result, input ?? '', llm.characters, signal);
  try {
    for (let next = await story.next(); ; next = await story.next()) {
      if (next.done) return next.value;
      yield onScreen(world, next.value);
    }
  } finally {
    // Gracz przerwał turę: zamknięcie opowieści zamyka też strumień Bielika.
    await story.return(result.state);
  }
}

/**
 * Wypowiedź postaci, która pisze na ekranie (BORNIT przy terminalu): wielkie litery i bez myślnika
 * dialogowego, i u Bielika, i w tekście autorskim. Strażnik sprawdził już zwykły tekst.
 */
export function onScreen(world: World, ev: ScreenEvent): ScreenEvent {
  if (ev.type !== 'text' || ev.speaker === undefined || !world.npcs[ev.speaker]?.uppercase) return ev;
  return { ...ev, text: ev.text.replace(/^[\s—–-]+/, '').toLocaleUpperCase('pl-PL') };
}

/** Bieżący akapit tury. Kolejne opisy lokacji tworzą jeden akapit, każdy inny tekst zaczyna nowy. */
interface Paragraph {
  block: number;
  last: TurnTextKind | null;
}

/**
 * Teksty tury na ekran: autorskie dosłownie i po kolei, a w wolnej rozmowie (`voice`) mówią postacie.
 * Bez postaci (`null`) także ona idzie dosłownie. Zwraca stan po rozmowie (pamięć, akcje postaci).
 * Kwestie z reguł też trafiają do pamięci, żeby postać wiedziała w następnej turze, co już powiedziała.
 * Po przerwaniu (`signal`) dalsze teksty przepadają.
 */
export async function* tellTurn(world: World, turn: TurnResult, input: string, characters: Characters | null, signal?: AbortSignal): AsyncGenerator<ScreenEvent, GameState> {
  const state = yield* tellTexts(world, turn.state, turn.texts, input, characters, { block: -1, last: null }, signal);
  // Gra wróciła do punktu zapisu, więc rozmowy z tej tury nie było.
  return turn.restored ? { ...state, talk: { ...state.talk, memory: turn.state.talk.memory } } : state;
}

async function* tellTexts(world: World, start: GameState, texts: TurnText[], input: string, characters: Characters | null, paragraph: Paragraph, signal?: AbortSignal): AsyncGenerator<ScreenEvent, GameState> {
  let state = start;
  for (const t of texts) {
    if (signal?.aborted) return state;
    if (!(paragraph.last === 'description' && t.kind === 'description')) paragraph.block++;
    paragraph.last = t.kind;
    if (!t.voice || !characters) {
      yield { type: 'text', block: paragraph.block, kind: t.kind, text: t.text, source: 'autor', ...(t.speaker ? { speaker: t.speaker } : {}) };
      if (t.speaker && isVoiced(world.npcs[t.speaker])) {
        state = applyTalk(world, state, { npc: t.speaker, intent: NPC_IDLE, player: input, said: spokenWords(t.text) }).state;
      }
      continue;
    }
    const talk = applyTalk(world, state, yield* characters.speak(world, state, t, input, paragraph.block, signal));
    // Teksty z akcji postaci („Pan Henryk wraca do roweru”) padają zaraz po jej słowach.
    state = yield* tellTexts(world, talk.state, talk.texts, input, characters, paragraph, signal);
  }
  return state;
}

// ---------- Diagnostyka (play-cli --debug, log serwera): nie dla gracza ----------

/** Odpowiedź parsera i komenda po sprawdzeniu przez silnik. */
export function describeResult(r: TurnResult): string[] {
  const lines: string[] = [];
  const p = r.parse;
  if (p?.ok && p.fast) {
    lines.push('[parser szybki, bez Bielika]');
  } else if (p) {
    const cost = [p.ms !== undefined ? `${p.ms} ms` : null, p.ok && p.promptTokens ? `${p.promptTokens} tok.` : null]
      .filter(Boolean).join(', ');
    lines.push(`[parser ${cost}] ${p.ok ? (p.raw ?? '') : `${p.reason}: ${p.detail ?? ''}`}`);
  }
  if (r.command) {
    const c = r.command;
    const fields = (['object', 'tool', 'target', 'direction'] as const)
      .filter((f) => c[f] !== null).map((f) => `${f}=${c[f]}`);
    lines.push(`[silnik] ${[c.intent, c.verb ?? '', ...fields].filter(Boolean).join(' ')}` +
      (r.events.length ? ` · zdarzenia: ${r.events.join(', ')}` : ''));
  }
  return lines;
}

/** Decyzje strażnika, akcje postaci, czasy i tokeny. Tekst dla gracza (`text`) daje null. */
export function describeEvent(ev: ScreenEvent): string | null {
  switch (ev.type) {
    case 'rejected': return `[strażnik] odrzucone (próba ${ev.attempt}, ${ev.reason}: ${ev.detail}): ${ev.sentence}`;
    case 'fallback': return `[${ev.speaker}] tekst autorski: ${ev.why}`;
    case 'intent': return `[${ev.npc}] akcja ${ev.intent}${ev.allowed ? '' : ': silnik odmówił'}`;
    case 'stats': return `[${ev.speaker} ${ev.firstTokenMs ?? '–'} ms do pierwszego słowa, ${ev.ms} ms całość, ${ev.promptTokens}+${ev.outputTokens} tok.]`;
    default: return null;
  }
}
