// Podpowiedzi (docs/projekt.md, „Prompt injection i spoilery”, punkt 5): gracz, który pyta o grę,
// dostaje pomoc napisaną przez autora, a nie odpowiedź Bielika. Silnik wybiera zagadkę, przy której
// gracz właśnie stoi, i odsłania jej kolejny stopień: najpierw kierunek, na końcu rozwiązanie.
import { checkAll } from './conditions.ts';
import type { GameState } from './state.ts';
import type { Hint, TextKey, World } from './world.ts';

/**
 * Bieżąca zagadka: pierwsza z listy, do której gracz doszedł, a której jeszcze nie rozwiązał.
 * Kolejność w hints.json to kolejność gry, więc przy kilku otwartych zagadkach wygrywa wcześniejsza.
 */
export function currentHint(world: World, state: GameState): Hint | null {
  return world.hints.find((h) => checkAll(world, state, h.when) && !checkAll(world, state, h.done)) ?? null;
}

export interface HintStep {
  hint: Hint;
  /** Numer stopnia od 1. */
  level: number;
  text: TextKey;
}

/**
 * Następny stopień podpowiedzi do bieżącej zagadki i zapis w stanie, że gracz go zobaczył.
 * Po ostatnim stopniu gracz dostaje znowu ostatni. Null: nie ma zagadki, do której pasuje podpowiedź.
 */
export function takeHint(world: World, state: GameState): HintStep | null {
  const hint = currentHint(world, state);
  if (hint === null || hint.texts.length === 0) return null;
  const level = Math.min((state.hints[hint.id] ?? 0) + 1, hint.texts.length);
  state.hints[hint.id] = level;
  return { hint, level, text: hint.texts[level - 1] as TextKey };
}
