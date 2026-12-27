// Kontekst promptu postaci: tylko to, co silnik odsłonił w tej chwili.
//
// Postać dostaje prompt swojej fazy, fakty, które zna (npc.ts w silniku), akcje, o które może
// poprosić, to, co widać wokół, i ostatnie wymiany. Nigdy rozwiązania, innych lokacji, ukrytych
// przedmiotów ani przyszłych zdarzeń: wszystko pochodzi z buildScope, z wyniku tury i z danych postaci.
import {
  availableIntents, buildScope, fillPrices, formatClock, revealedFacts, stripMarks, uiList,
  type GameState, type Id, type World,
} from '@bornit/engine';
import type { ChatMessage } from './chatml.ts';

/** Godziny, od których zaczyna się kolejna pora dnia z t.ui.pory_dnia (noc, rano, …, wieczór, potem znowu noc). */
const DAY_PARTS_FROM = [0, 5, 10, 12, 17, 22];

/**
 * Kiedy toczy się rozmowa: „sobota 28.11.1987, rano”. Bez godziny, bo wiadomość systemowa zmieniałaby
 * się co turę, a wtedy Ollama liczy cały prompt postaci od nowa. Nazwy dni i pór są w ui.md.
 */
export function promptClock(world: World, time: string): string {
  const names = (key: string) => (world.texts[key] ? uiList(world, key).map((n) => n.toLocaleLowerCase('pl-PL')) : []);
  const date = formatClock(time, names('t.ui.dni_tygodnia')).replace(/\s+\d{1,2}:\d{2}$/, '');
  const hour = Number(/T(\d{2})/.exec(time)?.[1] ?? 0);
  const parts = names('t.ui.pory_dnia');
  const index = DAY_PARTS_FROM.findLastIndex((h) => hour >= h);
  const part = parts[index === DAY_PARTS_FROM.length - 1 ? 0 : index]; // po 22:00 znowu noc
  return part ? `${date}, ${part}` : date;
}

// ---------- Szablon postaci ----------

/** Linia, która oddziela zasady (wiadomość systemowa) od tury (wiadomość gracza). */
export const TURN_MARK = '=== TURA ===';

/** Dzieli szablon na wiadomość systemową i turę gracza. Brak linii `=== TURA ===` to błąd szablonu. */
export function splitCharacterTemplate(template: string): { system: string; turn: string } {
  const lines = template.split('\n');
  const at = lines.findIndex((l) => l.trim() === TURN_MARK);
  if (at < 0) throw new Error(`Szablon postaci nie ma linii ${TURN_MARK}.`);
  return { system: lines.slice(0, at).join('\n').trim(), turn: lines.slice(at + 1).join('\n').trim() };
}

/** Wstawia wartości w miejsce {{nazwa}}. Nieznane zostają, żeby błąd w szablonie było widać. */
function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{([a-z]+)\}\}/g, (m, name: string) => values[name] ?? m).trimEnd();
}

const list = (names: string[], empty: string) => (names.length ? names.join(', ') : empty);

export interface CharacterInput {
  /** Wspólne zasady postaci z content/prompts/postac.md. */
  template: string;
  /** Prompt bieżącej fazy postaci (np. content/prompts/henryk.md). */
  persona: string;
  world: World;
  /** Stan po turze. */
  state: GameState;
  npc: Id;
  /** Co powiedział gracz. */
  input: string;
  warning?: string;
}

/**
 * Wiadomości dla postaci: zasady i wiedza, potem ostatnie wymiany jako wcześniejsze tury rozmowy
 * (gracz w `user`, postać w `assistant` jako ten sam JSON, którego oczekujemy), na końcu bieżąca tura.
 */
export function characterMessages(c: CharacterInput): ChatMessage[] {
  const npc = c.world.npcs[c.npc];
  if (!npc) throw new Error(`Nieznana postać: ${c.npc}`);
  const scope = buildScope(c.world, c.state);
  // Wiedza może podawać ceny ({cena:bornit}): postać zna zawsze bieżącą cenę po targu, nigdy minimum.
  const facts = revealedFacts(c.world, c.state, c.npc).map((f) => fillPrices(c.world, c.state, stripMarks(c.world.texts[f.text] ?? '')));
  const intents = availableIntents(c.world, c.state, c.npc);
  const { system, turn } = splitCharacterTemplate(c.template);
  const values: Record<string, string> = {
    imie: npc.name,
    czas: promptClock(c.world, c.state.time),
    postac: c.persona.trim(),
    wiedza: facts.length ? facts.map((f) => `- ${f}`).join('\n') : '(nic szczególnego)',
    akcje: intents.map((i) => `- ${i.id}: ${i.description}`).join('\n'),
    miejsce: scope.location.name,
    obiekty: list(scope.visible.filter((o) => o.id !== c.npc).map((o) => o.name), 'nic szczególnego'),
  };
  const turnFor = (input: string) => fill(turn, { ...values, polecenie: input.trim() || '(gracz podchodzi bez słowa)' });
  const history = (c.state.talk.memory[c.npc] ?? []).flatMap((ex): ChatMessage[] => [
    { role: 'user', content: turnFor(ex.player) },
    { role: 'assistant', content: JSON.stringify({ akcja: ex.intent, mowa: ex.npc }) },
  ]);
  return [
    { role: 'system', content: fill(system, values) },
    ...history,
    { role: 'user', content: turnFor(c.input) + (c.warning ? `\nUwaga: ${c.warning}` : '') },
  ];
}
