// Raport z testów z ludźmi na gotowych wierszach logu: sekcje, grupy poleceń i kandydaci do zestawów parsera.
import { describe, expect, it } from 'vitest';
import { action, type Command } from '@bornit/engine';
import { buildReport, candidateKey, describeCommand, parseLog, plural } from '../src/playtest-report.ts';
import { PLAYTEST_FORMAT, type PlaytestEntry } from '../src/playtest.ts';

const UNKNOWN: Command = { intent: 'nieznane', verb: null, object: null, tool: null, target: null, direction: null, value: null, topic: null };
let clock = Date.parse('2026-12-23T10:00:00Z');

function entry(game: string, input: string | null, fields: Partial<PlaytestEntry> = {}): PlaytestEntry {
  clock += 60_000;
  return {
    v: PLAYTEST_FORMAT, at: new Date(clock).toISOString(), game, input,
    context: { at: 'garaz_117' }, time: '1987-11-28T08:15', money: 0,
    outcome: input === null ? 'start' : 'action', location: 'garaz_117',
    parse: input === null ? null : { ok: true, ms: 900 }, command: null, keys: [], events: [], screen: [],
    ms: { total: 3000, first: 1200, parser: input === null ? null : 900 }, heat: null, ended: null,
    ...fields,
  };
}

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';
const missed = (game: string, input: string, at = 'garaz_117') => entry(game, input, {
  outcome: 'not_understood', context: { at, flags: ['zna_gielde'], inventory: ['kartka_od_k'] }, command: UNKNOWN,
  parse: { ok: true, ms: 800, raw: '{"intent":"nieznane","verb":null}' }, keys: ['t.sys.nie_rozumiem'],
});

const ENTRIES: PlaytestEntry[] = [
  entry(A, null),
  missed(A, 'xyzzy'),
  entry(A, 'weź kartkę', { command: action('wez', { object: 'kartka_od_k' }), parse: { ok: true, fast: true }, ms: { total: 40, first: 30, parser: null } }),
  missed(A, 'Xyzzy  '),
  entry(A, 'zamknij kartkę', { outcome: 'no_effect', command: action('zamknij', { object: 'kartka_od_k' }), noEffect: 't.sys.domyslnie.zamknij' }),
  entry(A, 'pomocy', { outcome: 'hint', command: { ...UNKNOWN, intent: 'meta' }, hint: { id: 'kartka', level: 2 } }),
  entry(A, 'co teraz', { outcome: 'hint', command: { ...UNKNOWN, intent: 'meta' } }),
  entry(A, 'wyjdź', { command: action('idz', { direction: 'wyjdz' }), location: 'aleja_przed_117', ms: { total: 9000, first: 2500, parser: 1500 } }),
  entry(A, 'zadzwoń', { context: { at: 'rynek_swit' }, location: 'rynek_swit', ended: 'zakonczenie_wolny' }),
  entry(A, 'jeszcze raz', { outcome: 'after_end', context: { at: 'rynek_swit' }, location: 'rynek_swit', ended: 'zakonczenie_wolny', parse: null }),
  entry(B, null),
  missed(B, 'xyzzy'),
  missed(B, 'pogłaszcz kota', 'aleja_przed_117'),
  entry(B, 'porozmawiaj z henrykiem', {
    context: { at: 'aleja_przed_117' }, command: action('zapytaj', { object: 'henryk' }),
    guard: { rejected: [{ reason: 'sekret', sentence: 'W kopalni coś jest.', detail: 'kopalnia' }], fallbacks: [{ why: 'za wolno', speaker: 'henryk' }] },
  }),
  entry(B, 'wolno', { outcome: 'parser_timeout', parse: { ok: false, reason: 'timeout', ms: 4000 } }),
];

const report = (known?: Set<string>) =>
  buildReport(ENTRIES, { generated: new Date('2026-12-23T12:00:00Z'), files: 2, skipped: 1, ...(known ? { known } : {}) });

/** Wiersze z bloków ```jsonl pod nagłówkiem sekcji. */
function candidates(md: string, heading: string): Record<string, unknown>[] {
  const part = md.split(`### ${heading}`)[1]?.split('###')[0] ?? '';
  const block = /```jsonl\n([\s\S]*?)\n```/.exec(part)?.[1] ?? '';
  return block.split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
}

