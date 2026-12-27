// Co gracz ma w zasięgu w tej turze. Z tego parser LLM buduje enumy schematu,
// więc nie trafia tu nic, czego gracz nie widzi ani nie ma przy sobie.
import { checkAll, isVisibleHere } from './conditions.ts';
import type { GameState } from './state.ts';
import { INVENTORY, type ExitDef, type Id, type VerbDef, type World } from './world.ts';

export interface ScopeObject {
  id: Id;
  name: string;
  /** Biernik nazwy („kartkę od K.”), dla szybkiego parsera. */
  acc: string;
  aliases: string[];
  kind: 'item' | 'npc';
  /** Kto to sprzedaje (rzecz na sprzedaż, której gracz jeszcze nie ma). Bez ceny: parser ma tylko wiedzieć, u kogo. */
  seller?: { id: Id; name: string };
}

export interface ScopeExit {
  /** Klucz wyjścia w lokacji, np. `wyjdz` albo `garaz_341`. */
  id: Id;
  to: Id;
  /** Nazwa i aliasy lokacji docelowej, żeby gracz mógł iść „do garażu 341”. */
  name: string;
  aliases: string[];
}

/** Temat, o którym gracz może mówić z postaciami w pobliżu. */
export interface ScopeTopic {
  id: Id;
  name: string;
  aliases: string[];
}

export interface TurnScope {
  /** `scriptOnly`: scena z samymi tekstami autorskimi, w której postacie nie mówią od siebie. */
  location: { id: Id; name: string; scriptOnly?: true };
  /** Widoczne przedmioty i postacie w lokacji (bez ekwipunku). */
  visible: ScopeObject[];
  inventory: ScopeObject[];
  exits: ScopeExit[];
  verbs: VerbDef[];
  /** Postać, z którą gracz właśnie rozmawia. Wypowiedzi bez imienia parser kieruje do niej. */
  talkingTo: ScopeObject | null;
  /** Tematy rozpoznawane przez postacie w lokacji (bez powtórzeń). */
  topics: ScopeTopic[];
}

/** Widoczne przedmioty w bieżącej lokacji: najpierw w kolejności z lokacji, potem pozostałe (np. upuszczone). */
export function visibleItemsHere(world: World, state: GameState): Id[] {
  const loc = world.locations[state.location];
  const order = [...(loc?.objects ?? []), ...Object.keys(world.items)];
  return [...new Set(order)].filter((id) => isVisibleHere(world, state, id));
}

export function npcsHere(world: World, state: GameState): Id[] {
  return Object.keys(world.npcs).filter((id) => state.npcs[id] === state.location);
}

/** Z kim gracz rozmawia: rozmówca musi stać obok, inaczej rozmowy już nie ma. */
export function talkPartner(world: World, state: GameState): Id | null {
  const id = state.talk.with;
  return id !== null && npcsHere(world, state).includes(id) ? id : null;
}

export function visibleExits(world: World, state: GameState): [Id, ExitDef][] {
  const loc = world.locations[state.location];
  if (!loc) return [];
  return Object.entries(loc.exits).filter(([, e]) => checkAll(world, state, e.visibleWhen ?? []));
}

export function buildScope(world: World, state: GameState): TurnScope {
  const loc = world.locations[state.location];
  if (!loc) throw new Error(`Nieznana lokacja w stanie gry: ${state.location}`);
  const asObject = (id: Id): ScopeObject => {
    const npc = world.npcs[id];
    if (npc) return { id, name: npc.name, acc: npc.acc, aliases: npc.aliases, kind: 'npc' };
    const item = world.items[id];
    if (!item) throw new Error(`Nieznany obiekt: ${id}`);
    const obj: ScopeObject = { id, name: item.name, acc: item.acc, aliases: item.aliases, kind: 'item' };
    const seller = item.seller !== null && item.price !== null && state.items[id] !== INVENTORY ? item.seller : null;
    if (seller !== null) obj.seller = { id: seller, name: world.npcs[seller]?.name ?? world.items[seller]?.name ?? seller };
    return obj;
  };
  const partner = talkPartner(world, state);
  return {
    location: { id: loc.id, name: loc.name, ...(loc.scriptOnly ? { scriptOnly: true as const } : {}) },
    visible: [...npcsHere(world, state), ...visibleItemsHere(world, state)].map(asObject),
    inventory: Object.keys(world.items).filter((id) => state.items[id] === INVENTORY).map(asObject),
    exits: visibleExits(world, state).map(([id, e]) => {
      const to = world.locations[e.to];
      return { id, to: e.to, name: to?.name ?? e.to, aliases: to?.aliases ?? [] };
    }),
    verbs: Object.values(world.verbs),
    talkingTo: partner !== null ? asObject(partner) : null,
    topics: topicsHere(world, state),
  };
}

function topicsHere(world: World, state: GameState): ScopeTopic[] {
  const out = new Map<Id, ScopeTopic>();
  for (const id of npcsHere(world, state)) {
    for (const t of world.npcs[id]?.topics ?? []) {
      if (out.has(t.id) || !checkAll(world, state, t.when)) continue;
      out.set(t.id, { id: t.id, name: t.name, aliases: t.aliases });
    }
  }
  return [...out.values()];
}
