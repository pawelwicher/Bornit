// Gra w terminalu: nagłówek jak na ekranie z makiety (docs/grafika), zawijanie wierszy i kolory.
// Same czyste funkcje, bez wejścia i wyjścia, więc da się je testować bez Ollamy.
import type { HeatLevel, TextKey, TurnText } from '@bornit/engine';

/** Szerokość tekstu: tyle znaków mieści dolna część ekranu 640×360. */
export const WIDTH = 78;

/** Kolory z palety grafiki (tools/graphics/palette.py), te same co na makiecie ekranu. */
const PALETTE = {
  cu2: '#6b3a22', cu5: '#e8a965', g3: '#6e6c78', g4: '#9a98a2', g5: '#c9c7cd',
  white: '#f2efe9', och3: '#f0d264', sky: '#a9c6ea', red3: '#c4453a',
} as const;
export type Color = keyof typeof PALETTE;
export type Paint = (color: Color, text: string) => string;

/** Kolorowanie 24-bitowymi kodami ANSI. Wyłączone daje czysty tekst (potok, NO_COLOR, testy). */
export function painter(enabled: boolean): Paint {
  if (!enabled) return (_color, text) => text;
  return (color, text) => {
    const hex = PALETTE[color];
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `\x1b[38;2;${r};${g};${b}m${text}\x1b[0m`;
  };
}

// Teksty interfejsu i zegar żyją w silniku (wspólne z serwerem gry).
export { formatClock, uiList, uiText } from '@bornit/engine';

/** Klucze tekstów, których używa gra w terminalu. Test treści sprawdza, że wszystkie istnieją. */
export const UI_KEYS: TextKey[] = [
  't.ui.tytul', 't.ui.wskazowka', 't.ui.budzenie', 't.ui.brak_ollamy', 't.ui.brak_modelu', 't.ui.blad_modelu',
  't.ui.parser_za_wolno', 't.ui.parser_bez_ollamy', 't.ui.koniec', 't.ui.slowa_wyjscia', 't.ui.dni_tygodnia',
];

