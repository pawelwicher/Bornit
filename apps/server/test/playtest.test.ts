// Log testów z ludźmi: wiersz na turę z kontekstem dla zestawów parsera, wynikiem i czasami. Bez Ollamy.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readContent } from '@bornit/content';
import {
  action, createInitialState, loadWorld, startGame, type Command, type ParseResult, type ParserPort,
} from '@bornit/engine';
import type { ServerEvent } from '@bornit/protocol';
import { buildApp } from '../src/app.ts';
import { parseLog } from '../src/playtest-report.ts';
import { FileLog, goldenContext, TurnTrace, type PlaytestEntry, type PlaytestLog } from '../src/playtest.ts';

const world = loadWorld(readContent());
const UNKNOWN: Command = { intent: 'nieznane', verb: null, object: null, tool: null, target: null, direction: null, value: null, topic: null };
const COMMANDS: Record<string, Command> = {
  'weź kartkę': action('wez', { object: 'kartka_od_k' }),
  'zamknij kartkę': action('zamknij', { object: 'kartka_od_k' }),
  'wyjdź': action('idz', { direction: 'wyjdz' }),
  'pomocy': { ...UNKNOWN, intent: 'meta' },
};
const parser: ParserPort = {
  async parse(input): Promise<ParseResult> {
    if (input === 'wolno') return { ok: false, reason: 'timeout', ms: 4000 };
    const command = COMMANDS[input];
    // Jak w grze: proste polecenie rozumie szybki parser, bez czasu modelu.
    if (command && input === 'wyjdź') return { ok: true, command, fast: true };
    return command ? { ok: true, command, ms: 20 } : { ok: true, command: UNKNOWN, ms: 12, raw: '{"intent":"nieznane"}' };
  },
};

class MemoryLog implements PlaytestLog {
  readonly entries: PlaytestEntry[] = [];
  async record(e: PlaytestEntry): Promise<void> {
    this.entries.push(e);
  }
}

const apps: { close(): Promise<unknown> }[] = [];
const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

function app(playtest?: PlaytestLog) {
  const lines: string[] = [];
  const a = buildApp({ world, llm: { parser, characters: null }, scenes: new Map(), log: (l) => lines.push(l), ...(playtest ? { playtest } : {}) });
  apps.push(a);
  return { app: a, lines };
}

const events = (body: string) => body.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as ServerEvent);

async function play(a: ReturnType<typeof buildApp>, inputs: string[]) {
  const r = await a.inject({ method: 'POST', url: '/api/games' });
  const start = events(r.body)[0];
  if (start?.type !== 'start') throw new Error(r.body);
  const out: ServerEvent[][] = [];
  for (const input of inputs) {
    const t = await a.inject({ method: 'POST', url: `/api/games/${start.session}/turns`, payload: { input } });
    out.push(events(t.body));
  }
  return { id: start.session, turns: out };
}

describe('kontekst polecenia jak w zestawach parsera', () => {
  it('na starcie gry tylko miejsce', () => {
    const s = createInitialState(world);
    expect(goldenContext(s, s)).toEqual({ at: 'garaz_117' });
  });

  it('flagi, ekwipunek, rozmówca i tylko te zmiany postaci i przedmiotów, które widać w tym miejscu', () => {
    const initial = createInitialState(world);
    const s = createInitialState(world);
    s.location = 'aleja_przed_117';
    s.flags['zna_gielde'] = true;
    s.items['latarka'] = 'inventory';
    s.items['rower'] = null; // stąd zniknął
    s.items['stol'] = 'aleja_przed_117'; // przyniesiony tutaj
    s.items['herbata'] = null; // zniknął w innym miejscu: parser go tu i tak nie widzi
    s.npcs['henryk'] = null;
    s.talk.with = 'henryk';
    expect(goldenContext(initial, s)).toEqual({
      at: 'aleja_przed_117', flags: ['zna_gielde'], inventory: ['latarka'], talk: 'henryk',
      npcs: { henryk: null }, items: { rower: null, stol: 'aleja_przed_117' },
    });
  });
});

