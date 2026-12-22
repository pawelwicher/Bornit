// Kwoty po polsku: cyframi („1500”, „1 500 zł”, „2 tys.”) i słownie („tysiąc osiemset”,
// „dwa patyki”, „półtorej stówy”). Silnik czyta tak ofertę gracza z pola `value`, a strażnik
// szuka kwot w wypowiedziach handlarza. Polskie litery są opcjonalne: gracze często ich nie piszą.

/** Polskie litery na łacińskie, żeby „tysiąc” i „tysiac” znaczyły to samo. */
function plain(text: string): string {
  const map: Record<string, string> = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
  return text.toLocaleLowerCase('pl-PL').replace(/[ąćęłńóśźż]/g, (c) => map[c] ?? c);
}

const WORDS = new Map<string, number>();
const add = (value: number, ...forms: string[]) => forms.forEach((f) => WORDS.set(f, value));
add(0, 'zero');
add(1, 'jeden', 'jedna', 'jedno', 'jednego');
add(2, 'dwa', 'dwie', 'dwoch', 'dwu');
add(3, 'trzy', 'trzech');
add(4, 'cztery', 'czterech');
add(5, 'piec', 'pieciu');
add(6, 'szesc', 'szesciu');
add(7, 'siedem', 'siedmiu');
add(8, 'osiem', 'osmiu');
add(9, 'dziewiec', 'dziewieciu');
add(10, 'dziesiec', 'dziesieciu');
add(11, 'jedenascie', 'jedenastu');
add(12, 'dwanascie', 'dwunastu');
add(13, 'trzynascie', 'trzynastu');
add(14, 'czternascie', 'czternastu');
add(15, 'pietnascie', 'pietnastu');
add(16, 'szesnascie', 'szesnastu');
add(17, 'siedemnascie', 'siedemnastu');
add(18, 'osiemnascie', 'osiemnastu');
add(19, 'dziewietnascie', 'dziewietnastu');
add(20, 'dwadziescia', 'dwudziestu');
add(30, 'trzydziesci', 'trzydziestu');
add(40, 'czterdziesci', 'czterdziestu');
add(50, 'piecdziesiat', 'piecdziesieciu');
add(60, 'szescdziesiat', 'szescdziesieciu');
add(70, 'siedemdziesiat', 'siedemdziesieciu');
add(80, 'osiemdziesiat', 'osiemdziesieciu');
add(90, 'dziewiecdziesiat', 'dziewiecdziesieciu');
add(100, 'sto', 'stu');
add(200, 'dwiescie', 'dwustu');
add(300, 'trzysta', 'trzystu');
add(400, 'czterysta', 'czterystu');
add(500, 'piecset', 'pieciuset');
add(600, 'szescset', 'szesciuset');
add(700, 'siedemset', 'siedmiuset');
add(800, 'osiemset', 'osmiuset');
add(900, 'dziewiecset', 'dziewieciuset');

/** Ułamki: „półtora tysiąca”, „półtorej stówy”, „pół tysiąca”, a po liczbie „dwa i pół patyka”. */
const FRACTIONS = new Map<string, number>([['poltora', 1.5], ['poltorej', 1.5], ['pol', 0.5]]);
/** Mnożniki: tysiące i potoczne „stówy” i „patyki”. */
const MULTIPLIERS = new Map<string, number>();
for (const f of ['tysiac', 'tysiace', 'tysiecy', 'tysiaca', 'tys', 'tysiaczek', 'patyk', 'patyki', 'patyka', 'patykow', 'patola']) MULTIPLIERS.set(f, 1000);
for (const f of ['stowa', 'stowe', 'stowy', 'stow', 'stowka', 'stowki', 'stowek']) MULTIPLIERS.set(f, 100);
const CURRENCY = /^(zl|zlote|zlotych|zloty|zlotego|zlotowek|zlotowki|zlotowka|zeta|zetow)$/;

export interface Amount {
  value: number;
  /** Zaraz za kwotą stoi waluta („zł”, „złotych”) albo kwota ma mnożnik („tysiąc”, „stówa”). */
  money: boolean;
}

/** Słowa i liczby z tekstu, z przecinkiem dziesiętnym („1,5”) i grupami tysięcy („1 500”, „1.500”). */
function tokens(text: string): string[] {
  return plain(text).match(/\d{1,3}(?:[ .\u00a0]\d{3})+(?!\d)|\d+(?:,\d+)?|\p{L}+/gu) ?? [];
}

const isNumberToken = (t: string) => /^\d/.test(t) || WORDS.has(t) || FRACTIONS.has(t) || MULTIPLIERS.has(t);

/** Wszystkie kwoty w tekście, w kolejności. */
export function amountsIn(text: string): Amount[] {
  const toks = tokens(text);
  const out: Amount[] = [];
  let i = 0;
  while (i < toks.length) {
    const t = toks[i] ?? '';
    if (!isNumberToken(t)) { i++; continue; }
    let total = 0;
    let current = 0;
    let used = false;
    let multiplied = false;
    let digits = false;
    while (i < toks.length) {
      const w = toks[i] ?? '';
      if (w === 'i' && used && toks[i + 1] === 'pol') {
        current += 0.5;
        i += 2;
        continue;
      }
      if (!isNumberToken(w)) break;
      if (/^\d/.test(w)) {
        // Dwie liczby cyframi obok siebie („16 00”) to dwie kwoty, nie jedna.
        if (digits && !multiplied) break;
        current += Number(w.replace(/[ .\u00a0]/g, '').replace(',', '.'));
        digits = true;
      } else if (WORDS.has(w)) {
        current += WORDS.get(w) ?? 0;
      } else if (FRACTIONS.has(w)) {
        current += FRACTIONS.get(w) ?? 0;
      } else {
        const m = MULTIPLIERS.get(w) ?? 1;
        total += (used || current > 0 ? current : 1) * m;
        current = 0;
        multiplied = true;
        digits = false;
      }
      used = true;
      i++;
    }
    const value = Math.round(total + current);
    const money = multiplied || CURRENCY.test(toks[i] ?? '');
    if (used && Number.isSafeInteger(value)) out.push({ value, money });
  }
  return out;
}

/** Pierwsza kwota z wartości polecenia: „1500”, „1 500 zł”, „tysiąc osiemset”. Bez kwoty: null. */
export function parseAmount(value: string | null | undefined): number | null {
  return amountsIn(value ?? '')[0]?.value ?? null;
}
