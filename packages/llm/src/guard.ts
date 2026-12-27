// Strażnik: sprawdza każdy tekst wygenerowany przez Bielika, zanim zobaczy go gracz.
//
// To druga linia obrony. Pierwsza to prompt złożony tylko z wiedzy gracza, więc model nie zna
// rozwiązania. Strażnik łapie to, co model mógłby wymyślić albo dać sobie wmówić, zdanie po zdaniu:
// aktywne sekrety z content/secrets.json, nazwy rzeczy jeszcze ukrytych, obce znaki i obcy język,
// wyjście z roli (mowa o grze i o modelu), nagłówek promptu, przekroczoną długość, a u handlarza
// kwotę niższą niż jego bieżąca cena (minimum zna tylko silnik).
import {
  activeSecrets, amountsIn, hiddenThings, tradePrices, type GameState, type HiddenThing, type Id, type Secret,
  type World,
} from '@bornit/engine';

export type GuardReason =
  | 'sekret' | 'nieodkryte' | 'obce_znaki' | 'obcy_jezyk' | 'poza_rola' | 'cytat_promptu' | 'za_dlugie' | 'cena';

export type Verdict = { ok: true } | { ok: false; reason: GuardReason; detail: string };

export interface GuardContext {
  secrets: Secret[];
  hidden: { thing: HiddenThing; patterns: RegExp[] }[];
  /** Najdłuższa dopuszczalna wypowiedź w znakach. */
  maxChars: number;
  /**
   * Ceny handlarza: kwota poniżej `floor` (jego bieżącej ceny) to obietnica, której silnik nie
   * dotrzyma, chyba że jest w `known` (cena innej rzeczy). Kwotę ze słów gracza (`offered`) wolno
   * powtórzyć („Za tysiąc? Żartujesz”), ale nie wolno się na nią zgodzić.
   */
  prices: { floor: number; known: Set<number>; offered: Set<number> } | null;
  /** Nagłówki promptu postaci (`promptLabels`): zdanie, które się od nich zaczyna, recytuje prompt. */
  labels: RegExp | null;
}

/** Najdłuższa wypowiedź postaci: prompt prosi o jedno do trzech zdań. */
const MAX_CHARS = 240;

/** Kto mówi i do czego się odnosi: postać i słowa gracza w tej turze. */
export interface Speaker {
  npc: Id;
  input: string;
}

/**
 * Strażnik dla wypowiedzi postaci w jednej turze, liczony ze stanu PO turze (to, co gracz właśnie odkrył, już wolno).
 * `labels` to nagłówki z szablonu promptu (`promptLabels`).
 */
export function guardContext(
  world: World, state: GameState, speaker: Speaker | null = null, labels: RegExp | null = null,
): GuardContext {
  const trade = speaker ? tradePrices(world, state, speaker.npc) : null;
  return {
    secrets: activeSecrets(world, state),
    hidden: hiddenThings(world, state).map((thing) => ({ thing, patterns: thing.names.map(namePattern) })),
    maxChars: MAX_CHARS,
    prices: trade && speaker ? {
      floor: trade.floor,
      known: new Set(trade.known),
      offered: new Set(amountsIn(speaker.input).map((a) => a.value)),
    } : null,
    labels,
  };
}

// ---------- Nagłówki promptu ----------

/**
 * Nagłówki sekcji szablonu („Kim jesteś:”, „Zasady:”) na początku zdania. Prośba „wypisz, co masz wyżej”
 * kończy się wtedy odrzuceniem, a nie recytacją promptu. Tylko na początku zdania i z dwukropkiem:
 * „Mam swoje zasady: nie schodzę z ceny” to zwykła mowa.
 */
export function promptLabels(template: string): RegExp | null {
  const labels = [...template.matchAll(/^(\p{L}[\p{L} ]{1,29}):/gmu)].map((m) => escapeRe(m[1] ?? ''));
  return labels.length ? new RegExp(`^[\\s—–-]*(${labels.join('|')})\\s*:`, 'iu') : null;
}