describe('log tur w serwerze', () => {
  it('każda tura to wiersz: wynik dla gracza, komenda silnika, odpowiedź parsera, ekran i czasy', async () => {
    const log = new MemoryLog();
    const { app: a } = app(log);
    const { id } = await play(a, ['xyzzy', 'weź kartkę', 'zamknij kartkę', 'pomocy', 'wolno', 'wyjdź']);
    const e = log.entries;
    expect(e.map((x) => x.outcome)).toEqual(['start', 'not_understood', 'action', 'no_effect', 'hint', 'parser_timeout', 'action']);
    expect(new Set(e.map((x) => x.game))).toEqual(new Set([id]));
    expect(e.map((x) => x.input)).toEqual([null, 'xyzzy', 'weź kartkę', 'zamknij kartkę', 'pomocy', 'wolno', 'wyjdź']);

    const [start, missed, took, quiet, hint, slow, left] = e as [PlaytestEntry, PlaytestEntry, PlaytestEntry, PlaytestEntry, PlaytestEntry, PlaytestEntry, PlaytestEntry];
    expect(start.context).toEqual({ at: 'garaz_117' });
    expect(start.screen.length).toBeGreaterThan(0);
    expect(start.screen.every((b) => b.source === 'autor')).toBe(true);
    expect(start.ms.first).not.toBeNull();
    expect(start.parse).toBeNull();

    expect(missed.parse).toEqual({ ok: true, ms: 12, raw: '{"intent":"nieznane"}' });
    expect(missed.keys).toEqual(['t.sys.nie_rozumiem']);
    expect(missed.ms.parser).toBe(12);

    expect(took.command).toMatchObject({ verb: 'wez', object: 'kartka_od_k' });
    expect(took.parse).toEqual({ ok: true, ms: 20 });
    expect(left.parse).toEqual({ ok: true, fast: true });
    expect(left.ms.parser).toBeNull();
    expect(quiet.context.inventory).toEqual(['kartka_od_k']);
    expect(quiet.noEffect).toBe('t.sys.domyslnie.zamknij');
    expect(took.noEffect).toBeUndefined();

    expect(hint.hint).toEqual({ id: 'kartka', level: 1 });
    expect(slow.parse).toEqual({ ok: false, reason: 'timeout', ms: 4000 });

    expect(left.context.at).toBe('garaz_117');
    expect(left.location).toBe('aleja_przed_117');
    expect(left.time).toMatch(/^1987-/);
    expect(e.every((x) => x.ended === null && x.heat === null && !x.aborted && x.guard === undefined)).toBe(true);
  });

  it('błąd zapisu logu nie psuje tury: trafia tylko do logu serwera', async () => {
    const broken: PlaytestLog = { record: () => Promise.reject(new Error('dysk pełny')) };
    const { app: a, lines } = app(broken);
    const { turns } = await play(a, ['weź kartkę']);
    expect(turns[0]?.at(-1)).toEqual({ type: 'end' });
    expect(lines.some((l) => l.includes('nie udało się zapisać tury do logu testów') && l.includes('dysk pełny'))).toBe(true);
  });
});

describe('ślad tury', () => {
  it('zdania jednego bloku sklejają się w akapit, a strażnik, teksty awaryjne i akcje postaci trafiają do wiersza', () => {
    const s = createInitialState(world);
    const trace = new TurnTrace(world, s, 'g', 'porozmawiaj z henrykiem', s);
    trace.onResult(startGame(world, s));
    trace.onEvent({ type: 'text', block: 0, kind: 'speech', text: 'Pierwsze zdanie. ', source: 'bielik', speaker: 'henryk' });
    trace.onEvent({ type: 'rejected', block: 0, attempt: 1, sentence: 'Zdanie z sekretem.', reason: 'sekret', detail: 'kopalnia' });
    trace.onEvent({ type: 'text', block: 0, kind: 'speech', text: 'Drugie zdanie.', source: 'bielik', speaker: 'henryk' });
    trace.onEvent({ type: 'fallback', block: 1, why: 'za wolno', speaker: 'henryk' });
    trace.onEvent({ type: 'text', block: 1, kind: 'speech', text: 'Dzień dobry.', source: 'autor', speaker: 'henryk' });
    trace.onEvent({ type: 'intent', block: 1, npc: 'henryk', intent: 'koniec_rozmowy', allowed: true });
    trace.onEvent({ type: 'stats', block: 0, attempt: 1, firstTokenMs: 300, ms: 900, promptTokens: 100, outputTokens: 20, speaker: 'henryk' });
    const e = trace.finish({ aborted: true });
    expect(e.screen).toEqual([
      { block: 0, kind: 'speech', source: 'bielik', speaker: 'henryk', text: 'Pierwsze zdanie. Drugie zdanie.' },
      { block: 1, kind: 'speech', source: 'autor', speaker: 'henryk', text: 'Dzień dobry.' },
    ]);
    expect(e.guard).toEqual({
      rejected: [{ reason: 'sekret', sentence: 'Zdanie z sekretem.', detail: 'kopalnia' }],
      fallbacks: [{ why: 'za wolno', speaker: 'henryk' }],
    });
    expect(e.intents).toEqual([{ npc: 'henryk', intent: 'koniec_rozmowy', allowed: true }]);
    expect(e.aborted).toBe(true);
  });

  it('bez wyniku silnika (błąd przed nim) wiersz ma wynik error i komunikat', () => {
    const s = createInitialState(world);
    const e = new TurnTrace(world, s, 'g', 'weź kartkę', s).finish({ aborted: false, error: 'bum' });
    expect(e).toMatchObject({ outcome: 'error', error: 'bum', command: null, parse: null, location: 'garaz_117', keys: [] });
  });
});

describe('log w plikach', () => {
  it('jeden plik JSONL na grę, katalog powstaje przy pierwszym wierszu, a raport czyta go z powrotem', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'bornit-logs-'));
    dirs.push(root);
    const log = new FileLog(path.join(root, 'logs'));
    const { app: a } = app(log);
    const { id } = await play(a, ['weź kartkę', 'xyzzy']);
    const text = await readFile(path.join(root, 'logs', `${id}.jsonl`), 'utf8');
    expect(text.trim().split('\n')).toHaveLength(3);
    const back = parseLog(text);
    expect(back.skipped).toBe(0);
    expect(back.entries.map((x) => x.outcome)).toEqual(['start', 'action', 'not_understood']);
  });
});
