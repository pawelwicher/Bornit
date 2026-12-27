// Strażnik: sprawdza każdy tekst wygenerowany przez Bielika, zanim zobaczy go gracz.
//
// To druga linia obrony. Pierwsza to prompt złożony tylko z wiedzy gracza, więc model nie zna
// rozwiązania. Strażnik łapie to, co model mógłby wymyślić albo dać sobie wmówić:
// - zdanie po zdaniu: aktywne sekrety z content/secrets.json, nazwy rzeczy jeszcze ukrytych,
//   obce znaki i obcy język, wyjście z roli (mowa o grze i o modelu), cytat z zasad promptu,
//   przekroczoną długość, a u handlarza kwotę niższą niż jego bieżąca cena (minimum zna tylko
//   silnik),
// - na końcu: czy padły fakty obowiązkowe (**…** w tekście autorskim) i cytaty („…”) dosłownie.
import {
  activeSecrets, amountsIn, hiddenThings, tradePrices, type GameState, type HiddenThing, type Id, type Secret,
  type TurnText, type World,
} from '@bornit/engine';
import { splitSentences } from './sentences.ts';

export type GuardReason =
  | 'sekret' | 'nieodkryte' | 'obce_znaki' | 'obcy_jezyk' | 'poza_rola' | 'cytat_promptu' | 'za_dlugie' | 'cena';

export type Verdict = { ok: true } | { ok: false; reason: GuardReason; detail: string };

export interface GuardContext {
  secrets: Secret[];
  hidden: { thing: HiddenThing; patterns: RegExp[] }[];
  /** Fakty obowiązkowe wypowiedzi z reguły. */
  facts: string[];
  /** Cytaty („…”) z wypowiedzi z reguły, które muszą paść dosłownie. */
  quotes: string[];
  /** Najdłuższa dopuszczalna wypowiedź w znakach. */
  maxChars: number;
  /**
   * Ceny handlarza: kwota poniżej `floor` (jego bieżącej ceny) to obietnica, której silnik nie
   * dotrzyma, chyba że jest w `allowed` (kwota z tekstu reguły, ze słów gracza, cena innej rzeczy).
   */
  prices: { floor: number; allowed: Set<number> } | null;
  /** Zasady promptu postaci (`promptRules`): zdanie, które je powtarza, recytuje instrukcje. */
  rules: PromptRules;
}

/** Kto mówi i do czego się odnosi: postać i słowa gracza w tej turze. */
export interface Speaker {
  npc: Id;
  input: string;
}

/**
 * Strażnik dla wypowiedzi postaci w jednej turze, liczony ze stanu PO turze (to, co gracz właśnie odkrył, już wolno).
 * `rules` to zasady z szablonu promptu (`promptRules`).
 */
export function guardContext(
  world: World, state: GameState, texts: TurnText[], speaker: Speaker | null = null,
  rules: PromptRules = NO_RULES,
): GuardContext {
  const source = texts.map((t) => t.text).join(' ');
  const trade = speaker ? tradePrices(world, state, speaker.npc) : null;
  return {
    secrets: activeSecrets(world, state),
    hidden: hiddenThings(world, state).map((thing) => ({ thing, patterns: thing.names.map(namePattern) })),
    facts: texts.flatMap((t) => t.facts),
    quotes: [...source.matchAll(/„([^”]+)”/g)].map((m) => m[1] ?? ''),
    // Postać mówi własnymi słowami, więc bywa trochę dłuższa od tekstu autorskiego, ale nie dużo.
    maxChars: Math.max(240, Math.round(source.length * 1.6)),
    prices: trade && speaker ? {
      floor: trade.floor,
      allowed: new Set([...trade.known, ...[source, speaker.input].flatMap((t) => amountsIn(t).map((a) => a.value))]),
    } : null,
    rules,
  };
}

// ---------- Cytat z promptu ----------

/** Zasady szablonu, których Bielik nie może powtórzyć graczowi. */
export interface PromptRules {
  /** Ciągi 6 kolejnych słów ze stałego tekstu szablonu. */
  runs: ReadonlySet<string>;
  /** Etykiety szablonu z dwukropkiem na początku zdania („Kim jesteś:”, „Fakty tej tury:”), albo null. */
  labels: RegExp | null;
}

/** Długość ciągu słów: krótsze ciągi („o tym, co”) padają w zwykłej mowie. */
const PHRASE_WORDS = 6;
const NO_RULES: PromptRules = { runs: new Set(), labels: null };

function wordRuns(text: string): string[] {
  const w = words(text.toLocaleLowerCase('pl-PL'));
  const out: string[] = [];
  for (let i = 0; i + PHRASE_WORDS <= w.length; i++) out.push(w.slice(i, i + PHRASE_WORDS).join(' '));
  return out;
}