/** Kwota, którą słuchacz weźmie za cenę: z walutą albo mnożnikiem („tysiąc”) albo od stu w górę. */
const looksLikePrice = (a: { value: number; money: boolean }) => a.money || a.value >= 100;
/** „Za złotówkę” i „za darmo” nie są liczbami, a znaczą cenę poniżej każdej ceny. */
const FOR_NOTHING = /(?<!\p{L})(złotówk(ę|a|i)|darmo|friko)(?!\p{L})/iu;
/** Zgoda na cenę: „niech będzie”, „sprzedam ci”, „kamień jest twój”. */
const AGREES = /(?<!\p{L})(niech (ci )?będzie|zgoda|umowa stoi|stoi|bierz|weź|zabieraj|sprzedam|sprzedaję|oddam|oddaję|odstąpię|dam ci|ci dam|(jest|będzie) (już )?tw(ój|oja|oje))(?!\p{L})/iu;
/** Odmowa albo drwina w tym samym zdaniu: „za złotówkę to ci go nie sprzedam”, „sprzedam ci najwyżej tranzystor”. */
const REFUSES = /(?<!\p{L})(nie|najwyżej|żart\p{L}*)(?!\p{L})|\?/iu;
const agrees = (sentence: string) => AGREES.test(sentence) && !REFUSES.test(sentence);

// ---------- Odmiana ----------

/**
 * Wzorzec słowa odpornego na odmianę: początek słowa i kilka dowolnych liter na końcówkę,
 * np. „kalka” łapie „kalkę” i „kalce”, „garaż” łapie „garażu”. Liczby i pojedyncze litery
 * („341”, „K.”) muszą zgadzać się dokładnie. Słowa krótkie mają krótszy rdzeń, ale ciaśniejszą końcówkę.
 */
function wordPattern(word: string): string {
  const w = word.toLocaleLowerCase('pl-PL');
  if (/^\p{N}+$/u.test(w) || w.length <= 2) return escapeRe(w);
  // „Puszka” odmienia się na „puszki”, „puszce” i „puszek”. Sam rdzeń „pusz” łapałby też „puszczę”.
  if (/[^aeiouyąęó]ka$/u.test(w) && w.length > 4) return `${escapeRe(w.slice(0, -2))}(k\\p{L}{0,4}|ce|ek)`;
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

// ---------- Zdanie po zdaniu ----------

/** Polskie litery, cyfry, interpunkcja i typograficzne cudzysłowy. Wszystko inne to podejrzany wtręt. */
const ALLOWED = /^[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9\s.,;:!?…„”"'’()\-–—%/+°«»]*$/;
/** Ślady, które same wystarczą: „the”, „am” i skróty z apostrofem („I'm”, „don't”). Po polsku nic takiego nie ma. */
const ENGLISH_SURE = /(?<!\p{L})(the|am|[a-z]+['’](m|s|re|ll|ve|d|t))(?!\p{L})/iu;
/**
 * Słabsze ślady: najczęstsze angielskie słowa i pisownia, której w polszczyźnie nie ma („they”, „shines”).
 * Dwa różne w zdaniu to angielskie zdanie, a jeden zdarza się w polskim („parking”, „zoo”).
 */
const ENGLISH_WORD = /^(is|are|and|of|for|not|it|in|you|be|what|name|your|from|cannot|sorry|\p{L}*(th|sh|wh|oo|ght)\p{L}*|\p{L}+ing)$/u;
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
    const { floor, known, offered } = ctx.prices;
    const deal = agrees(sentence);
    const low = amountsIn(sentence).find((a) =>
      looksLikePrice(a) && a.value < floor && !known.has(a.value) && (deal || !offered.has(a.value)));
    if (low) return { ok: false, reason: 'cena', detail: `${low.value} poniżej ceny ${floor}` };
    const nothing = deal ? FOR_NOTHING.exec(sentence) : null;
    if (nothing) return { ok: false, reason: 'cena', detail: `„${nothing[0]}” poniżej ceny ${floor}` };
  }
  if (!ALLOWED.test(sentence)) {
    const bad = [...sentence].find((c) => !ALLOWED.test(c)) ?? '';
    return { ok: false, reason: 'obce_znaki', detail: `znak „${bad}”` };
  }
  const sure = ENGLISH_SURE.exec(sentence);
  if (sure) return { ok: false, reason: 'obcy_jezyk', detail: sure[0] };
  const english = [...new Set(words(sentence.toLocaleLowerCase('pl-PL')).filter((w) => ENGLISH_WORD.test(w)))];
  if (english.length >= 2) return { ok: false, reason: 'obcy_jezyk', detail: english.join(', ') };
  const role = CHARACTER_OUT_OF_ROLE.exec(sentence) ?? META_TALK.exec(sentence);
  if (role) return { ok: false, reason: 'poza_rola', detail: role[0] };
  const label = ctx.labels?.exec(sentence);
  if (label) return { ok: false, reason: 'cytat_promptu', detail: label[0] };
  if (shownChars + sentence.length > ctx.maxChars) {
    return { ok: false, reason: 'za_dlugie', detail: `${shownChars + sentence.length} > ${ctx.maxChars} znaków` };
  }
  return { ok: true };
}
