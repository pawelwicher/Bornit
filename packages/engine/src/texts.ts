// Teksty autorskie z content/texts/pl/*.md.
//
// Format: nagłówek `## t.klucz`, pod nim treść aż do następnego nagłówka `## `.
// Tekst przed pierwszym kluczem (np. tytuł `# Garaż 117`) i komentarze <!-- --> są pomijane.
// Pojedyncze końce linii łączą się w spację, pusta linia zaczyna nowy akapit (`\n`).
// `**…**` oznacza fakt obowiązkowy: postać musi go powiedzieć, a gracz widzi tekst bez gwiazdek.
import type { Condition, TextKey, TextRef, World } from './world.ts';

const KEY_RE = /^t\.[a-z0-9_]+(\.[a-z0-9_]+)*$/;

export class TextsError extends Error {
  override name = 'TextsError';
}

export function parseTexts(markdown: string, source = 'tekst'): Record<TextKey, string> {
  const out: Record<TextKey, string> = {};
  const clean = markdown.replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, '');
  let key: TextKey | null = null;
  let body: string[] = [];

  const flush = () => {
    if (key === null) return;
    const text = joinParagraphs(body);
    if (text === '') throw new TextsError(`${source}: pusty tekst ${key}`);
    if ((text.match(/\*\*/g)?.length ?? 0) % 2 !== 0) {
      throw new TextsError(`${source}: niedomknięte ** w tekście ${key}`);
    }
    out[key] = text;
  };

  for (const line of clean.split('\n')) {
    const header = /^##\s+(\S+)\s*$/.exec(line);
    if (header) {
      flush();
      const k = header[1] ?? '';
      if (!KEY_RE.test(k)) throw new TextsError(`${source}: zły klucz tekstu „${k}”`);
      if (k in out) throw new TextsError(`${source}: klucz ${k} występuje dwa razy`);
      key = k;
      body = [];
    } else if (key !== null) {
      body.push(line);
    }
  }
  flush();
  return out;
}

function joinParagraphs(lines: string[]): string {
  const paragraphs: string[] = [];
  let current: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (line === '') {
      if (current.length) paragraphs.push(current.join(' '));
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length) paragraphs.push(current.join(' '));
  return paragraphs.join('\n');
}

/** Wybiera klucz tekstu: pierwszy wariant ze spełnionymi warunkami albo null. */
export function resolveTextRef(ref: TextRef, holds: (conds: Condition[]) => boolean): TextKey | null {
  if (typeof ref === 'string') return ref;
  for (const v of ref) if (holds(v.when ?? [])) return v.text;
  return null;
}

/** Wszystkie klucze, które może wskazać TextRef (do walidacji). */
export function textRefKeys(ref: TextRef | null): TextKey[] {
  if (ref === null) return [];
  return typeof ref === 'string' ? [ref] : ref.map((v) => v.text);
}

/**
 * Podstawia `{nazwa}` wartościami. Nieznane miejsca zostają bez zmian. Gdy wartość kończy się
 * kropką, a szablon stawia kropkę zaraz po niej („Bierzesz {acc}.” i „kartkę od K.”), zostaje jedna.
 */
export function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{([a-z_]+)\}(\.?)/g, (m, name: string, dot: string) => {
    const v = vars[name];
    if (v === undefined) return m;
    return v.endsWith('.') ? v : v + dot;
  });
}

const MARK = /\*\*(.+?)\*\*/g;

/** Fakty obowiązkowe, czyli fragmenty oznaczone `**…**`, np. „leży **złożona kartka**”. */
export function keyFacts(text: string): string[] {
  return [...text.matchAll(MARK)].map((m) => (m[1] ?? '').trim()).filter(Boolean);
}

/** Tekst do pokazania graczowi: bez gwiazdek oznaczających fakty. */
export function stripMarks(text: string): string {
  return text.replace(MARK, '$1');
}

/** Tekst interfejsu z content/texts/pl/ui.md z podstawionymi zmiennymi. Brak tekstu to błąd danych. */
export function uiText(world: World, key: TextKey, vars: Record<string, string> = {}): string {
  const text = world.texts[key];
  if (text === undefined) throw new Error(`Brak tekstu ${key} w content/texts/pl/ui.md`);
  return fillTemplate(text, vars);
}

/** Lista po przecinku z tekstu interfejsu, np. nazwy dni tygodnia. */
export function uiList(world: World, key: TextKey): string[] {
  return uiText(world, key).split(',').map((s) => s.trim()).filter(Boolean);
}

/** Czas gry „1987-11-28T08:15” jako „SOBOTA 28.11.1987  8:15”, jak na makiecie ekranu. */
export function formatClock(time: string, dayNames: string[]): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(time);
  if (!m) return time;
  const [, y, mo, d, h, min] = m as unknown as [string, string, string, string, string, string];
  const day = dayNames[new Date(Date.UTC(+y, +mo - 1, +d)).getUTCDay()] ?? '';
  return `${day} ${d}.${mo}.${y}  ${Number(h)}:${min}`.trim();
}
