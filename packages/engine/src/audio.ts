// Dźwięk tła lokacji. Silnik tylko wybiera id obszaru (np. `miasto_noc`), a gra go przeglądarka.
// Lokacja ma jeden dźwięk albo listę wariantów, wybieraną jak grafika: pierwszy ze spełnionymi warunkami.
import { checkAll } from './conditions.ts';
import type { GameState } from './state.ts';
import type { AmbientRef, Id, World } from './world.ts';

/** Wszystkie id, które może wskazać AmbientRef (do walidacji). */
export function ambientRefIds(ref: AmbientRef | null): Id[] {
  if (ref === null) return [];
  return typeof ref === 'string' ? [ref] : ref.map((v) => v.ambient);
}

/** Dźwięk tła bieżącej lokacji albo null, gdy lokacja go nie ma (albo żaden wariant nie pasuje). */
export function currentAmbient(world: World, state: GameState): Id | null {
  const ref = world.locations[state.location]?.ambient ?? null;
  if (ref === null) return null;
  if (typeof ref === 'string') return ref;
  for (const v of ref) if (checkAll(world, state, v.when ?? [])) return v.ambient;
  return null;
}
