// Jedna tura gry od polecenia do ostatniego zdania: parser, silnik, narrator i postacie.
// Wspólne dla gry w terminalu (tools/play-cli.ts) i serwera gry (apps/server).
import {
  runTurn, startGame, type GameState, type ParserPort, type TurnResult, type TurnText, type World,
} from '@bornit/engine';
import { Characters } from './character.ts';
import type { LlmConfig } from './config.ts';
import { Narrator, type NarrationEvent } from './narrator.ts';
import type { OllamaClient } from './ollama.ts';
import { LlmParser } from './parser-llm.ts';

/** Prompty z content/prompts. */
export interface GamePrompts {
  parser: string;
  narrator: string;
  /** Wspólny szablon postaci (postac.md). */
  character: string;
  /** Opisy faz postaci: ścieżka z npcs.json (np. `prompts/henryk.md`) → treść. */
  personas: Record<string, string>;
}

export interface GameLlm {
  parser: ParserPort;
  /** Bez narratora gra pokazuje teksty autorskie, a postacie nie mają pamięci. */
  narrator: Narrator | null;
}

/**
 * Parser, narrator i postacie z ustawieniami z config.ts. `charactersOnly` to tryb porównania:
 * bez narratora, ale z postaciami. `narrator: false` wyłącza oba.
 */
export function createGameLlm(client: OllamaClient, config: LlmConfig, prompts: GamePrompts, opts: { narrator?: boolean; charactersOnly?: boolean } = {}): GameLlm {
  const timeouts = { firstTokenTimeoutMs: config.narratorFirstTokenTimeoutMs, totalTimeoutMs: config.narratorTotalTimeoutMs };
  return {
    parser: new LlmParser(client, { promptTemplate: prompts.parser, timeoutMs: config.parserTimeoutMs }),
    narrator: opts.narrator === false
      ? null
      : new Narrator(client, {
        promptTemplate: prompts.narrator,
        ...timeouts,
        ...(opts.charactersOnly ? { charactersOnly: true } : {}),
        characters: new Characters(client, { promptTemplate: prompts.character, personas: prompts.personas, ...timeouts }),
      }),
  };
}

/** Wynik silnika (najpierw) albo zdarzenie narratora i postaci. */
export type TurnEvent = { type: 'result'; result: TurnResult } | NarrationEvent;

/**
 * Tura: najpierw wynik silnika (`result`: lokacja, czas, komenda), potem zdania narratora i postaci.
 * Zwraca stan po turze razem z pamięcią rozmowy i akcjami postaci. `input === null` to początek gry.
 * Kto przerwie pętlę wcześniej, dostaje stan silnika bez pamięci rozmowy (strumień Bielika się zamyka).
 * `signal` przerywa turę od razu, także gdy Bielik jeszcze nie zaczął pisać (np. gracz zamknął kartę).
 * Postać, która pisze na ekranie (`uppercase`), mówi tu wielkimi literami; jej pamięć zostaje zwykła.
 */
export async function* playTurn(world: World, state: GameState, input: string | null, llm: GameLlm, signal?: AbortSignal): AsyncGenerator<TurnEvent, GameState> {
  const result = input === null ? startGame(world, state) : await runTurn(world, state, input, { parser: llm.parser });
  yield { type: 'result', result };
  if (!llm.narrator) {
    for (const ev of authoredEvents(result.texts)) yield onScreen(world, ev);
    return result.state;
  }
  const story = llm.narrator.tell(world, result, input ?? '', signal);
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
export function onScreen(world: World, ev: NarrationEvent): NarrationEvent {
  if (ev.type !== 'text' || ev.speaker === undefined || !world.npcs[ev.speaker]?.uppercase) return ev;
  return { ...ev, text: ev.text.replace(/^[\s—–-]+/, '').toLocaleUpperCase('pl-PL') };
}

/** Teksty autorskie jako zdarzenia, bez Bielika. Kolejne opisy lokacji tworzą jeden akapit. */
export function* authoredEvents(texts: TurnText[]): Generator<NarrationEvent> {
  let block = -1;
  let last: TurnText['kind'] | null = null;
  for (const t of texts) {
    if (!(last === 'description' && t.kind === 'description')) block++;
    last = t.kind;
    yield { type: 'text', block, kind: t.kind, text: t.text, source: 'autor', ...(t.speaker ? { speaker: t.speaker } : {}) };
  }
}

// ---------- Diagnostyka (play-cli --debug, log serwera): nie dla gracza ----------

/** Odpowiedź parsera i komenda po sprawdzeniu przez silnik. */
export function describeResult(r: TurnResult): string[] {
  const lines: string[] = [];
  const p = r.parse;
  if (p) {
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
export function describeEvent(ev: NarrationEvent): string | null {
  switch (ev.type) {
    case 'rejected': return `[strażnik] odrzucone (próba ${ev.attempt}, ${ev.reason}: ${ev.detail}): ${ev.sentence}`;
    case 'fallback': return `[${ev.speaker ?? 'narrator'}] tekst autorski: ${ev.why}`;
    case 'completed': return `[strażnik] dopisane z tekstu autorskiego: ${[...ev.facts, ...ev.quotes.map((q) => `„${q}”`)].join('; ')}`;
    case 'intent': return `[${ev.npc}] akcja ${ev.intent}${ev.allowed ? '' : ': silnik odmówił'}`;
    case 'stats': return `[${ev.speaker ?? 'narrator'} ${ev.firstTokenMs ?? '–'} ms do pierwszego słowa, ${ev.ms} ms całość, ${ev.promptTokens}+${ev.outputTokens} tok.]`;
    default: return null;
  }
}
