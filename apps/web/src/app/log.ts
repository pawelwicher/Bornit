// Dziennik na dole ekranu: akapity tekstu gry, polecenia gracza i komunikaty. Czyste funkcje
// na niezmiennych danych, więc stan da się trzymać w sygnale i zapisać w sessionStorage.
// Zasady jak w grze w terminalu (tools/lib/terminal.ts): kolejne zdania jednego fragmentu tury
// dopisują się do akapitu, `\n` zaczyna nowy akapit, akapit w całości w „…” jest biały.
import type { ServerEvent, TextKind } from '@bornit/protocol';

/** Rodzaj akapitu: teksty gry z serwera i wiersze samego klienta. */
export type Tone = TextKind | 'echo' | 'notice' | 'error';

export interface Paragraph {
  readonly id: number;
  readonly tone: Tone;
  readonly text: string;
  /** Pozycja pierwszego znaku w całym dzienniku. Maszyna do pisania liczy od niej, przycinanie dziennika jej nie zmienia. */
  readonly start: number;
  /** Fragment tury z serwera: kolejne zdania z tym samym blokiem tej samej tury dopisują się do akapitu. */
  readonly block?: number;
  readonly turn?: number;
}

export interface GameLog {
  readonly paragraphs: readonly Paragraph[];
  /** Licznik tur: blok 0 nowej tury zaczyna nowy akapit. */
  readonly turn: number;
  readonly nextId: number;
}

export const EMPTY_LOG: GameLog = { paragraphs: [], turn: 0, nextId: 1 };

/** Koniec dziennika: pozycja za ostatnim znakiem. */
export function logEnd(paragraphs: readonly Paragraph[]): number {
  const last = paragraphs[paragraphs.length - 1];
  return last ? last.start + last.text.length : 0;
}

/** Wiersz samego klienta (polecenie gracza, komunikat): zawsze osobny akapit. */
export function addLine(log: GameLog, tone: Tone, text: string): GameLog {
  return addText(log, tone, text);
}

/** Zdarzenie z serwera w dzienniku. */
export function applyEvent(log: GameLog, ev: ServerEvent): GameLog {
  switch (ev.type) {
    case 'turn':
      return { ...log, turn: log.turn + 1 };
    case 'text':
      return addText(log, ev.kind, ev.text, ev.block);
    case 'notice':
      return addText(log, 'notice', ev.text);
    case 'error':
      return addText(log, 'error', ev.text);
    default:
      return log;
  }
}

function addText(log: GameLog, tone: Tone, text: string, block?: number): GameLog {
  const paragraphs = [...log.paragraphs];
  let nextId = log.nextId;
  text.split('\n').forEach((raw, i) => {
    const part = raw.trim();
    const last = paragraphs[paragraphs.length - 1];
    if (i === 0 && block !== undefined && last && last.block === block && last.turn === log.turn) {
      if (part) paragraphs[paragraphs.length - 1] = { ...last, text: last.text ? `${last.text} ${part}` : part };
      return;
    }
    if (!part) return;
    paragraphs.push({
      id: nextId++, tone, text: part, start: logEnd(paragraphs),
      ...(block !== undefined ? { block, turn: log.turn } : {}),
    });
  });
  return { ...log, paragraphs, nextId };
}

/** Plansza na miejscu sceny, np. „Piątek, 4 grudnia 1987 / Barbórka”. */
export interface ActiveCard {
  /** Wiersze planszy: akapity tekstu `card`. Pierwszy to tytuł. */
  readonly lines: readonly string[];
  /** Pozycja pierwszego znaku planszy w dzienniku: plansza wchodzi na scenę, gdy dojdzie tu maszyna do pisania. */
  readonly start: number;
}

/**
 * Plansza z ostatniej tury. Znika, gdy gracz wyśle następne polecenie (wiersz `echo`) albo gdy
 * zacznie się następna tura. Wynika z samego dziennika, więc po odświeżeniu strony wraca razem z nim.
 */
export function activeCard(log: GameLog): ActiveCard | null {
  let last: Paragraph | null = null;
  for (let i = log.paragraphs.length - 1; i >= 0 && !last; i--) {
    const p = log.paragraphs[i];
    if (!p || p.tone === 'echo' || (p.turn !== undefined && p.turn !== log.turn)) break;
    if (p.tone === 'card') last = p;
  }
  if (!last) return null;
  // Cała plansza to jeden fragment tury, a jej wiersze to kolejne akapity tego fragmentu.
  const card = log.paragraphs.filter((p) => p.tone === 'card' && p.turn === last.turn && p.block === last.block);
  return { lines: card.map((p) => p.text), start: card[0]?.start ?? last.start };
}

/** Najwyżej `max` ostatnich akapitów. */
export function trimLog(log: GameLog, max: number): GameLog {
  return log.paragraphs.length <= max ? log : { ...log, paragraphs: log.paragraphs.slice(-max) };
}

/** Kolory z palety grafiki (tools/graphics/palette.py), te same co na makiecie ekranu i w terminalu. */
export type Color = 'g4' | 'g5' | 'white' | 'och3' | 'sky' | 'red3';

const COLORS: Record<Tone, Color> = {
  description: 'g5', narration: 'g5', quote: 'g5', speech: 'sky', system: 'g4', card: 'och3',
  echo: 'och3', notice: 'g4', error: 'red3',
};
const QUOTE = /^„.*”$/s;
const CLIENT: ReadonlySet<Tone> = new Set<Tone>(['echo', 'notice', 'error']);

export function colorOf(p: Paragraph): Color {
  return !CLIENT.has(p.tone) && QUOTE.test(p.text) ? 'white' : COLORS[p.tone];
}

/** Polecenie gracza i komunikaty pokazują się od razu, tekst gry pisze maszyna do pisania. */
export function isInstant(tone: Tone): boolean {
  return CLIENT.has(tone);
}

const TONES = new Set(Object.keys(COLORS));

/** Czy zapisany dziennik ma dobry kształt (sessionStorage mógł zapisać starszy klient). */
export function isGameLog(value: unknown): value is GameLog {
  if (typeof value !== 'object' || value === null) return false;
  const log = value as Partial<GameLog>;
  if (typeof log.turn !== 'number' || typeof log.nextId !== 'number' || !Array.isArray(log.paragraphs)) return false;
  return log.paragraphs.every(
    (p: Partial<Paragraph>) =>
      typeof p.id === 'number' && typeof p.text === 'string' && typeof p.start === 'number' && TONES.has(p.tone ?? ''),
  );
}
