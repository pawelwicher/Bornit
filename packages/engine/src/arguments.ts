// Argumenty przeciw postaci, która kłamie: gracz wytyka jej kłamstwo własnymi słowami.
//
// Czy gracz podał argument, ocenia port (w grze Bielik), ale tylko spośród tych, które silnik mu poda:
// jeszcze nieużytych i takich, do których gracz ma podstawy. Odpowiedź portu silnik sprawdza jeszcze raz,
// a w jednej turze liczy najwyżej jeden argument, więc pomyłka modelu niczego sama nie rozstrzyga.
import { checkAll } from './conditions.ts';
import { applyEffects, type TurnOutput } from './rules.ts';
import type { GameState } from './state.ts';
import type { Id, NpcArgument, World } from './world.ts';

export type ArgumentVerdict =
  /** `id`: argument, który gracz podał, albo null, gdy żadnego. */
  | { ok: true; id: Id | null; ms?: number }
  | { ok: false; reason: 'timeout' | 'unavailable' | 'invalid'; detail?: string; ms?: number };

/** Port oceny argumentów. W grze implementuje go packages/llm, w testach atrapa. */
export interface ArgumentPort {
  /** `prompt`: ścieżka z danych postaci. `candidates`: argumenty, które mogą się teraz liczyć, w kolejności z danych. */
  find(input: string, prompt: string, candidates: NpcArgument[]): Promise<ArgumentVerdict>;
}

/** Flaga użytego argumentu. Ustawia ją silnik, dane świata jej nie potrzebują. */
export const argumentFlag = (npc: Id, argument: Id): string => `argument_${npc}_${argument}`;

/** Argumenty, które mogą się teraz liczyć u tej postaci. */
export function openArguments(world: World, state: GameState, npc: Id): NpcArgument[] {
  const args = world.npcs[npc]?.arguments ?? null;
  if (args === null || !checkAll(world, state, args.when)) return [];
  return args.list.filter((a) => !state.flags[argumentFlag(npc, a.id)] && checkAll(world, state, a.when));
}

/** Zalicza argument: kolejny ma własne efekty, a ostatni potrzebny (`needed`) kończy sprawę efektami całości. */
export function countArgument(world: World, state: GameState, npc: Id, argument: NpcArgument, out: TurnOutput): void {
  const args = world.npcs[npc]?.arguments;
  if (!args) return;
  state.flags[argumentFlag(npc, argument.id)] = true;
  out.event(`argument:${argument.id}`);
  const used = args.list.filter((a) => state.flags[argumentFlag(npc, a.id)]).length;
  applyEffects(world, state, used >= args.needed ? args.effects : argument.effects, out);
}
