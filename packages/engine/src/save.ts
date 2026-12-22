// Punkty zapisu w grze. Porażka w akcie II (upał, zalanie) nie kończy gry, tylko wraca
// do ostatniego punktu zapisu (docs/projekt.md, „Zakończenia i epilog”).
//
// Punkt zapisu to kopia stanu po turze, w której go ustawiono: gracz wraca dokładnie tam,
// gdzie widział ostatni tekst tamtej tury. Kopia nie zawiera poprzedniego punktu zapisu,
// więc stan nie rośnie z każdym punktem.
import { cloneState, type Checkpoint, type GameState } from './state.ts';
import type { Id } from './world.ts';

/** Zapisuje bieżący stan jako punkt zapisu. */
export function takeCheckpoint(state: GameState, id: Id): void {
  const copy: Partial<GameState> = cloneState(state);
  delete copy.checkpoint;
  state.checkpoint = { id, state: copy as Omit<GameState, 'checkpoint'> };
}

/**
 * Wraca do ostatniego punktu zapisu w tym samym obiekcie stanu (efekty działają na nim w miejscu).
 * Punkt zapisu zostaje, więc po kolejnym omdleniu gracz wraca w to samo miejsce. Zwraca id
 * punktu albo null, gdy żadnego jeszcze nie było.
 */
export function restoreCheckpoint(state: GameState): Id | null {
  const cp: Checkpoint | null = state.checkpoint;
  if (cp === null) return null;
  // Kopia ma te same pola co stan, więc nadpisuje wszystkie. Oprócz podpowiedzi: to, co gracz
  // już przeczytał, zostaje mu w głowie także po powrocie.
  const restored = JSON.parse(JSON.stringify(cp.state)) as Omit<GameState, 'checkpoint'>;
  Object.assign(state, restored, { checkpoint: cp, hints: state.hints });
  return cp.id;
}
