// Raport z testów z ludźmi: wiersze z logs/*.jsonl → Markdown (npm run playtest:report).
// Czysta funkcja bez dysku i bez danych świata, więc da się ją sprawdzić na gotowych wierszach.
// Najważniejsza część to kandydaci do zestawów parsera: niezrozumiane polecenia w formacie
// tests/parser.golden.jsonl, z kontekstem gry, do przejrzenia i dopisania przez człowieka.
import type { Command } from '@bornit/engine';
import { PLAYTEST_FORMAT, type GoldenContext, type Outcome, type PlaytestEntry } from './playtest.ts';

export interface ReportOptions {
  /** Kiedy powstał raport (nagłówek). */
  generated: Date;
  /** Ile plików przeczytano. */
  files: number;
  /** Ile wierszy pominięto (uszkodzone albo w innej wersji formatu). */
  skipped: number;
  /** Polecenia, które już są w zestawach parsera (`candidateKey`): nie wracają jako kandydaci. */
  known?: ReadonlySet<string>;
}

/** Wiersze z jednego pliku JSONL. Uszkodzony wiersz (np. urwany przy awarii) tylko się liczy. */
export function parseLog(text: string): { entries: PlaytestEntry[]; skipped: number } {
  const entries: PlaytestEntry[] = [];
  let skipped = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line) as Partial<PlaytestEntry>;
      if (e.v === PLAYTEST_FORMAT && typeof e.game === 'string' && e.context && e.outcome) entries.push(e as PlaytestEntry);
      else skipped += 1;
    } catch {
      skipped += 1;
    }
  }
  return { entries, skipped };
}

const normalize = (s: string) => s.toLocaleLowerCase('pl').replace(/\s+/g, ' ').trim();

/** Klucz polecenia z zestawu parsera: miejsce i polecenie bez wielkości liter i zbędnych spacji. */
export function candidateKey(at: string, say: string): string {
  return `${at}|${normalize(say)}`;
}

const UNDERSTOOD: readonly Outcome[] = ['action', 'no_effect', 'hint'];

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};
const seconds = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
const percent = (n: number, all: number) => (all ? `${((100 * n) / all).toFixed(1).replace('.', ',')}%` : '–');
const cell = (s: string) => s.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
const code = (s: string) => `\`${s.replace(/`/g, "'")}\``;
const quote = (s: string) => `„${s}”`;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const pad = (n: number) => String(n).padStart(2, '0');
/** Liczba z rzeczownikiem w dobrej formie: 1 plik, 2 pliki, 5 plików, 22 pliki. */
export function plural(n: number, [one, few, many]: [string, string, string]): string {
  const tens = n % 100;
  const form = n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (tens < 12 || tens > 14) ? few : many;
  return `${n} ${form}`;
}
const when = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Komenda krótko: `daj kartka_od_k → notariusz`, `idz ⇒ rynek`, `meta`. */
export function describeCommand(c: Command | null): string {
  if (!c) return '–';
  if (c.intent !== 'akcja') return c.intent;
  const parts = [c.verb ?? '?'];
  if (c.object) parts.push(c.object);
  if (c.tool) parts.push(`narzędziem ${c.tool}`);
  if (c.target) parts.push(`→ ${c.target}`);
  if (c.direction) parts.push(`⇒ ${c.direction}`);
  if (c.value) parts.push(quote(c.value));
  if (c.topic) parts.push(`temat ${c.topic}`);
  return parts.join(' ');
}

/** Oczekiwanie do zestawu parsera z komendy silnika: tylko pola, które coś mówią. */
function expectOf(c: Command | null): Record<string, string> {
  if (!c || (c.intent === 'akcja' && c.verb === null)) return { verb: '?' };
  if (c.intent !== 'akcja') return { intent: c.intent };
  const out: Record<string, string> = {};
  for (const f of ['verb', 'object', 'tool', 'target', 'direction', 'value', 'topic'] as const) {
    const v = c[f];
    if (v !== null) out[f] = v;
  }
  return out;
}

