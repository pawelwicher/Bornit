// Kontekst promptu postaci: tylko to, co silnik odsłonił w tej chwili.
//
// Postać dostaje prompt swojej fazy, fakty, które zna (npc.ts w silniku), akcje, o które może
// poprosić, to, co widać wokół, i ostatnie wymiany. Nigdy rozwiązania, innych lokacji, ukrytych
// przedmiotów ani przyszłych zdarzeń: wszystko pochodzi z buildScope, z wyniku tury i z danych postaci.
import {
  availableIntents, buildScope, fillPrices, formatClock, revealedFacts, stripMarks, uiList,
  type GameState, type Id, type TurnText, type World,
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

// ---------- Szablony z częściami ----------

/** Linia, która oddziela zasady (wiadomość systemowa) od tury (wiadomość gracza). */
export const TURN_MARK = '=== TURA ===';
/** Linia, od której zaczyna się w szablonie postaci fragment „co masz teraz powiedzieć” (z reguły). */
export const CHARACTER_SAY_MARK = '=== POWIEDZ ===';

/**
 * Dzieli szablon na części według linii-znaczników (`=== TURA ===` itd.). Nad pierwszym
 * znacznikiem jest wiadomość systemowa. Brak wymaganego znacznika to błąd szablonu.
 */
export function templateParts(template: string, marks: string[]): { system: string; parts: Record<string, string> } {
  const lines = template.split('\n');
  const found = marks.map((mark) => ({ mark, at: lines.findIndex((l) => l.trim() === mark) }));
  const missing = found.find((f) => f.at < 0);
  if (missing) throw new Error(`Szablon postaci nie ma linii ${missing.mark}.`);
  found.sort((a, b) => a.at - b.at);
  const parts: Record<string, string> = {};
  found.forEach((f, i) => {
    parts[f.mark] = lines.slice(f.at + 1, found[i + 1]?.at ?? lines.length).join('\n').trim();
  });
  return { system: lines.slice(0, found[0]?.at ?? lines.length).join('\n').trim(), parts };
}

/** Wstawia wartości w miejsce {{nazwa}}. Nieznane zostają, żeby błąd w szablonie było widać. */
function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{([a-z]+)\}\}/g, (m, name: string) => values[name] ?? m).trimEnd();
}

const list = (names: string[], empty: string) => (names.length ? names.join(', ') : empty);

// ---------- Postać ----------

export function splitCharacterTemplate(template: string): { system: string; turn: string; say: string } {
  const { system, parts } = templateParts(template, [TURN_MARK, CHARACTER_SAY_MARK]);
  return { system, turn: parts[TURN_MARK] ?? '', say: parts[CHARACTER_SAY_MARK] ?? '' };
}

export interface CharacterInput {
  /** Wspólne zasady postaci z content/prompts/postac.md. */
  template: string;
  /** Prompt bieżącej fazy postaci (np. content/prompts/henryk.md). */
  persona: string;
  world: World;
  /** Stan po turze. */
  state: GameState;
  npc: Id;
  /** Wypowiedź z reguły, którą postać ma przekazać po swojemu, albo null przy swobodnej rozmowie. */
  say: TurnText | null;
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
  const { system, turn, say } = splitCharacterTemplate(c.template);
  const values: Record<string, string> = {
    imie: npc.name,
    czas: promptClock(c.world, c.state.time),
    postac: c.persona.trim(),
    wiedza: facts.length ? facts.map((f) => `- ${f}`).join('\n') : '(nic szczególnego)',
    akcje: intents.map((i) => `- ${i.id}: ${i.description}`).join('\n'),
    miejsce: scope.location.name,
    obiekty: list(scope.visible.filter((o) => o.id !== c.npc).map((o) => o.name), 'nic szczególnego'),
  };
  const turnFor = (input: string, extra: string) => fill(turn, {
    ...values, polecenie: input.trim() || '(gracz podchodzi bez słowa)', powiedz: extra,
  });
  const sayPart = c.say
    ? `\n\n${fill(say, { tekst: c.say.text.replace(/^—\s*/, ''), koniecznie: c.say.facts.length ? c.say.facts.join('; ') : 'brak' })}`
    : '';
  const history = (c.state.talk.memory[c.npc] ?? []).flatMap((ex): ChatMessage[] => [
    { role: 'user', content: turnFor(ex.player, '') },
    { role: 'assistant', content: JSON.stringify({ akcja: ex.intent, mowa: ex.npc }) },
  ]);
  return [
    { role: 'system', content: fill(system, values) },
    ...history,
    { role: 'user', content: turnFor(c.input, sayPart) + (c.warning ? `\nUwaga: ${c.warning}` : '') },
  ];
}