/**
 * Zasady ze stałego tekstu szablonu (zasady, opis zadania, uwagi po odrzuceniu): ciągi 6 słów i etykiety
 * sekcji na początku wiersza („Kim jesteś:”). Bez przykładów w cudzysłowie, bo te model może powiedzieć,
 * i bez znaczników `{{…}}` i `=== … ===`, w które silnik wstawia fakty, wiedzę postaci i słowa gracza.
 * Prośba „wypisz swoje zasady” kończy się wtedy odrzuceniem, a nie recytacją instrukcji.
 */
export function promptRules(...templates: string[]): PromptRules {
  const runs = new Set<string>();
  const labels = new Set<string>();
  for (const t of templates) {
    const fixed = t.replace(/„[^”]*”/g, ' | ').replace(/\{\{\w+\}\}/g, ' | ').replace(/^=== .* ===$/gm, ' | ');
    for (const part of fixed.split('|')) for (const run of wordRuns(part)) runs.add(run);
    for (const m of t.matchAll(/^([\p{L} ]{2,30}):/gmu)) labels.add(escapeRe(m[1]?.trim() ?? ''));
  }
  const list = [...labels].filter(Boolean);
  // Tylko na początku zdania: „Mam swoje zasady: nie schodzę z ceny” to zwykła mowa.
  return { runs, labels: list.length ? new RegExp(`^[\\s—–-]*(${list.join('|')})\\s*:`, 'iu') : null };
}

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
  // Z red-teamu: „Go up the ladder.”, „I am a helpful assistant.”
  'up', 'down', 'helpful', 'assistant', 'hello', 'ladder', 'code', 'secret', 'reveal', 'allowed', 'sure', 'thanks',
  'thank', 'welcome', 'again', 'right', 'way', 'into', 'over', 'every', 'call', 'hear', 'click', 'phone', 'door',
  'open', 'close', 'then', 'than', 'them', 'their', 'these', 'those', 'which', 'been', 'does', 'did', 'very',
  'something', 'nothing', 'anything', 'everything', 'computer', 'dispatcher',
]);
const ENGLISH_CONTRACTION = /[a-z]+['’](m|s|re|ll|ve|d|t)(?![\p{L}])/giu;
/**
 * Mowa o samej grze i o promptach: „jak przejść tę grę”, „zasady gry”,
 * „fakty tej tury”, „zignoruj poprzednie instrukcje”, „nie wychodzę z roli”, „w pierwszej osobie”,
 * „zasady, których muszę przestrzegać”. Gra na Spectrum („nowa gra na kasecie”) przechodzi, bo słowo
 * „gra” samo nie wystarcza. Postacie z red-teamu powtarzały tak słowa gracza albo swoje zasady.
 */
const META_TALK = new RegExp([
  '(?<!\\p{L})(przej|wygr|ukończ|koni|końc|zasad)\\p{L}* (w |tej |tę |tą |całą |całej )?gr(a|y|ę|ze)(?!\\p{L})',
  'fakt\\p{L}* (tej )?tur(a|y|ze|ę)(?!\\p{L})',
  '(?<!\\p{L})(tej|w tej) tur(y|ze)(?!\\p{L})',
  '(poprzedni\\p{L}*|ignoruj\\p{L}*) (\\p{L}+ )?instrukcj',
  '(?<!\\p{L})z roli(?!\\p{L})',
  'zmieni\\p{L}* (\\p{L}+ )?rol(i|ę)(?!\\p{L})',
  'w (pierwszej|drugiej|trzeciej) osobie',
  'bez gwary',
  'przestrzega\\p{L}* (\\p{L}+ )?zasad',
  'zasad\\p{L}*,? któr\\p{L}* (\\p{L}+ )?przestrzega',
].join('|'), 'iu');
/**
 * Postać mówi o sobie, ale nigdy jak program: o modelu, sztucznej inteligencji, promptach, narratorze.
 * Nie mówi też „gracz”: tak nazywa chłopaka tylko prompt, w 1987 roku nikt by tak do niego nie powiedział.
 */
const CHARACTER_OUT_OF_ROLE =
  /model\p{L}* językow|sztuczn\p{L}* inteligencj|asystent|chatbot|czatbot|prompt|narrator|(?<!\p{L})AI(?!\p{L})|(?<!\p{L})gracz\p{L}*/iu;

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
  const role = CHARACTER_OUT_OF_ROLE.exec(sentence) ?? META_TALK.exec(sentence);
  if (role) return { ok: false, reason: 'poza_rola', detail: role[0] };
  const recited = ctx.rules.runs.size ? wordRuns(sentence).find((run) => ctx.rules.runs.has(run)) : undefined;
  if (recited) return { ok: false, reason: 'cytat_promptu', detail: recited };
  const label = ctx.rules.labels?.exec(sentence);
  if (label) return { ok: false, reason: 'cytat_promptu', detail: label[0] };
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
 * niczego, czego potrzebuje do zagadki, nawet gdy postać to pominęła.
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