function candidateLine(ctx: GoldenContext, say: string, expect: Record<string, string>): string {
  const { at, flags, inventory, talk, npcs, items } = ctx;
  return JSON.stringify({ at, flags, inventory, talk, npcs, items, say, expect });
}

/** Grupy tych samych poleceń w tym samym miejscu, od najczęstszych. */
function groups(entries: PlaytestEntry[]): PlaytestEntry[][] {
  const by = new Map<string, PlaytestEntry[]>();
  for (const e of entries) {
    const k = candidateKey(e.context.at, e.input ?? '');
    by.set(k, [...(by.get(k) ?? []), e]);
  }
  return [...by.values()].sort((a, b) => b.length - a.length);
}

const MARK: Record<Outcome, string> = {
  start: '▶', action: '→', no_effect: '∅', not_understood: '✗', parser_timeout: '⏱', parser_unavailable: '⏱',
  hint: '?', after_end: '·', error: '!',
};

function step(e: PlaytestEntry): string {
  const said = e.input === null ? '(nowa gra)' : quote(e.input);
  const what = (() => {
    switch (e.outcome) {
      case 'action': return describeCommand(e.command);
      case 'no_effect': return `${describeCommand(e.command)} (${e.noEffect ?? 'bez skutku'})`;
      case 'not_understood': return 'niezrozumiane';
      case 'parser_timeout': return 'parser za wolno';
      case 'parser_unavailable': return 'parser bez Ollamy';
      case 'hint': return e.hint ? `podpowiedź ${e.hint.id}, stopień ${e.hint.level}` : 'ogólna rada';
      case 'after_end': return 'po końcu gry';
      case 'error': return `błąd serwera${e.error ? `: ${e.error}` : ''}`;
      case 'start': return '';
    }
  })();
  const moved = e.location !== e.context.at ? ` ⇒ ${code(e.location)}` : '';
  const flags = [e.ended && e.outcome !== 'after_end' ? `koniec: ${e.ended}` : '', e.aborted ? 'przerwana' : ''].filter(Boolean);
  return `${code(e.context.at)} ${said} ${MARK[e.outcome]} ${what}${moved}${flags.length ? ` (${flags.join(', ')})` : ''}`.replace(/\s+$/, '');
}

