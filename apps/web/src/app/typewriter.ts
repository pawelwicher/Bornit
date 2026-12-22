// Maszyna do pisania: tekst gry pojawia się znak po znaku. Liczy pozycję w całym dzienniku
// (Paragraph.start), więc działa tak samo przy zdaniach z Bielika, jak i przy całych tekstach autorskich.
import { isInstant, logEnd, type Paragraph } from './log';

/** Znaki na sekundę. */
export const CHARS_PER_SECOND = 400;
/** Gdy Bielik pisze szybciej niż maszyna, maszyna przyspiesza tak, żeby dogonić tekst w tyle sekund. */
export const CATCH_UP_SECONDS = 0.5;

/** Nowa pozycja maszyny po `dtMs` milisekundach. `stop`: dalej maszyna nie pójdzie (czeka na gracza). */
export function advance(paragraphs: readonly Paragraph[], revealed: number, dtMs: number, stop = Number.POSITIVE_INFINITY): number {
  const end = Math.min(logEnd(paragraphs), stop);
  if (revealed >= end) return Math.max(revealed, end);
  const pos = Math.min(end, skipInstant(paragraphs, revealed));
  const backlog = end - pos;
  if (backlog <= 0) return end;
  const speed = Math.max(CHARS_PER_SECOND, backlog / CATCH_UP_SECONDS);
  return Math.min(end, skipInstant(paragraphs, Math.min(end, pos + (speed * dtMs) / 1000)));
}

/** Akapity pokazywane od razu (polecenie gracza, komunikaty) maszyna przeskakuje. */
function skipInstant(paragraphs: readonly Paragraph[], pos: number): number {
  for (const p of paragraphs) {
    const end = p.start + p.text.length;
    if (end <= pos) continue;
    if (!isInstant(p.tone)) break;
    pos = end;
  }
  return pos;
}

export interface Reveal {
  /** Widoczna część akapitu. */
  shown: string;
  /** Reszta: już na ekranie, ale niewidoczna, żeby zawijanie wierszy nie skakało. */
  rest: string;
  /** Tu stoi maszyna (do przewijania dziennika). */
  caret: boolean;
}

export function reveal(p: Paragraph, revealed: number, isLast: boolean): Reveal {
  const n = Math.max(0, Math.min(p.text.length, Math.floor(revealed) - p.start));
  const writing = n < p.text.length && Math.floor(revealed) >= p.start;
  return { shown: p.text.slice(0, n), rest: p.text.slice(n), caret: writing || (isLast && n === p.text.length) };
}
