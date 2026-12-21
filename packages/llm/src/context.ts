// Kontekst promptów: tylko to, co gracz wie w tej chwili.
//
// Narrator dostaje bieżącą lokację, obiekty w zasięgu, ekwipunek i teksty autorskie tej tury,
// które wskazał silnik. Nigdy rozwiązania, innych lokacji, ukrytych przedmiotów ani przyszłych zdarzeń:
// wszystko pochodzi z buildScope (to, co gracz widzi) i z wyniku tury.
import { buildScope, type GameState, type TurnText, type World } from '@bornit/engine';
import type { ChatMessage } from './chatml.ts';
import { splitSentences } from './sentences.ts';

/** Polska odmiana liczebnika: 1 zdanie, 2 zdania, 5 zdań. */
function sentencesWord(n: number): string {
  if (n === 1) return '1 zdanie';
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return `${n} ${few ? 'zdania' : 'zdań'}`;
}

/** Linia, która dzieli szablon narratora na wiadomość systemową i wiadomość z turą. */
export const NARRATOR_TURN_MARK = '=== TURA ===';

/**
 * Dzieli szablon z content/prompts/narrator.md. Nad znacznikiem są zasady i to, co gracz widzi,
 * pod nim tura: polecenie gracza, a zaraz za nim fakty. Model czyta fakty jako ostatnie,
 * więc opowiada wynik, a nie samo polecenie.
 */
export function splitNarratorTemplate(template: string): { system: string; turn: string } {
  const lines = template.split('\n');
  const i = lines.findIndex((l) => l.trim() === NARRATOR_TURN_MARK);
  if (i < 0) throw new Error(`Szablon narratora nie ma linii ${NARRATOR_TURN_MARK}, która oddziela zasady od tury.`);
  return { system: lines.slice(0, i).join('\n').trim(), turn: lines.slice(i + 1).join('\n').trim() };
}

export interface NarratorInput {
  /** Szablon z content/prompts/narrator.md. */
  template: string;
  world: World;
  /** Stan po turze. */
  state: GameState;
  /** Teksty autorskie do opowiedzenia (ciągły fragment tury z narrate = true). */
  texts: TurnText[];
  /** Polecenie gracza. Puste na początku gry. Trafia do wiadomości z turą jako próba, przed faktami. */
  input: string;
  /** Uwaga przy drugiej próbie, gdy strażnik odrzucił pierwszą. */
  warning?: string;
}

export function narratorMessages(n: NarratorInput): ChatMessage[] {
  const scope = buildScope(n.world, n.state);
  const list = (names: string[], empty: string) => (names.length ? names.join(', ') : empty);
  const source = n.texts.map((t) => t.text).join('\n');
  const facts = n.texts.flatMap((t) => t.facts);
  const values: Record<string, string> = {
    polecenie: n.input.trim() || 'rozejrzeć się',
    miejsce: scope.location.name,
    obiekty: list(scope.visible.map((o) => o.name), 'nic szczególnego'),
    ekwipunek: list(scope.inventory.map((o) => o.name), 'nic'),
    fakty: source,
    obowiazkowe: facts.length ? facts.join('; ') : 'brak',
    // Narrator może skrócić, ale nie rozwlekać: najwyżej o jedno zdanie więcej niż autor.
    dlugosc: sentencesWord(Math.max(2, splitSentences(source).length + 1)),
    uwaga: n.warning ? `\nUwaga: ${n.warning}` : '',
  };
  const fill = (text: string) => text.replace(/\{\{([a-z]+)\}\}/g, (m, name: string) => values[name] ?? m).trimEnd();
  const { system, turn } = splitNarratorTemplate(n.template);
  return [
    { role: 'system', content: fill(system) },
    { role: 'user', content: fill(turn) },
  ];
}