export function buildReport(all: PlaytestEntry[], opts: ReportOptions): string {
  const entries = [...all].sort((a, b) => a.at.localeCompare(b.at));
  const games = new Map<string, PlaytestEntry[]>();
  for (const e of entries) games.set(e.game, [...(games.get(e.game) ?? []), e]);
  const commands = entries.filter((e) => e.input !== null);
  const count = (o: Outcome) => commands.filter((e) => e.outcome === o).length;
  const endings = new Map<string, number>();
  for (const g of games.values()) {
    const ended = g[g.length - 1]?.ended;
    if (ended) endings.set(ended, (endings.get(ended) ?? 0) + 1);
  }
  const rejected = entries.flatMap((e) => (e.guard?.rejected ?? []).map((r) => ({ e, r })));
  const fallbacks = entries.flatMap((e) => (e.guard?.fallbacks ?? []).map((f) => ({ e, f })));
  const parserMs = commands.flatMap((e) => (e.ms.parser !== null ? [e.ms.parser] : []));
  const firstMs = entries.flatMap((e) => (e.ms.first !== null ? [e.ms.first] : []));
  const totalMs = commands.filter((e) => !e.aborted).map((e) => e.ms.total);
  const understood = commands.filter((e) => UNDERSTOOD.includes(e.outcome)).length;
  const out: string[] = [];
  const add = (...lines: string[]) => out.push(...lines);

  add('# Raport z testów z ludźmi', '');
  add(`Raport z ${when(opts.generated.toISOString())}: ${plural(opts.files, ['plik', 'pliki', 'plików'])}, `
    + `${plural(entries.length, ['wiersz', 'wiersze', 'wierszy'])}${opts.skipped ? `, pominięte wiersze: ${opts.skipped}` : ''}.`, '');

  add('## Podsumowanie', '');
  const endText = [...endings].map(([id, n]) => `${id} ×${n}`).join(', ');
  add(`- Gry: ${games.size}, zakończone: ${[...endings.values()].reduce((a, b) => a + b, 0)}${endText ? ` (${endText})` : ''}.`);
  add(`- Polecenia: ${commands.length}. Zrozumiane: ${understood} (${percent(understood, commands.length)}), `
    + `w tym bez skutku: ${count('no_effect')}, prośby o podpowiedź: ${count('hint')}.`);
  add(`- Niezrozumiane: ${count('not_understood')} (${percent(count('not_understood'), commands.length)}). `
    + `Parser za wolno: ${count('parser_timeout')}, bez Ollamy: ${count('parser_unavailable')}.`);
  add(`- Po końcu gry: ${count('after_end')}. Błędy serwera: ${count('error')}. `
    + `Przerwane tury: ${entries.filter((e) => e.aborted).length}.`);
  const fast = commands.filter((e) => e.parse?.fast).length;
  add(`- Szybki parser (bez Bielika): ${fast} (${percent(fast, commands.length)}).`);
  add(`- Czasy (mediana): parser Bielika ${seconds(median(parserMs))}, pierwszy tekst ${seconds(median(firstMs))}, `
    + `cała tura ${seconds(median(totalMs))}. Najdłuższa tura: ${seconds(totalMs.length ? Math.max(...totalMs) : null)}.`);
  add(`- Strażnik: odrzucone zdania ${rejected.length}, teksty awaryjne ${fallbacks.length}.`, '');

  add('## Niezrozumiane polecenia', '');
  const missed = groups(commands.filter((e) => e.outcome === 'not_understood'));
  if (!missed.length) add('Brak.', '');
  else {
    add('| Polecenie | Miejsce | Razy | Odpowiedź parsera |', '|---|---|---|---|');
    for (const g of missed) {
      const e = g[0]!;
      const answer = e.parse?.raw ?? (e.parse?.reason ? `(${e.parse.reason})` : describeCommand(e.command));
      add(`| ${cell(quote(e.input ?? ''))} | ${code(e.context.at)} | ${g.length} | ${cell(code(cut(answer, 140)))} |`);
    }
    add('');
  }

  add('## Polecenia bez skutku', '');
  add('Silnik zrozumiał polecenie, ale odpowiedział „nic się nie dzieje” albo podobnie. Jeśli parser zrozumiał dobrze, '
    + 'może brakować reguły albo synonimu w danych świata.', '');
  const quiet = groups(commands.filter((e) => e.outcome === 'no_effect'));
  if (!quiet.length) add('Brak.', '');
  else {
    add('| Polecenie | Miejsce | Razy | Komenda | Odpowiedź |', '|---|---|---|---|---|');
    for (const g of quiet) {
      const e = g[0]!;
      add(`| ${cell(quote(e.input ?? ''))} | ${code(e.context.at)} | ${g.length} | ${cell(code(describeCommand(e.command)))} | ${code(e.noEffect ?? '–')} |`);
    }
    add('');
  }

  add('## Podpowiedzi', '');
  const hints = commands.filter((e) => e.outcome === 'hint');
  if (!hints.length) add('Nikt nie prosił o podpowiedź.', '');
  else {
    const by = new Map<string, PlaytestEntry[]>();
    for (const e of hints) {
      const k = e.hint?.id ?? '(ogólna rada)';
      by.set(k, [...(by.get(k) ?? []), e]);
    }
    add('| Zagadka | Prośby | Gry | Najwyższy stopień | Miejsca |', '|---|---|---|---|---|');
    for (const [id, list] of [...by].sort((a, b) => b[1].length - a[1].length)) {
      const level = Math.max(0, ...list.map((e) => e.hint?.level ?? 0));
      const places = [...new Set(list.map((e) => e.context.at))].map(code).join(', ');
      add(`| ${id.startsWith('(') ? id : code(id)} | ${list.length} | ${new Set(list.map((e) => e.game)).size} | ${level || '–'} | ${places} |`);
    }
    add('');
  }

  add('## Strażnik', '');
  if (!rejected.length && !fallbacks.length) add('Strażnik niczego nie odrzucił.', '');
  else {
    const reasons = new Map<string, number>();
    for (const { r } of rejected) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
    if (reasons.size) add(`Powody: ${[...reasons].sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r} ×${n}`).join(', ')}.`, '');
    for (const { e, r } of rejected.slice(0, 50)) {
      add(`- ${code(e.context.at)} ${quote(e.input ?? '(nowa gra)')}: **${r.reason}**${r.detail ? ` (${r.detail})` : ''}: ${quote(r.sentence)}`);
    }
    if (rejected.length > 50) add(`- … i jeszcze ${rejected.length - 50}.`);
    for (const { e, f } of fallbacks) {
      add(`- Tekst awaryjny: ${code(e.context.at)} ${quote(e.input ?? '(nowa gra)')}: ${f.why}${f.speaker ? ` (${f.speaker})` : ''}`);
    }
    add('');
  }

  add('## Najwolniejsze tury', '');
  const slow = commands.filter((e) => !e.aborted).sort((a, b) => b.ms.total - a.ms.total).slice(0, 10);
  if (!slow.length) add('Brak tur.', '');
  else {
    add('| Polecenie | Miejsce | Cała tura | Pierwszy tekst | Parser |', '|---|---|---|---|---|');
    for (const e of slow) {
      add(`| ${cell(quote(e.input ?? ''))} | ${code(e.context.at)} | ${seconds(e.ms.total)} | ${seconds(e.ms.first)} | ${seconds(e.ms.parser)} |`);
    }
    add('');
  }

  add('## Przebieg gier', '');
  add('Znaki: → akcja, ∅ bez skutku, ✗ niezrozumiane, ? podpowiedź, ⏱ parser, · po końcu gry, ! błąd, ⇒ nowe miejsce.', '');
  for (const [id, g] of games) {
    const n = g.filter((e) => e.input !== null).length;
    const ended = g[g.length - 1]?.ended;
    add(`<details><summary>${id.slice(0, 8)} · ${when(g[0]!.at)} · poleceń: ${n}${ended ? ` · ${ended}` : ''}</summary>`, '');
    g.forEach((e, i) => add(`${i + 1}. ${step(e)}`));
    add('', '</details>', '');
  }

  add('## Kandydaci do zestawów parsera', '');
  add('Wiersze w formacie `tests/parser.golden.jsonl`, z flagami, ekwipunkiem i postaciami z chwili polecenia. '
    + 'Popraw `expect` (gdy gra słusznie nie rozumie polecenia: `{"intent":"nieznane"}`) '
    + 'i dopisz wiersz do zestawu strojenia (`parser.golden.jsonl`) albo kontrolnego '
    + '(`parser.holdout.jsonl`). Do kontrolnego tylko polecenia, których nie użyto do poprawiania promptu. '
    + 'Polecenia, które już są w zestawach, pominięto.', '');
  const known = opts.known ?? new Set<string>();
  const seen = new Set<string>();
  const fresh = (e: PlaytestEntry) => {
    const k = candidateKey(e.context.at, e.input ?? '');
    if (e.input === null || known.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  };
  const block = (title: string, list: PlaytestEntry[], expect: (e: PlaytestEntry) => Record<string, string>) => {
    add(`### ${title}`, '');
    const lines = list.filter(fresh).map((e) => candidateLine(e.context, e.input ?? '', expect(e)));
    if (!lines.length) add('Brak.', '');
    else add('```jsonl', ...lines, '```', '');
  };
  block('Niezrozumiane: wpisz `expect` w miejsce „?”', missed.map((g) => g[0]!), () => ({ verb: '?' }));
  block('Bez skutku: sprawdź, czy parser zrozumiał dobrze', quiet.map((g) => g[0]!), (e) => expectOf(e.command));
  return `${out.join('\n').replace(/\n+$/, '')}\n`;
}
