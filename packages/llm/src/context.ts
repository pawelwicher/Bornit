// Kontekst promptów: tylko to, co gracz wie w tej chwili, i to, co silnik odsłonił postaci.
//
// Narrator dostaje bieżącą lokację, obiekty w zasięgu, ekwipunek i teksty autorskie tej tury,
// które wskazał silnik. Postać dostaje prompt swojej fazy, fakty, które zna (npc.ts w silniku),
// akcje, o które może poprosić, i ostatnie wymiany. Nigdy rozwiązania, innych lokacji, ukrytych
// przedmiotów ani przyszłych zdarzeń: wszystko pochodzi z buildScope, z wyniku tury i z danych postaci.
import {
  availableIntents, buildScope, fillPrices, formatClock, revealedFacts, stripMarks, uiList,
  type GameState, type Id, type TurnText, type World,
} from '@bornit/engine';
import type { ChatMessage } from './chatml.ts';
import { splitSentences } from './sentences.ts';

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

/** Polska odmiana liczebnika: 1 zdanie, 2 zdania, 5 zdań. */
function sentencesWord(n: number): string {
  if (n === 1) return '1 zdanie';
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return `${n} ${few ? 'zdania' : 'zdań'}`;
}

// ---------- Szablony z częściami ----------

/** Linia, która oddziela zasady (wiadomość systemowa) od tury (wiadomość gracza). */
export const NARRATOR_TURN_MARK = '=== TURA ===';
/** Linia, od której zaczyna się w szablonie postaci fragment „co masz teraz powiedzieć” (z reguły). */
export const CHARACTER_SAY_MARK = '=== POWIEDZ ===';

/**
 * Dzieli szablon na części według linii-znaczników (`=== TURA ===` itd.). Nad pierwszym
 * znacznikiem jest wiadomość systemowa. Brak wymaganego znacznika to błąd szablonu.
 */
export function templateParts(template: string, owner: string, marks: string[]): { system: string; parts: Record<string, string> } {
  const lines = template.split('\n');
  const found = marks.map((mark) => ({ mark, at: lines.findIndex((l) => l.trim() === mark) }));
  const missing = found.find((f) => f.at < 0);
  if (missing) throw new Error(`Szablon ${owner} nie ma linii ${missing.mark}.`);
  found.sort((a, b) => a.at - b.at);
  const parts: Record<string, string> = {};
  found.forEach((f, i) => {
    parts[f.mark] = lines.slice(f.at + 1, found[i + 1]?.at ?? lines.length).join('\n').trim();
  });
  return { system: lines.slice(0, found[0]?.at ?? lines.length).join('\n').trim(), parts };
}

/**
 * Dzieli szablon z content/prompts/narrator.md. Nad znacznikiem są zasady i to, co gracz widzi,
 * pod nim tura: polecenie gracza, a zaraz za nim fakty. Model czyta fakty jako ostatnie,
 * więc opowiada wynik, a nie samo polecenie.
 */
export function splitNarratorTemplate(template: string): { system: string; turn: string } {
  const { system, parts } = templateParts(template, 'narratora', [NARRATOR_TURN_MARK]);
  return { system, turn: parts[NARRATOR_TURN_MARK] ?? '' };
}

/** Wstawia wartości w miejsce {{nazwa}}. Nieznane zostają, żeby błąd w szablonie było widać. */
function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{([a-z]+)\}\}/g, (m, name: string) => values[name] ?? m).trimEnd();
}

const list = (names: string[], empty: string) => (names.length ? names.join(', ') : empty);

// ---------- Narrator ----------

export interface NarratorInput {
  /** Szablon z content/prompts/narrator.md. */
  template: string;
  world: World;
  /** Stan po turze. */
  state: GameState;
  /** Teksty autorskie do opowiedzenia (ciągły fragment tury z narrate = true). */
  texts: TurnText[];
  /** Polecenie gracza. Puste na początku gry. Trafia do wiadomości z turą jako próba, przed faktami. */
  input: string;
  /** Uwaga przy drugiej próbie, gdy strażnik odrzucił pierwszą. */
  warning?: string;
  /**
   * Gracz w tej turze przeszedł w inne miejsce. Bez tej informacji „wyjdź” z opisem laboratorium
   * w faktach Bielik opowiadał jako nieudaną próbę wyjścia z laboratorium.
   */
  moved?: boolean;
}

export function narratorMessages(n: NarratorInput): ChatMessage[] {
  const scope = buildScope(n.world, n.state);
  const source = n.texts.map((t) => t.text).join('\n');
  const facts = n.texts.flatMap((t) => t.facts);
  const values: Record<string, string> = {
    polecenie: n.input.trim() || 'rozejrzeć się',
    przejscie: n.moved && n.input.trim() ? `\nGracz przechodzi do miejsca: ${scope.location.name}.` : '',
    miejsce: scope.location.name,
    obiekty: list(scope.visible.map((o) => o.name), 'nic szczególnego'),
    ekwipunek: list(scope.inventory.map((o) => o.name), 'nic'),
    fakty: source,
    obowiazkowe: facts.length ? facts.join('; ') : 'brak',
    // Narrator może skrócić, ale nie rozwlekać: najwyżej o jedno zdanie więcej niż autor.
    dlugosc: sentencesWord(Math.max(2, splitSentences(source).length + 1)),
    uwaga: n.warning ? `\nUwaga: ${n.warning}` : '',
  };
  const { system, turn } = splitNarratorTemplate(n.template);
  return [
    { role: 'system', content: fill(system, values) },
    { role: 'user', content: fill(turn, values) },
  ];
}

// ---------- Postać ----------

export function splitCharacterTemplate(template: string): { system: string; turn: string; say: string } {
  const { system, parts } = templateParts(template, 'postaci', [NARRATOR_TURN_MARK, CHARACTER_SAY_MARK]);
  return { system, turn: parts[NARRATOR_TURN_MARK] ?? '', say: parts[CHARACTER_SAY_MARK] ?? '' };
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
