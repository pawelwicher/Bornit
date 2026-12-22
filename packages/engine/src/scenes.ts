// Grafika lokacji. Lokacja ma jedną grafikę albo listę wariantów (pora dnia, kto stoi, co leży),
// a silnik wybiera bieżący wariant tak jak wariant tekstu: pierwszy ze spełnionymi warunkami.
import { checkAll } from './conditions.ts';
import type { GameState } from './state.ts';
import type { SceneRef, World } from './world.ts';

/** Ścieżka grafiki: `scenes/<nazwa>.png`, nazwa w snake_case. */
export const SCENE_PATH_RE = /^scenes\/([a-z0-9_]+)\.png$/;

/** Wszystkie grafiki, które może wskazać SceneRef (do walidacji i wczytania z dysku). */
export function sceneRefPaths(ref: SceneRef | null): string[] {
  if (ref === null) return [];
  return typeof ref === 'string' ? [ref] : ref.map((v) => v.scene);
}

/** Nazwa grafiki ze ścieżki, np. `scenes/rynek_zmierzch.png` → `rynek_zmierzch`. Null przy złej ścieżce. */
export function sceneName(path: string): string | null {
  return SCENE_PATH_RE.exec(path)?.[1] ?? null;
}

/** Grafika bieżącej lokacji w bieżącym stanie albo null, gdy lokacja jej nie ma (albo żaden wariant nie pasuje). */
export function currentScene(world: World, state: GameState): string | null {
  const ref = world.locations[state.location]?.scene ?? null;
  if (ref === null) return null;
  if (typeof ref === 'string') return ref;
  for (const v of ref) if (checkAll(world, state, v.when ?? [])) return v.scene;
  return null;
}
