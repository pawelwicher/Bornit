// Co gracz już wie, a czego jeszcze nie. Z tego strażnik bierze słownik rzeczy nieodkrytych,
// a w kolejnych kamieniach milowych prompty postaci biorą odkryte fakty.
//
// Wszystko liczy się z danych świata i stanu gry, bez osobnego rejestru w stanie,
// więc zapis gry się nie zmienia.
import { checkAll } from './conditions.ts';
import type { GameState } from './state.ts';
import { INVENTORY, type Id, type Secret, type World } from './world.ts';

export interface HiddenThing {
  id: Id;
  kind: 'item' | 'location';
  /** Nazwa i aliasy: słowa, których narrator nie może jeszcze użyć. */
  names: string[];
}

/**
 * Lokacje, o których gracz wie: odwiedzone, miejsca w mieście ze spełnionym `travel.knownWhen`
 * (gracz mieszka w Lubinie, rynek zna, zanim wyjdzie z garażu), miejsca ze spełnionym
 * `knownWhen` (Pracownia nr 7, gdy głos w słuchawce ją nazwie) i te, do których prowadzi
 * widoczne wyjście z jednych i drugich (gracz zna drogę, choć jeszcze tam nie był: kto wie
 * o garażu 341, wie też, że da się do niego wejść).
 */
export function knownLocations(world: World, state: GameState): Set<Id> {
  const known = new Set<Id>([state.location, ...state.visited]);
  for (const loc of Object.values(world.locations)) {
    if (loc.travel && checkAll(world, state, loc.travel.knownWhen ?? [])) known.add(loc.id);
    if (loc.knownWhen.length > 0 && checkAll(world, state, loc.knownWhen)) known.add(loc.id);
  }
  for (const id of [...known]) {
    for (const exit of Object.values(world.locations[id]?.exits ?? {})) {
      if (checkAll(world, state, exit.visibleWhen ?? [])) known.add(exit.to);
    }
  }
  return known;
}

/**
 * Rzeczy naprawdę ukryte przed graczem: przedmioty z niespełnionym `visibleWhen` (plan w radiu,
 * zanim radio jest otwarte) i lokacje, do których gracz nie zna drogi (garaż 341 przed rozmową
 * z Henrykiem). Zwykłe obiekty z innych lokacji, np. kałuża w alei, nie są tajemnicą,
 * więc ich tu nie ma: słowa w rodzaju „woda” dawałyby fałszywe alarmy.
 */
export function hiddenThings(world: World, state: GameState): HiddenThing[] {
  const hidden: HiddenThing[] = [];
  for (const item of Object.values(world.items)) {
    if (item.visibleWhen.length === 0 || state.items[item.id] === INVENTORY) continue;
    if (!checkAll(world, state, item.visibleWhen)) {
      hidden.push({ id: item.id, kind: 'item', names: [item.name, ...item.aliases] });
    }
  }
  const known = knownLocations(world, state);
  for (const loc of Object.values(world.locations)) {
    if (!known.has(loc.id)) hidden.push({ id: loc.id, kind: 'location', names: [loc.name, ...loc.aliases] });
  }
  return hidden;
}

/** Sekrety, które jeszcze obowiązują: gracz nie doszedł do nich sam. */
export function activeSecrets(world: World, state: GameState): Secret[] {
  return world.secrets.filter((s) => s.activeUntil === null || !checkAll(world, state, [s.activeUntil]));
}
