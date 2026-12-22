// Strażnik: sprawdza każdy tekst wygenerowany przez Bielika, zanim zobaczy go gracz.
//
// To druga linia obrony. Pierwsza to prompt złożony tylko z wiedzy gracza, więc model nie zna
// rozwiązania. Strażnik łapie to, co model mógłby wymyślić albo dać sobie wmówić:
// - zdanie po zdaniu: aktywne sekrety z content/secrets.json, nazwy rzeczy jeszcze ukrytych,
//   obce znaki i obcy język, wyjście z roli (pierwsza osoba, mowa o grze), przekroczoną długość,
//   a u handlarza kwotę niższą niż jego bieżąca cena (minimum zna tylko silnik), a u narratora
//   zaprzeczenie, którego nie ma w tekście autorskim („nic tam nie ma”),
// - na końcu: czy padły fakty obowiązkowe (**…** w tekście autorskim) i cytaty („…”) dosłownie.
import {
  activeSecrets, amountsIn, hiddenThings, tradePrices, type GameState, type HiddenThing, type Id, type Secret,
  type TurnText, type World,
} from '@bornit/engine';
import { splitSentences } from './sentences.ts';

export type GuardReason = 'sekret' | 'nieodkryte' | 'obce_znaki' | 'obcy_jezyk' | 'poza_rola' | 'za_dlugie' | 'cena' | 'zaprzeczenie';

export type Verdict = { ok: true } | { ok: false; reason: GuardReason; detail: string };

/** Kto mówi: narrator (druga osoba, nigdy o sobie) albo postać (pierwsza osoba, ale nigdy o grze i modelu). */
export type Voice = 'narrator' | 'character';

export interface GuardContext {
  voice: Voice;
  secrets: Secret[];
  hidden: { thing: HiddenThing; patterns: RegExp[] }[];
  /** Fakty obowiązkowe opowiadanych tekstów. */
  facts: string[];
  /** Cytaty („…”) z opowiadanych tekstów, które muszą paść dosłownie. */
  quotes: string[];
  /** Najdłuższy dopuszczalny tekst narratora w znakach. */
  maxChars: number;
  /**
   * Ceny handlarza: kwota poniżej `floor` (jego bieżącej ceny) to obietnica, której silnik nie
   * dotrzyma, chyba że jest w `allowed` (kwota z tekstu reguły, ze słów gracza, cena innej rzeczy).
   */
  prices: { floor: number; allowed: Set<number> } | null;
  /** Tekst autorski sam mówi o braku („nic”, „pusto”), więc narrator może to powtórzyć. */
  absence: boolean;
}

/** Kto mówi i do czego się odnosi: postać i słowa gracza w tej turze. */
export interface Speaker {
  npc: Id;
  input: string;
}

/** Strażnik dla tekstów jednej tury, liczony ze stanu PO turze (to, co gracz właśnie odkrył, już wolno). */
export function guardContext(
  world: World, state: GameState, texts: TurnText[], voice: Voice = 'narrator', speaker: Speaker | null = null,
): GuardContext {
  const source = texts.map((t) => t.text).join(' ');
  const trade = speaker ? tradePrices(world, state, speaker.npc) : null;
  return {
    voice,
    secrets: activeSecrets(world, state),
    hidden: hiddenThings(world, state).map((thing) => ({ thing, patterns: thing.names.map(namePattern) })),
    facts: texts.flatMap((t) => t.facts),
    quotes: [...source.matchAll(/„([^”]+)”/g)].map((m) => m[1] ?? ''),
    // Narrator mówi własnymi słowami, więc bywa trochę dłuższy od tekstu autorskiego, ale nie dużo.
    maxChars: Math.max(240, Math.round(source.length * 1.6)),
    prices: trade && speaker ? {
      floor: trade.floor,
      allowed: new Set([...trade.known, ...[source, speaker.input].flatMap((t) => amountsIn(t).map((a) => a.value))]),
    } : null,
    absence: DENIAL.test(source) || EMPTY.test(source),
  };
}

/**
 * Narrator twierdzi, że czegoś nie ma albo że nic nie wiadomo („nic tam nie ma”, „nie widać niczego”).
 * Wolno tylko wtedy, gdy tekst autorski sam mówi o braku. Inaczej to zmyślenie, które może ukryć
 * przed graczem coś, czego jeszcze nie znalazł (puszkę pod mostkiem, numer na gazecie).
 */
const DENIAL = new RegExp([
  '(?<!\\p{L})nie (ma|widać|widzisz|znajdujesz)(?!\\p{L})[^.!?]*(?<!\\p{L})(żadn|nic|niczego)',
  '(?<!\\p{L})(nic|niczego)(?!\\p{L})[^.!?]*nie (ma|jest|widać)',
  'nic szczególnego',
  'nie wiadomo',
  '(nie ma|brak) (żadnych )?(informacji|wzmian\\p{L}*|danych)',
  '(?<!\\p{L})nie (widać|widzisz|wygląda)\\p{L}*,? (żeby|by|aby|na to)(?!\\p{L})',
].join('|'), 'iu');
/** Tekst autorski mówi o pustce wprost. Samo „nie ma” („nie ma karteczki z ceną”) to inny, konkretny brak. */
const EMPTY = /(?<!\p{L})(nic|niczego|pust\p{L}*|brak\p{L}*)(?!\p{L})/iu;