/** Zawija tekst do szerokości. Kolejne wiersze dostają wcięcie (np. przy wypowiedzi postaci). */
export function wrap(text: string, width = WIDTH, indent = ''): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const prefix = lines.length ? indent : '';
    if (line && (prefix + line + ' ' + word).length > width) {
      lines.push(prefix + line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push((lines.length ? indent : '') + line);
  return lines;
}

/** Kolor temperatury w nagłówku, jak w przeglądarce. */
const HEAT_COLORS: Record<HeatLevel, Color> = { normal: 'g5', warm: 'och3', hot: 'red3' };

/**
 * Nagłówek lokacji: nazwa wielkimi literami z lewej, data i godzina z prawej, kreska pod spodem.
 * W akcie II za zegarem stoi temperatura, kolorowana według poziomu.
 */
export function formatHeader(name: string, clock: string, paint: Paint, width = WIDTH,
  heat: { celsius: number; level: HeatLevel } | null = null): string[] {
  const title = name.toLocaleUpperCase('pl-PL');
  const temp = heat !== null ? `  ${heat.celsius}°C` : '';
  const gap = Math.max(2, width - title.length - clock.length - temp.length);
  const right = paint('g4', clock) + (heat !== null ? paint(HEAT_COLORS[heat.level], temp) : '');
  return [paint('cu5', title) + ' '.repeat(gap) + right, paint('cu2', '─'.repeat(width))];
}

/**
 * Plansza („Piątek, 4 grudnia 1987 / Barbórka”) zamiast sceny: wiersze na środku między dwiema
 * kreskami, z pustym wierszem przed i po. Tytuł żółty, reszta szara jak tekst gry.
 */
export function formatCard(text: string, paint: Paint, width = WIDTH): string[] {
  const rule = paint('cu2', '─'.repeat(width));
  const lines = text.split('\n').map((p) => p.trim()).filter(Boolean).flatMap((paragraph, i) =>
    wrap(paragraph, width - 4).map((line) => ' '.repeat(Math.floor((width - line.length) / 2)) + paint(i === 0 ? 'och3' : 'g5', line)));
  return ['', rule, ...lines, rule, ''];
}

/** Kolory rodzajów tekstu. Akapit, który jest w całości cytatem („…”), jest zawsze biały, jak na makiecie. */
const COLORS: Record<TurnText['kind'], Color> = {
  description: 'g5', narration: 'g5', quote: 'g5', speech: 'sky', system: 'g4', card: 'och3',
};
const QUOTE = /^„.*”$/;

/**
 * Teksty tury jako wiersze ekranu. Kolejne kawałki opisu lokacji (opis, postacie, przedmioty)
 * łączą się w jeden akapit, jak na makiecie. Wypowiedzi postaci mają wcięte kolejne wiersze.
 */
export function formatTexts(texts: TurnText[], paint: Paint, width = WIDTH): string[] {
  const blocks: { kind: TurnText['kind']; text: string }[] = [];
  for (const t of texts) {
    const last = blocks[blocks.length - 1];
    if (last && last.kind === 'description' && t.kind === 'description') last.text += ` ${t.text}`;
    else blocks.push({ kind: t.kind, text: t.text });
  }
  const out: string[] = [];
  for (const b of blocks) {
    if (b.kind === 'card') {
      out.push(...formatCard(b.text, paint, width));
      continue;
    }
    const indent = b.kind === 'speech' ? '  ' : '';
    for (const paragraph of b.text.split('\n')) {
      if (!paragraph.trim()) continue;
      const color = QUOTE.test(paragraph.trim()) ? 'white' : COLORS[b.kind];
      for (const line of wrap(paragraph, width, indent)) out.push(paint(color, line));
    }
  }
  return out;
}

/**
 * Tekst płynący zdanie po zdaniu (postacie). Słowa dopisują się do bieżącego akapitu i zawijają
 * na szerokości ekranu. Nowy fragment tury (`block`) zaczyna nowy akapit, jak w formatTexts.
 */
export class TextFlow {
  private readonly write: (s: string) => void;
  private readonly paint: Paint;
  private readonly width: number;
  private block = -1;
  private col = 0;
  private indent = '';
  /** Po planszy: pusty wiersz przed następnym tekstem (na końcu tury odstęp robi sama gra). */
  private gap = false;

  constructor(write: (s: string) => void, paint: Paint, width = WIDTH) {
    this.write = write;
    this.paint = paint;
    this.width = width;
  }

  text(piece: { block: number; kind: TurnText['kind']; text: string }): void {
    if (this.gap) {
      this.write('\n');
      this.gap = false;
    }
    if (piece.kind === 'card') {
      // Plansza to cały tekst autorski naraz, nigdy zdanie po zdaniu.
      this.end();
      this.block = piece.block;
      for (const line of formatCard(piece.text, this.paint, this.width).slice(0, -1)) this.write(`${line}\n`);
      this.gap = true;
      return;
    }
    if (piece.block !== this.block) {
      this.end();
      this.block = piece.block;
      this.indent = piece.kind === 'speech' ? '  ' : '';
    }
    piece.text.split('\n').forEach((paragraph, i) => {
      if (i > 0) this.end();
      const color = QUOTE.test(paragraph.trim()) ? 'white' : COLORS[piece.kind];
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        if (this.col > 0 && this.col + 1 + word.length > this.width) {
          this.write(`\n${this.indent}`);
          this.col = this.indent.length;
        } else if (this.col > 0) {
          this.write(' ');
          this.col++;
        }
        this.write(this.paint(color, word));
        this.col += word.length;
      }
    });
  }

  /** Kończy bieżący wiersz, np. przed wierszem diagnostyki albo po turze. */
  end(): void {
    if (this.col > 0) this.write('\n');
    this.col = 0;
  }
}
