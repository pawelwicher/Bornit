// Dziennik na dole ekranu: akapity tekstu gry, polecenia gracza i komunikaty. Czyste funkcje
// na niezmiennych danych, więc stan da się trzymać w sygnale i zapisać w localStorage.
// Zasady jak w grze w terminalu (tools/lib/terminal.ts): kolejne zdania jednego fragmentu tury
// dopisują się do akapitu, `\n` zaczyna nowy akapit, akapit w całości w „…” jest biały.
import type { ServerEvent, TextKind } from '@bornit/protocol';

/** Rodzaj akapitu: teksty gry z serwera i wiersze samego klienta. */
export type Tone = TextKind | 'echo' | 'notice' | 'error';

export interface Paragraph {
  readonly id: number;
  readonly tone: Tone;
  readonly text: string;
  /**
   * Pozycja pierwszego znaku w całym dzienniku. Maszyna do pisania liczy od niej, więc pozycje tylko
   * rosną: przycinanie dziennika ich nie zmienia, a nowa gra liczy dalej (`restartLog`).
   */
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

/**
 * Dziennik nowej gry po końcu poprzedniej: tylko podany wiersz (niepusty). Pozycje i numery akapitów
 * liczą się dalej od starego dziennika, bo maszyna do pisania stoi na jego końcu: przy pozycjach
 * od zera uznałaby cały tekst nowej gry za już napisany.
 */
export function restartLog(log: GameLog, tone: Tone, text: string): GameLog {
  const offset = logEnd(log.paragraphs);
  const fresh = addText({ ...EMPTY_LOG, nextId: log.nextId }, tone, text);
  return { ...fresh, paragraphs: fresh.paragraphs.map((p) => ({ ...p, start: p.start + offset })) };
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
 * Plansze ostatniej tury po kolei (np. zakończenie, a po nim dedykacja). Cała plansza to jeden
 * fragment tury, a jej wiersze to kolejne akapity tego fragmentu. Polecenie gracza (wiersz `echo`)
 * albo następna tura zamyka listę.
 */
function lastTurnCards(log: GameLog): ActiveCard[] {
  let from = log.paragraphs.length;
  for (let i = log.paragraphs.length - 1; i >= 0; i--) {
    const p = log.paragraphs[i];
    if (!p || p.tone === 'echo' || (p.turn !== undefined && p.turn !== log.turn)) break;
    from = i;
  }
  const cards: ActiveCard[] = [];
  let block: number | undefined;
  for (const p of log.paragraphs.slice(from)) {
    if (p.tone !== 'card' || p.turn !== log.turn) continue;
    const last = cards[cards.length - 1];
    if (last && p.block === block) cards[cards.length - 1] = { ...last, lines: [...last.lines, p.text] };
    else cards.push({ lines: [p.text], start: p.start });
    block = p.block;
  }
  return cards;
}

/**
 * Plansza na scenie, gdy maszyna do pisania stoi w `at`: ostatnia z bieżącej tury, której pierwszy
 * znak maszyna już napisała. Maszyna czekająca na początku następnej planszy zostawia więc na scenie
 * poprzednią. Plansza stoi do następnego polecenia. Wynika z samego dziennika, więc po odświeżeniu
 * strony (maszyna na końcu) wraca ostatnia plansza.
 */
export function activeCard(log: GameLog, at = Number.POSITIVE_INFINITY): ActiveCard | null {
  const cards = lastTurnCards(log).filter((c) => c.start < at);
  return cards[cards.length - 1] ?? null;
}

/**
 * Gdzie maszyna do pisania czeka na gracza: na początku każdej planszy, przed którą w tej samej
 * turze była już inna. Gracz czyta zakończenie, a dedykację pokazuje dopiero Enter.
 */
export function cardStops(log: GameLog): number[] {
  return lastTurnCards(log).slice(1).map((c) => c.start);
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

/** Czy zapisany dziennik ma dobry kształt (localStorage mógł zapisać starszy klient). */
export function isGameLog(value: unknown): value is GameLog {
  if (typeof value !== 'object' || value === null) return false;
  const log = value as Partial<GameLog>;
  if (typeof log.turn !== 'number' || typeof log.nextId !== 'number' || !Array.isArray(log.paragraphs)) return false;
  return log.paragraphs.every(
    (p: Partial<Paragraph>) =>
      typeof p.id === 'number' && typeof p.text === 'string' && typeof p.start === 'number' && TONES.has(p.tone ?? ''),
  );
}