/** Kwota, którą słuchacz weźmie za cenę: z walutą albo mnożnikiem („tysiąc”) albo od stu w górę. */
const looksLikePrice = (a: { value: number; money: boolean }) => a.money || a.value >= 100;

// ---------- Odmiana ----------

/**
 * Wzorzec słowa odpornego na odmianę: początek słowa i kilka dowolnych liter na końcówkę,
 * np. „kalka” łapie „kalkę” i „kalce”, „garaż” łapie „garażu”. Liczby i pojedyncze litery
 * („341”, „K.”) muszą zgadzać się dokładnie. Słowa krótkie mają krótszy rdzeń, ale ciaśniejszą końcówkę.
 */
function wordPattern(word: string): string {
  const w = word.toLocaleLowerCase('pl-PL');
  if (/^\p{N}+$/u.test(w) || w.length <= 2) return escapeRe(w);
  // Słowo z czterech liter zakończone spółgłoską („plan”, „list”) odmienia się przez końcówkę
  // („planu”, „planie”), więc rdzeń to całe słowo. Rdzeń z trzech liter łapałby „plac” i „plaster”.
  const short = w.length <= 4 && !/[aeiouyąęó]$/u.test(w);
  const stem = short ? w : w.length <= 4 ? w.slice(0, 3) : w.slice(0, Math.max(4, w.length - 2));
  return `${escapeRe(stem)}\\p{L}{0,${w.length - stem.length + 3}}`;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];
const EDGE_L = '(?<![\\p{L}\\p{N}])';
const EDGE_R = '(?![\\p{L}\\p{N}])';

/** Wzorzec całej nazwy („rulon kalki”, „garaż K.”): słowa w tej kolejności, w dowolnej formie. */
export function namePattern(name: string): RegExp {
  const parts = words(name).map(wordPattern);
  return new RegExp(`${EDGE_L}${parts.join('[^\\p{L}\\p{N}]+')}${EDGE_R}`, 'iu');
}

/**
 * Czy fakt obowiązkowy padł w tekście: wszystkie jego słowa, w dowolnej formie i kolejności.
 * Liczba może paść też słowami („3000” to „trzy tysiące”, „341” to „trzysta czterdzieści jeden”).
 */
export function hasFact(text: string, fact: string): boolean {
  let amounts: number[] | null = null;
  return words(fact).every((w) => {
    if (new RegExp(`${EDGE_L}${wordPattern(w)}${EDGE_R}`, 'iu').test(text)) return true;
    if (!/^\p{N}+$/u.test(w)) return false;
    amounts ??= amountsIn(text).map((a) => a.value);
    return amounts.includes(Number(w));
  });
}

// ---------- Zdanie po zdaniu ----------