describe('raport z testów z ludźmi', () => {
  it('podsumowanie: gry, zakończenia, polecenia, zrozumiane i niezrozumiane, czasy, strażnik', () => {
    const md = report();
    expect(md).toContain('2 pliki, 15 wierszy, pominięte wiersze: 1');
    expect(md).toContain('- Gry: 2, zakończone: 1 (zakonczenie_wolny ×1).');
    expect(md).toContain('- Polecenia: 13. Zrozumiane: 7 (53,8%), w tym bez skutku: 1, prośby o podpowiedź: 2.');
    expect(md).toContain('- Niezrozumiane: 4 (30,8%). Parser za wolno: 1, bez Ollamy: 0.');
    expect(md).toContain('- Szybki parser (bez Bielika): 1 (7,7%).');
    expect(md).toContain('- Po końcu gry: 1.');
    expect(md).toContain('Najdłuższa tura: 9,0 s.');
    expect(md).toContain('- Strażnik: odrzucone zdania 1, teksty awaryjne 1.');
  });

  it('niezrozumiane polecenia: te same w tym samym miejscu razem, bez wielkości liter i spacji, od najczęstszych', () => {
    const md = report();
    const section = md.split('## Niezrozumiane polecenia')[1]?.split('## ')[0] ?? '';
    const rows = section.split('\n').filter((l) => l.startsWith('| „'));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('| „xyzzy” | `garaz_117` | 3 |');
    expect(rows[0]).toContain('{"intent":"nieznane","verb":null}');
    expect(rows[1]).toContain('| „pogłaszcz kota” | `aleja_przed_117` | 1 |');
  });

  it('bez skutku, podpowiedzi, strażnik i najwolniejsze tury', () => {
    const md = report();
    expect(md).toContain('| „zamknij kartkę” | `garaz_117` | 1 | `zamknij kartka_od_k` | `t.sys.domyslnie.zamknij` |');
    expect(md).toContain('| `kartka` | 1 | 1 | 2 | `garaz_117` |');
    expect(md).toContain('| (ogólna rada) | 1 | 1 | – | `garaz_117` |');
    expect(md).toContain('Powody: sekret ×1.');
    expect(md).toContain('**sekret** (kopalnia): „W kopalni coś jest.”');
    expect(md).toContain('Tekst awaryjny: `aleja_przed_117` „porozmawiaj z henrykiem”: za wolno (henryk)');
    const slow = md.split('## Najwolniejsze tury')[1] ?? '';
    expect(slow.split('\n').find((l) => l.startsWith('| „'))).toContain('„wyjdź”');
  });

  it('przebieg każdej gry krok po kroku', () => {
    const md = report();
    expect(md).toContain('<details><summary>aaaaaaaa · ');
    expect(md).toContain('· poleceń: 9 · zakonczenie_wolny</summary>');
    expect(md).toContain('1. `garaz_117` (nowa gra) ▶');
    expect(md).toContain('3. `garaz_117` „weź kartkę” → wez kartka_od_k');
    expect(md).toContain('5. `garaz_117` „zamknij kartkę” ∅ zamknij kartka_od_k (t.sys.domyslnie.zamknij)');
    expect(md).toContain('6. `garaz_117` „pomocy” ? podpowiedź kartka, stopień 2');
    expect(md).toContain('8. `garaz_117` „wyjdź” → idz ⇒ wyjdz ⇒ `aleja_przed_117`');
    expect(md).toContain('9. `rynek_swit` „zadzwoń” → – (koniec: zakonczenie_wolny)');
    expect(md).toContain('10. `rynek_swit` „jeszcze raz” · po końcu gry\n');
  });

  it('kandydaci do zestawów parsera: format golden z kontekstem, raz na polecenie, bez tych, które już są w zestawach', () => {
    const md = report();
    expect(candidates(md, 'Niezrozumiane: wpisz `expect` w miejsce „?”')).toEqual([
      { at: 'garaz_117', flags: ['zna_gielde'], inventory: ['kartka_od_k'], say: 'xyzzy', expect: { verb: '?' } },
      { at: 'aleja_przed_117', flags: ['zna_gielde'], inventory: ['kartka_od_k'], say: 'pogłaszcz kota', expect: { verb: '?' } },
    ]);
    expect(candidates(md, 'Bez skutku: sprawdź, czy parser zrozumiał dobrze')).toEqual([
      { at: 'garaz_117', say: 'zamknij kartkę', expect: { verb: 'zamknij', object: 'kartka_od_k' } },
    ]);
    const known = report(new Set([candidateKey('garaz_117', 'XYZZY')]));
    expect(candidates(known, 'Niezrozumiane: wpisz `expect` w miejsce „?”').map((c) => c['say'])).toEqual(['pogłaszcz kota']);
  });

  it('bez wierszy raport mówi, że nic nie ma', () => {
    const md = buildReport([], { generated: new Date(), files: 0, skipped: 0 });
    expect(md).toContain('- Gry: 0, zakończone: 0.');
    expect(md).toContain('Nikt nie prosił o podpowiedź.');
    expect(md).toContain('Strażnik niczego nie odrzucił.');
  });
});

describe('czytanie logu', () => {
  it('uszkodzony wiersz i wiersz w innej wersji formatu tylko się liczą', () => {
    const good = JSON.stringify(entry(A, 'weź kartkę'));
    const log = parseLog(`${good}\n{"v":99,"game":"x"}\n{"v":1,"gam\n\n${good}\r\n`);
    expect(log.entries).toHaveLength(2);
    expect(log.skipped).toBe(2);
  });

  it('odmiana liczebników', () => {
    const plik: [string, string, string] = ['plik', 'pliki', 'plików'];
    expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 112, 122].map((n) => plural(n, plik))).toEqual([
      '0 plików', '1 plik', '2 pliki', '4 pliki', '5 plików', '11 plików', '12 plików', '14 plików', '21 plików',
      '22 pliki', '25 plików', '112 plików', '122 pliki',
    ]);
  });

  it('komenda krótko', () => {
    expect(describeCommand(null)).toBe('–');
    expect(describeCommand({ ...UNKNOWN, intent: 'meta' })).toBe('meta');
    expect(describeCommand(action('daj', { object: 'kartka_od_k', target: 'notariusz' }))).toBe('daj kartka_od_k → notariusz');
    expect(describeCommand(action('kup', { object: 'bornit', value: '300 zł' }))).toBe('kup bornit „300 zł”');
    expect(describeCommand(action('zapytaj', { object: 'zenek', topic: 'kamien' }))).toBe('zapytaj zenek temat kamien');
  });
});
