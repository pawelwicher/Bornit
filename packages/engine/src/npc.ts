// Postacie: fazy osobowości, wiedza dawkowana przez silnik, akcje z zamkniętej listy, pamięć rozmowy.
//
// Bielik mówi za postać, ale wie tylko to, co silnik tu odsłoni. O skutkach rozmowy decyduje
// silnik: akcja postaci to prośba, którą silnik sprawdza i dopiero wtedy wykonuje jej efekty.
// Fakty potrzebne do zagadek (np. numer garażu K.) podają reguły, a nie swobodna rozmowa,
// więc postęp w grze nigdy nie zależy od tego, co Bielik zechce powiedzieć.
import { checkAll, checkCondition } from './conditions.ts';
import { activeSecrets } from './knowledge.ts';
import { applyEffects, commitCheckpoint, TurnOutput, type TurnText } from './rules.ts';
import { npcsHere } from './scope.ts';
import { cloneState, type GameState } from './state.ts';
import type { Id, Npc, NpcFact, NpcIntent, NpcPhase, World } from './world.ts';

/** Akcja „nic”: postać tylko mówi. Jest zawsze dostępna i nie ma jej w danych. */
export const NPC_IDLE = 'nic';

/** Czy za postać mówi Bielik. Postać bez faz ma tylko teksty autorskie, pokazywane dosłownie. */
export function isVoiced(npc: Npc | undefined): boolean {
  return (npc?.phases.length ?? 0) > 0;
}

function npcOf(world: World, id: Id): Npc {
  const npc = world.npcs[id];
  if (!npc) throw new Error(`Nieznana postać: ${id}`);
  return npc;
}

/** Bieżąca faza: pierwsza, której `until` nie jest spełnione. Gdy wszystkie minęły, ostatnia. */
export function currentPhase(world: World, state: GameState, id: Id): NpcPhase | null {
  const npc = npcOf(world, id);
  return npc.phases.find((p) => p.until === null || !checkCondition(world, state, p.until)) ?? npc.phases.at(-1) ?? null;
}

/** Fakty, które postać zna w tej chwili. Tylko one trafiają do jej promptu. */
export function revealedFacts(world: World, state: GameState, id: Id): NpcFact[] {
  return npcOf(world, id).facts.filter((f) => checkAll(world, state, f.revealWhen));
}

/** Akcje, które postać może teraz wybrać (bez `nic`). Z nich powstaje enum w schemacie odpowiedzi. */
export function availableIntents(world: World, state: GameState, id: Id): NpcIntent[] {
  return npcOf(world, id).intents.filter((i) => checkAll(world, state, i.when));
}

/** Czy silnik zgodzi się na akcję postaci. `nic` zawsze tak. */
export function canDoIntent(world: World, state: GameState, id: Id, intent: Id): boolean {
  return intent === NPC_IDLE || availableIntents(world, state, id).some((i) => i.id === intent);
}

/** Z kim gracz rozmawia: rozmówca musi stać obok, inaczej rozmowy już nie ma. */
export function talkPartner(world: World, state: GameState): Id | null {
  const id = state.talk.with;
  return id !== null && npcsHere(world, state).includes(id) ? id : null;
}

/**
 * Same słowa postaci z tekstu autorskiego, bez narracji w środku: „— Woda. — K. kiwa głową. — Dobrze.”
 * to „Woda. Dobrze.”. Pamięć rozmowy trafia do promptu, a narracja uczyłaby tam Bielika dopisywać
 * postaciom własne czynności.
 */
export function spokenWords(text: string): string {
  return text.replace(/^\s*—\s*/, '').split(/\s+—\s+/).filter((_, i) => i % 2 === 0).join(' ');
}

/** Wynik wypowiedzi postaci, który silnik ma przyjąć. */
export interface TalkOutcome {
  npc: Id;
  /** Akcja, o którą poprosiła postać. */
  intent: Id;
  /** Co powiedział gracz. */
  player: string;
  /** Co postać powiedziała, czyli to, co gracz zobaczył. */
  said: string;
}

export interface TalkResult {
  state: GameState;
  /** Teksty z efektów akcji, np. „Pan Henryk wraca do roweru”. */
  texts: TurnText[];
  events: string[];
  /** Silnik odmówił akcji (nie było jej na liście albo warunki nie były spełnione). */
  refused: boolean;
}

/**
 * Przyjmuje wypowiedź postaci: sprawdza i wykonuje jej akcję, a wymianę dopisuje do pamięci.
 * Czas nie mija, bo tura minęła już w applyCommand. Wypowiedź z aktywnym sekretem (np. prawda K.
 * o zdjęciach z rynku) nie trafia do pamięci, bo pamięć idzie do promptu Bielika.
 */
export function applyTalk(world: World, before: GameState, outcome: TalkOutcome): TalkResult {
  const state = cloneState(before);
  const out = new TurnOutput(world, state);
  const npc = npcOf(world, outcome.npc);
  let intent = outcome.intent;
  let refused = false;
  if (intent !== NPC_IDLE) {
    const allowed = availableIntents(world, state, npc.id).find((i) => i.id === intent);
    if (allowed) {
      out.event(`akcja_postaci:${npc.id}:${intent}`);
      applyEffects(world, state, allowed.effects, out);
    } else {
      out.event(`odmowa:${npc.id}:${intent}`);
      refused = true;
      intent = NPC_IDLE;
    }
  }
  commitCheckpoint(state, out);
  // Po powrocie do punktu zapisu rozmowy z tej tury nie było, więc nie trafia do pamięci.
  const secret = activeSecrets(world, state).some((s) => s.patterns.some((p) => p.test(outcome.said)));
  if (!out.restored && !secret) {
    const memory = [...(state.talk.memory[npc.id] ?? []), { player: outcome.player, npc: outcome.said, intent }];
    state.talk.memory[npc.id] = memory.slice(-npc.memory);
  }
  return { state, texts: out.texts, events: out.events, refused };
}