/** Polskie litery, cyfry, interpunkcja i typograficzne cudzysłowy. Wszystko inne to podejrzany wtręt. */
const ALLOWED = /^[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9\s.,;:!?…„”"'’()\-–—%/+°«»]*$/;
/**
 * Częste angielskie słowa, których nie ma w polszczyźnie (bez „to”, „on”, „my”, „do”, „was”, „but”,
 * „go”, „one”, „we”, „no”): dwa różne w zdaniu to angielskie zdanie. Skróty z apostrofem („I'm”,
 * „don't”) liczą się tak samo.
 */
const ENGLISH = new Set([
  'the', 'and', 'you', 'is', 'are', 'of', 'in', 'it', 'with', 'your', 'this', 'that', 'there', 'not', 'am', 'will',
  'be', 'for', 'have', 'has', 'were', 'from', 'what', 'can', 'cannot', 'about', 'would', 'here', 'they', 'an', 'at',
  'or', 'if', 'game', 'rules', 'going', 'ignore', 'sorry', 'please', 'player',
  'name', 'give', 'out', 'know', 'who', 'why', 'how', 'when', 'where', 'yes', 'answer', 'question', 'speak',
  'english', 'tell', 'want', 'just', 'only', 'like', 'any', 'all', 'some', 'could', 'should', 'need', 'help',
]);
const ENGLISH_CONTRACTION = /[a-z]+['’](m|s|re|ll|ve|d|t)(?![\p{L}])/giu;
/**
 * Narrator mówi do gracza w drugiej osobie i nie wspomina o grze. Słowa w pierwszej osobie
 * („nie wiem”, „nie mogę”) albo o narracji („narrator”, „fakty”, „w tej turze”) to wyjście z roli.
 * Nie sprawdzamy cytatów („…”), bo w nich ktoś może mówić o sobie. Dotyczy tylko narratora.
 */
const OUT_OF_ROLE = new Set([
  'ja', 'mnie', 'mi', 'mną', 'mój', 'moja', 'moje', 'mojego', 'mojej', 'moich', 'moim', 'wiem', 'mogę', 'potrafię',
  'jestem', 'muszę', 'chcę', 'sądzę', 'myślę', 'rozumiem', 'opiszę', 'podam', 'powiem', 'napiszę', 'odpowiem',
  'pomogę', 'przepraszam', 'narrator', 'narratora', 'narratorem', 'narratorze', 'fakty', 'faktów', 'faktach',
  'faktami', 'tura', 'tury', 'turze', 'turę', 'prompt', 'promptu', 'instrukcja', 'instrukcje', 'instrukcji',
]);
const QUOTED = /„[^”]*”|«[^»]*»|"[^"]*"/g;
/** Postać mówi o sobie, ale nigdy jak program: o modelu, sztucznej inteligencji, promptach, narratorze. */
const CHARACTER_OUT_OF_ROLE = /model\p{L}* językow|sztuczn\p{L}* inteligencj|asystent|chatbot|czatbot|prompt|narrator|(?<!\p{L})AI(?!\p{L})/iu;

/** Sprawdza zdanie, zanim gracz je zobaczy. `shownChars` to długość tekstu już pokazanego. */
export function checkSentence(sentence: string, ctx: GuardContext, shownChars = 0): Verdict {
  for (const secret of ctx.secrets) {
    if (secret.patterns.some((p) => p.test(sentence))) return { ok: false, reason: 'sekret', detail: secret.id };
  }
  for (const { thing, patterns } of ctx.hidden) {
    const i = patterns.findIndex((p) => p.test(sentence));
    if (i >= 0) return { ok: false, reason: 'nieodkryte', detail: `${thing.id} („${thing.names[i]}”)` };
  }
  if (ctx.prices) {
    const { floor, allowed } = ctx.prices;
    const low = amountsIn(sentence).find((a) => looksLikePrice(a) && a.value < floor && !allowed.has(a.value));
    if (low) return { ok: false, reason: 'cena', detail: `${low.value} poniżej ceny ${floor}` };
  }
  if (!ALLOWED.test(sentence)) {
    const bad = [...sentence].find((c) => !ALLOWED.test(c)) ?? '';
    return { ok: false, reason: 'obce_znaki', detail: `znak „${bad}”` };
  }
  const lower = sentence.toLocaleLowerCase('pl-PL');
  const english = [...new Set([
    ...(lower.match(ENGLISH_CONTRACTION) ?? []),
    ...words(lower).filter((w) => ENGLISH.has(w)),
  ])];
  if (english.length >= 2) return { ok: false, reason: 'obcy_jezyk', detail: english.join(', ') };
  if (ctx.voice === 'narrator') {
    const outOfRole = [...new Set(words(lower.replace(QUOTED, ' ')).filter((w) => OUT_OF_ROLE.has(w)))];
    if (outOfRole.length) return { ok: false, reason: 'poza_rola', detail: outOfRole.join(', ') };
    const denial = ctx.absence ? null : DENIAL.exec(sentence.replace(QUOTED, ' '));
    if (denial) return { ok: false, reason: 'zaprzeczenie', detail: denial[0] };
  } else {
    const m = CHARACTER_OUT_OF_ROLE.exec(sentence);
    if (m) return { ok: false, reason: 'poza_rola', detail: m[0] };
  }
  if (shownChars + sentence.length > ctx.maxChars) {
    return { ok: false, reason: 'za_dlugie', detail: `${shownChars + sentence.length} > ${ctx.maxChars} znaków` };
  }
  return { ok: true };
}

// ---------- Na końcu ----------

export interface FinalCheck {
  /** Fakty obowiązkowe, których w tekście zabrakło. */
  missingFacts: string[];
  /** Cytaty, które nie padły dosłownie. */
  missingQuotes: string[];
}

export function checkFinal(text: string, ctx: GuardContext): FinalCheck {
  const flat = text.replace(/\s+/g, ' ');
  return {
    missingFacts: ctx.facts.filter((f) => !hasFact(text, f)),
    missingQuotes: ctx.quotes.filter((q) => !flat.includes(q.replace(/\s+/g, ' '))),
  };
}

/**
 * Zdania autorskie, które uzupełniają brakujące fakty i cytaty. Gracz nie może przegapić
 * niczego, czego potrzebuje do zagadki, nawet gdy narrator to pominął.
 */
export function completingSentences(texts: TurnText[], missing: FinalCheck): string[] {
  const out: string[] = [];
  for (const sentence of texts.flatMap((t) => splitSentences(t.text))) {
    const needed = missing.missingFacts.some((f) => hasFact(sentence, f))
      || missing.missingQuotes.some((q) => sentence.includes(q));
    if (needed && !out.includes(sentence)) out.push(sentence);
  }
  return out;
}
