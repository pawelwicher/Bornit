// Szybki parser: proste polecenia („weź latarkę”, „wyjdź”) rozumie kod, bez modelu.
//
// Przejmuje polecenie tylko wtedy, gdy rozpozna każde słowo i zostaje jedno znaczenie. W każdym
// innym przypadku zwraca null i decyduje Bielik: lepiej oddać polecenie, niż zgadnąć. Dlatego
// nigdy sam nie zwraca `nieznane`, `meta` ani obiektu `inne`. Czasowniki, którym wystarcza jedna
// rzecz, wyjście, rozmówca albo nic, wskazuje pole `simple` w verbs.json.
import type { Command, Id, ParserPort, TurnScope, VerbDef } from '@bornit/engine';

/** Przyimki przed miejscem w bierniku („na giełdę”, „nad rzekę”). Po „do” stoi dopełniacz, więc go tu nie ma. */
const PREPOSITIONS = new Set(['na', 'nad', 'pod', 'w']);
/** Krótsze słowa („od”, „K.”) nie wskazują rzeczy, więc nie robią polecenia niejednoznacznym. */
const MIN_NAMING_CHARS = 3;

/** Małe litery bez polskich znaków i interpunkcji: „Weź kartkę!” i „wez kartke” to te same słowa. */
export function wordsOf(text: string): string[] {
  return text.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Słowo gracza to słowo z nazwy albo jego biernik: „kartka” → „kartkę”, „stara” → „starą”. */
const sameWord = (said: string, name: string): boolean =>
  said === name || (name.endsWith('a') && said === `${name.slice(0, -1)}e`);

const sameWords = (said: string[], name: string[]): boolean =>
  said.length === name.length && said.every((w, i) => sameWord(w, name[i] ?? ''));

const startsWith = (words: string[], prefix: string[]): boolean =>
  prefix.length <= words.length && prefix.every((w, i) => w === words[i]);

interface Named {
  id: Id;
  names: string[][];
}

/**
 * Jedyna rzecz o takiej nazwie. Jeśli któreś słowo nazywa też coś innego („mapa” to plan w kieszeni
 * i mapa na ścianie), polecenie nie jest jednoznaczne, choćby cała nazwa pasowała tylko do jednej.
 */
function only(said: string[], things: Named[]): Id | null {
  const match = things.filter((t) => t.names.some((n) => sameWords(said, n)));
  if (match.length !== 1) return null;
  const naming = said.filter((w) => w.length >= MIN_NAMING_CHARS);
  const touched = things.filter((t) => t.names.some((n) => n.some((x) => naming.some((w) => sameWord(w, x)))));
  return touched.length <= 1 ? match[0]?.id ?? null : null;
}

/** Czasownik na początku polecenia i reszta słów albo null, gdy pasują różne czasowniki. */
function verbOf(said: string[], verbs: VerbDef[]): { verb: VerbDef; form: string[]; rest: string[] } | null {
  const forms = verbs.flatMap((verb) => verb.forms.map((f) => ({ verb, form: wordsOf(f) })));
  const hits = forms.filter(({ form }) => startsWith(said, form));
  const longest = hits.reduce<(typeof hits)[number] | null>((a, b) => (a && a.form.length >= b.form.length ? a : b), null);
  if (!longest || hits.some((h) => h.verb !== longest.verb)) return null;
  // „Schowaj” to też początek „schowaj do”, a ten czasownik potrzebuje drugiej rzeczy.
  if (forms.some((f) => f.verb !== longest.verb && !f.verb.simple && startsWith(f.form, longest.form))) return null;
  return { ...longest, rest: said.slice(longest.form.length) };
}

/** Komenda dla silnika albo null, gdy polecenie ma zrozumieć Bielik. */
export function fastParse(input: string, scope: TurnScope): Command | null {
  if (input.includes('?')) return null;
  const hit = verbOf(wordsOf(input), scope.verbs);
  if (!hit?.verb.simple) return null;
  const { verb, form, rest } = hit;
  const command = (fields: Partial<Command>): Command => ({
    intent: 'akcja', verb: verb.id, object: null, tool: null, target: null, direction: null, value: null, topic: null, ...fields,
  });
  if (rest.length === 0) {
    // „Do widzenia” do rozmówcy kończy rozmowę. Bez rozmowy decyduje Bielik.
    if (verb.simple === 'partner') return scope.talkingTo ? command({}) : null;
    // Samo „czekaj” albo „wyjdź” może być powiedziane do rozmówcy.
    if (scope.talkingTo) return null;
    if (verb.simple === 'none') return command({});
    // „Wyjdź”, „wejdź”, „wróć” to wyjścia o tych samych id. Bez takiego wyjścia nie zgadujemy.
    const exit = verb.simple === 'exit' ? scope.exits.find((e) => e.id === form.join('_')) : undefined;
    return exit ? command({ direction: exit.id }) : null;
  }
  if (verb.simple === 'object') {
    const things = [...scope.visible, ...scope.inventory]
      .map((o) => ({ id: o.id, names: [o.name, o.acc, ...o.aliases].map(wordsOf) }));
    const object = only(rest, things);
    return object !== null ? command({ object }) : null;
  }
  if (verb.simple === 'exit') {
    const exits = scope.exits.map((e) => ({ id: e.id, names: [e.name, ...e.aliases].map(wordsOf) }));
    const place = PREPOSITIONS.has(rest[0] ?? '') ? rest.slice(1) : rest;
    const direction = only(rest, exits) ?? only(place, exits);
    return direction !== null ? command({ direction }) : null;
  }
  return null;
}

/** Najpierw szybki parser, a gdy nie jest pewny, podany (w grze Bielik). */
export function withFastParser(parser: ParserPort): ParserPort {
  return {
    async parse(input, scope) {
      const command = fastParse(input, scope);
      return command ? { ok: true, command, fast: true } : parser.parse(input, scope);
    },
  };
}
