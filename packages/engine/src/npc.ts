// Postacie: fazy osobowości, wiedza dawkowana przez silnik, pamięć rozmowy.
//
// Bielik mówi za postać, ale wie tylko to, co silnik tu odsłoni, a jego słowa niczego w świecie
// nie zmieniają: trafiają najwyżej do pamięci rozmowy. Fakty potrzebne do zagadek (np. numer
// garażu K.) podają reguły, a nie swobodna rozmowa, więc postęp w grze nigdy nie zależy od tego,
// co Bielik zechce powiedzieć.
import { checkAll, checkCondition } from './conditions.ts';
import { activeSecrets } from './knowledge.ts';
import { cloneState, type GameState } from './state.ts';
import type { Id, Npc, NpcFact, NpcPhase, World } from './world.ts';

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

/**
 * Same słowa postaci z tekstu autorskiego, bez narracji w środku: „— Woda. — K. kiwa głową. — Dobrze.”
 * to „Woda. Dobrze.”. Pamięć rozmowy trafia do promptu, a narracja uczyłaby tam Bielika dopisywać
 * postaciom własne czynności.
 */
export function spokenWords(text: string): string {
  return text.replace(/^\s*—\s*/, '').split(/\s+—\s+/).filter((_, i) => i % 2 === 0).join(' ');
}

/** Jedna wypowiedź postaci w odpowiedzi na słowa gracza. */
export interface TalkOutcome {
  npc: Id;
  /** Co powiedział gracz. */
  player: string;
  /** Co postać powiedziała, czyli to, co gracz zobaczył. */
  said: string;
}

/**
 * Dopisuje wymianę do pamięci rozmowy. To jedyne, co zostaje w stanie po słowach postaci.
 * Wypowiedź z aktywnym sekretem (np. prawda K. o zdjęciach z rynku) do pamięci nie trafia,
 * bo pamięć idzie do promptu Bielika.
 */
export function rememberTalk(world: World, state: GameState, { npc: id, player, said }: TalkOutcome): GameState {
  if (activeSecrets(world, state).some((s) => s.patterns.some((p) => p.test(said)))) return state;
  const next = cloneState(state);
  next.talk.memory[id] = [...(next.talk.memory[id] ?? []), { player, npc: said }].slice(-npcOf(world, id).memory);
  return next;
}
