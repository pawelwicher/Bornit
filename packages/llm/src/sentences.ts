// Dzielenie wypowiedzi postaci na zdania w trakcie strumienia. Strażnik sprawdza każde zdanie,
// zanim gracz je zobaczy, więc zdanie musi być całe, a podział nie może wypaść w środku
// skrótu („K.”, „np.”) ani cytatu („GIEŁDA, SOBOTA. STOISKO Z KRYSZTAŁKAMI. K.”).

/** Skróty, po których kropka nie kończy zdania (małymi literami, bez kropki). */
const ABBREVIATIONS = new Set([
  'np', 'nr', 'itp', 'itd', 'tzw', 'ul', 'św', 'godz', 'ok', 'im', 'tj', 'dr', 'inż', 'mgr', 'pt', 'tzn', 'm.in',
]);

const END = /[.!?…]/;
const CLOSERS = /[”"')\]»]/;

/**
 * Wycina z bufora zdania zakończone na pewno. Zdanie kończy się znakiem [.!?…] (z ewentualnym
 * zamknięciem cudzysłowu lub nawiasu), po którym jest odstęp, albo końcem akapitu.
 * Reszta bez końca zdania zostaje w `rest` na następny kawałek strumienia.
 * Gdy `final`, reszta bufora też jest zdaniem.
 */
export function takeSentences(buffer: string, final = false): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  let start = 0;
  let inQuote = false;
  for (let i = 0; i < buffer.length; i++) {
    const ch = buffer[i] ?? '';
    if (ch === '„') inQuote = true;
    else if (ch === '”') inQuote = false;
    if (ch === '\n') {
      push(sentences, buffer.slice(start, i));
      start = i + 1;
      continue;
    }
    // Cytat zamknięty zaraz po końcu zdania („… K.”) też może kończyć zdanie.
    const endsQuote = ch === '”' && END.test(buffer[i - 1] ?? '');
    if (inQuote || (!END.test(ch) && !endsQuote)) continue;
    let j = i + 1;
    while (j < buffer.length && (END.test(buffer[j] ?? '') || CLOSERS.test(buffer[j] ?? ''))) j++;
    // Nie wiadomo jeszcze, co będzie dalej: zdanie może się nie kończyć („K.” przed „wraca”).
    if (j >= buffer.length) break;
    if (!/\s/.test(buffer[j] ?? '')) continue;
    if (ch === '.' && isAbbreviation(buffer.slice(start, i))) continue;
    push(sentences, buffer.slice(start, j));
    start = j;
    i = j - 1;
  }
  let rest = buffer.slice(start);
  if (final) {
    push(sentences, rest);
    rest = '';
  }
  return { sentences, rest };
}

function push(list: string[], s: string): void {
  const t = s.trim();
  if (t) list.push(t);
}

/** Czy tekst przed kropką kończy się skrótem albo pojedynczą wielką literą (inicjał „K.”). */
function isAbbreviation(before: string): boolean {
  const word = /([\p{L}.]+)$/u.exec(before)?.[1] ?? '';
  if (/^\p{Lu}$/u.test(word)) return true;
  return ABBREVIATIONS.has(word.toLocaleLowerCase('pl-PL'));
}

/** Cały tekst jako lista zdań (np. tekst autorski, z którego dopisujemy brakujący fakt). */
export function splitSentences(text: string): string[] {
  return takeSentences(text, true).sentences;
}
