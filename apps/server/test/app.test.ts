// Serwer gry na prawdziwej treści aktu I, bez Ollamy: atrapa parsera, a postacie na atrapie strumienia.
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readContent, readNpcPrompts, readPrompt } from '@bornit/content';
import { action, loadWorld, stripMarks, type Command, type ParseResult, type ParserPort } from '@bornit/engine';
import { Characters, OllamaClient, type GameLlm } from '@bornit/llm';
import { MAX_INPUT, type ServerEvent } from '@bornit/protocol';
import { fakeOllama } from '../../../packages/llm/test/fake-ollama.ts';
import { buildApp, type AppDeps } from '../src/app.ts';
import { FileSaves, SAVE_FORMAT, type SavedGame, type SaveStore } from '../src/saves.ts';

const world = loadWorld(readContent());
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_KARTKA = new Uint8Array([...PNG, 1]);
const SCENES = new Map([
  ['scenes/garaz_117_kartka.png', PNG_KARTKA], ['scenes/garaz_117.png', PNG], ['scenes/aleja_przed_117.png', PNG],
]);

const COMMANDS: Record<string, Command> = {
  'wyjdź': action('idz', { direction: 'wyjdz' }),
  'weź kartkę': action('wez', { object: 'kartka_od_k' }),
  'rozejrzyj się': action('patrz'),
  'porozmawiaj z henrykiem': action('zapytaj', { object: 'henryk' }),
  'idź do garażu 341': action('idz', { direction: 'aleja_przed_341' }),
};

/** Atrapa parsera: gotowe komendy, „wolno” to przekroczony czas, „czekaj” czeka na release(). */
function fakeParser() {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let entered = () => {};
  const waiting = new Promise<void>((resolve) => { entered = resolve; });
  const parser: ParserPort = {
    async parse(input): Promise<ParseResult> {
      if (input === 'wolno') return { ok: false, reason: 'timeout' };
      if (input === 'czekaj') {
        entered();
        await gate;
      }
      const command = COMMANDS[input];
      return command ? { ok: true, command } : { ok: true, command: { intent: 'nieznane', verb: null, object: null, tool: null, target: null, direction: null, value: null, topic: null } };
    },
  };
  return { parser, release, waiting };
}

const apps: { close(): Promise<unknown> }[] = [];
afterEach(async () => { await Promise.all(apps.splice(0).map((a) => a.close())); });

function app(overrides: Partial<AppDeps> = {}) {
  const lines: string[] = [];
  const a = buildApp({ world, llm: { parser: fakeParser().parser, characters: null }, scenes: SCENES, log: (l) => lines.push(l), ...overrides });
  apps.push(a);
  return { app: a, lines };
}

type App = ReturnType<typeof buildApp>;
const events = (body: string) => body.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as ServerEvent);

async function newGame(a: App) {
  const r = await a.inject({ method: 'POST', url: '/api/games' });
  const evs = events(r.body);
  const start = evs[0];
  if (start?.type !== 'start') throw new Error(`brak startu: ${r.body}`);
  return { id: start.session, events: evs, response: r };
}

async function say(a: App, id: string, input: string) {
  const r = await a.inject({ method: 'POST', url: `/api/games/${id}/turns`, payload: { input } });
  return { status: r.statusCode, body: r.body, events: r.statusCode === 200 ? events(r.body) : [] };
}

const texts = (evs: ServerEvent[]) => evs.flatMap((e) => (e.type === 'text' ? [e.text] : []));

describe('serwer gry', () => {
  it('nowa gra: id sesji, widok garażu 117 z zegarem i grafiką, opis lokacji i koniec tury', async () => {
    const { app: a } = app();
    const { id, events: evs, response } = await newGame(a);
    expect(response.headers['content-type']).toMatch(/^application\/x-ndjson/);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(evs.map((e) => e.type)).toEqual(['start', 'turn', ...texts(evs).map(() => 'text'), 'end']);
    expect(evs[1]).toEqual({
      type: 'turn', moved: true, sounds: [], shake: false,
      view: {
        location: { id: 'garaz_117', name: 'Garaż 117' }, time: '1987-11-28T08:15', clock: 'SOBOTA 28.11.1987  8:15',
        heat: null, scene: `/api/games/${id}/scenes/garaz_117_kartka`, ambient: 'garaz', ended: false,
      },
    });
    expect(texts(evs).join(' ')).toContain('Na podłodze, przy samych drzwiach, leży złożona kartka.');
  });

  it('tura: polecenie przez parser, nowa lokacja, a grafika tylko z miejsc, w których gracz już był', async () => {
    const { app: a } = app();
    const { id } = await newGame(a);
    const scene = (loc: string) => a.inject({ method: 'GET', url: `/api/games/${id}/scenes/${loc}` });
    expect((await scene('aleja_przed_117')).statusCode).toBe(404);

    const out = await say(a, id, 'wyjdź');
    expect(out.events[0]).toMatchObject({ type: 'turn', moved: true, view: { location: { id: 'aleja_przed_117' }, clock: 'SOBOTA 28.11.1987  8:16' } });
    const png = await scene('aleja_przed_117');
    expect(png.statusCode).toBe(200);
    expect(png.headers['content-type']).toBe('image/png');
    expect(new Uint8Array(png.rawPayload)).toEqual(PNG);

    for (const loc of ['garaz_341', '..%2F..%2Fsecrets.json', '__proto__', 'constructor']) {
      expect((await scene(loc)).statusCode).toBe(404);
    }
    // Przed garażem 341 nie ma jeszcze grafiki: widok mówi to wprost (scene: null), zamiast dawać adres do 404.
    await say(a, id, 'porozmawiaj z henrykiem');
    const at341 = await say(a, id, 'idź do garażu 341');
    expect(at341.events[0]).toMatchObject({ type: 'turn', view: { location: { id: 'aleja_przed_341' }, scene: null } });
  });

  it('grafika zależy od stanu: po zabraniu kartki inny wariant, a wariantu jeszcze niewidzianego serwer nie wydaje', async () => {
    const { app: a } = app();
    const { id } = await newGame(a);
    const scene = (game: string, name: string) => a.inject({ method: 'GET', url: `/api/games/${game}/scenes/${name}` });
    expect((await scene(id, 'garaz_117')).statusCode).toBe(404);

    const out = await say(a, id, 'weź kartkę');
    expect(out.events[0]).toMatchObject({ type: 'turn', moved: false, view: { scene: `/api/games/${id}/scenes/garaz_117` } });
    expect((await scene(id, 'garaz_117')).statusCode).toBe(200);
    expect(new Uint8Array((await scene(id, 'garaz_117_kartka')).rawPayload)).toEqual(PNG_KARTKA);
    // Widok po odświeżeniu też podaje bieżący wariant.
    const snap = await a.inject({ method: 'GET', url: `/api/games/${id}` });
    expect(snap.json()).toMatchObject({ view: { scene: `/api/games/${id}/scenes/garaz_117` } });

    // Druga gra widziała tylko garaż z kartką: wariantu bez kartki jej adres nie wydaje.
    const other = await newGame(a);
    expect((await scene(other.id, 'garaz_117')).statusCode).toBe(404);
    expect((await scene(other.id, 'garaz_117_kartka')).statusCode).toBe(200);
  });

  it('przeglądarka widzi tylko ekran: bez stanu gry, odpowiedzi parsera i nazw rzeczy jeszcze ukrytych', async () => {
    const { app: a } = app();
    const { id, response } = await newGame(a);
    const bodies = [response.body, (await say(a, id, 'rozejrzyj się')).body, (await say(a, id, 'wyjdź')).body];
    bodies.push((await a.inject({ method: 'GET', url: `/api/games/${id}` })).body);
    const all = bodies.join('\n');
    for (const word of ['flags', 'visited', 'inventory', 'raw', 'parse', 'command', 'facts', '341', 'rulon', 'plan_pracowni', 'mostek']) {
      expect(all).not.toContain(word);
    }
    // Po rozmowie z Henrykiem numer garażu jest już wiedzą gracza.
    expect(texts((await say(a, id, 'porozmawiaj z henrykiem')).events).join(' ')).toContain('341');
  });

  it('GET /api/games/:id: bieżący widok, np. po odświeżeniu strony', async () => {
    const { app: a } = app();
    const { id } = await newGame(a);
    await say(a, id, 'wyjdź');
    const r = await a.inject({ method: 'GET', url: `/api/games/${id}` });
    expect(r.json()).toMatchObject({ session: id, view: { location: { id: 'aleja_przed_117', name: 'Aleja garaży, Katanga' } } });
  });

  it('błędy: 400 dla pustego i za długiego polecenia, 404 dla nieznanej gry, komunikaty z ui.md', async () => {
    const { app: a } = app();
    const { id } = await newGame(a);
    const bad = uiError('t.ui.zle_polecenie');
    for (const input of ['', '   ', 'a'.repeat(MAX_INPUT + 1)]) {
      const r = await say(a, id, input);
      expect([r.status, JSON.parse(r.body)]).toEqual([400, bad]);
    }
    expect((await say(a, id, 'ą'.repeat(MAX_INPUT))).status).toBe(200);
    const missing = await say(a, '00000000-0000-4000-8000-000000000000', 'wyjdź');
    expect([missing.status, JSON.parse(missing.body)]).toEqual([404, uiError('t.ui.brak_gry')]);
    expect((await a.inject({ method: 'GET', url: '/api/cokolwiek' })).statusCode).toBe(404);
  });

  it('409, gdy poprzednia tura jeszcze trwa; potem gra przyjmuje polecenia jak zwykle', async () => {
    const gate = fakeParser();
    const { app: a } = app({ llm: { parser: gate.parser, characters: null } });
    const { id } = await newGame(a);
    const first = say(a, id, 'czekaj');
    await gate.waiting;
    const second = await say(a, id, 'wyjdź');
    expect([second.status, JSON.parse(second.body)]).toEqual([409, uiError('t.ui.zajety')]);
    gate.release();
    expect((await first).events.at(-1)).toEqual({ type: 'end' });
    expect((await say(a, id, 'wyjdź')).status).toBe(200);
  });

  it('parser nie zdążył: komunikat pod tekstem tury', async () => {
    const { app: a } = app();
    const { id } = await newGame(a);
    const out = await say(a, id, 'wolno');
    expect(out.events.slice(-2)).toEqual([{ type: 'notice', text: world.texts['t.ui.parser_za_wolno'] }, { type: 'end' }]);
  });

  it('postać: zdania Bielika płyną osobnymi wierszami, a log autora ma diagnostykę', async () => {
    const ollama = fakeOllama([speech('Obcy jacyś, sąsiad. Lepiej na nich uważaj.')]);
    const { app: a, lines } = app({ llm: withCharacters(ollama.fetchFn, 3000), debug: true });
    const { id } = await newGame(a);
    await say(a, id, 'wyjdź');
    const { events: first } = await say(a, id, 'porozmawiaj z henrykiem');
    expect(texts(first)).toEqual([stripMarks(world.texts['t.henryk.o_k']!)]);
    expect(ollama.prompts).toEqual([]); // opisy i kwestia z reguły idą bez Bielika
    const { events: evs } = await say(a, id, 'porozmawiaj z henrykiem');
    expect(texts(evs)).toEqual(['— Obcy jacyś, sąsiad.', 'Lepiej na nich uważaj.']);
    expect(lines.some((l) => /\[henryk \d+ ms do pierwszego słowa/.test(l))).toBe(true);
    expect(lines.some((l) => l.includes('> (nowa gra)'))).toBe(true);
  });

  it('gracz zamyka kartę w trakcie tury: strumień Bielika się zamyka, a gra przyjmuje następne polecenie', async () => {
    const ollama = fakeOllama(['cisza']);
    const { app: a } = app({ llm: withCharacters(ollama.fetchFn, 10_000) });
    const base = await a.listen({ host: '127.0.0.1', port: 0 });
    const { id } = await newGame(a);
    await say(a, id, 'wyjdź');
    await say(a, id, 'porozmawiaj z henrykiem'); // kwestia z reguły; Bielik milczy dopiero w następnej turze
    const abort = new AbortController();
    const res = await fetch(`${base}/api/games/${id}/turns`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: 'porozmawiaj z henrykiem' }), signal: abort.signal,
    });
    const reader = res.body!.getReader();
    let got = '';
    while (!got.includes('"type":"turn"')) got += new TextDecoder().decode((await reader.read()).value);
    await waitFor(() => ollama.prompts.length === 1);
    abort.abort();
    await waitFor(() => ollama.aborted() === 1);
    const next = await fetch(`${base}/api/games/${id}/turns`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: 'rozejrzyj się' }),
    });
    expect(next.status).toBe(200);
    expect(texts(events(await next.text())).join(' ')).toContain('pan Henryk');
  });
});

describe('zapis gry na dysk', () => {
  const dirs: string[] = [];
  afterEach(async () => { await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true }))); });
  const tempSaves = async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'bornit-zapisy-'));
    dirs.push(dir);
    return new FileSaves(dir);
  };

  it('po każdej turze gra jest na dysku, a nowy serwer z tym samym katalogiem gra dalej', async () => {
    const saves = await tempSaves();
    const first = app({ saves });
    const { id } = await newGame(first.app);
    await say(first.app, id, 'wyjdź');
    const saved = JSON.parse(await readFile(path.join(saves.dir, `${id}.json`), 'utf8')) as SavedGame;
    expect(saved).toMatchObject({ format: SAVE_FORMAT, id, state: { location: 'aleja_przed_117' } });
    expect(saved.seenScenes).toEqual(['scenes/garaz_117_kartka.png', 'scenes/aleja_przed_117.png']);

    // Restart serwera: gra wraca z dysku razem z grafikami, które gracz już widział.
    const second = app({ saves });
    const snap = await second.app.inject({ method: 'GET', url: `/api/games/${id}` });
    expect(snap.statusCode).toBe(200);
    expect(JSON.parse(snap.body)).toMatchObject({ session: id, view: { location: { id: 'aleja_przed_117' } } });
    expect((await second.app.inject({ method: 'GET', url: `/api/games/${id}/scenes/garaz_117_kartka` })).statusCode).toBe(200);
    const back = await say(second.app, id, 'idź do garażu 341');
    expect(back.status).toBe(200);
    expect(second.lines.some((l) => l.includes('gra wczytana z dysku'))).toBe(true);
  });

  it('gra wypchnięta z pamięci wraca z dysku', async () => {
    const saves = await tempSaves();
    const { app: a } = app({ saves, maxSessions: 1 });
    const one = await newGame(a);
    await newGame(a);
    expect((await say(a, one.id, 'wyjdź')).status).toBe(200);
  });

  it('zapis ze starszej wersji gry albo zepsuty plik: 404, czyli gra od nowa', async () => {
    const saves = await tempSaves();
    const { app: a, lines } = app({ saves });
    const { id } = await newGame(a);
    const file = path.join(saves.dir, `${id}.json`);
    const saved = JSON.parse(await readFile(file, 'utf8')) as SavedGame;
    await writeFile(file, JSON.stringify({ ...saved, state: { ...saved.state, version: 2 } }));
    const fresh = app({ saves, log: (l) => lines.push(l) });
    expect((await fresh.app.inject({ method: 'GET', url: `/api/games/${id}` })).statusCode).toBe(404);
    expect(lines.some((l) => l.includes('zapis z innej wersji gry'))).toBe(true);
    await writeFile(file, '{ zepsuty');
    expect((await app({ saves }).app.inject({ method: 'GET', url: `/api/games/${id}` })).statusCode).toBe(404);
  });

  it('gracz zamyka kartę, zanim tura ruszy (gra jeszcze wczytywana z dysku): gra nie zostaje zajęta', async () => {
    const saves = await tempSaves();
    const { id } = await newGame(app({ saves }).app);
    // Serwer po restarcie czyta zapis powoli, więc gracz zdąży zamknąć kartę.
    let release = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let entered = () => {};
    const loading = new Promise<void>((resolve) => { entered = resolve; });
    const slow: SaveStore = {
      load: async (game) => { entered(); await gate; return saves.load(game); },
      store: (game) => saves.store(game),
      prune: (keep) => saves.prune(keep),
    };
    const { app: a } = app({ saves: slow });
    const base = await a.listen({ host: '127.0.0.1', port: 0 });
    let closed = 0;
    a.server.on('connection', (socket) => socket.once('close', () => { closed++; }));
    const abort = new AbortController();
    const sent = fetch(`${base}/api/games/${id}/turns`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: 'wyjdź' }), signal: abort.signal,
    }).catch(() => null);
    await loading;
    abort.abort();
    await sent;
    await waitFor(() => closed === 1);
    release();
    let status = 0;
    for (const end = Date.now() + 2000; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) {
      status = (await say(a, id, 'wyjdź')).status;
      if (status !== 409) break;
    }
    expect(status).toBe(200);
  });

  it('id spoza formatu serwera nie dotyka dysku, a stare zapisy znikają', async () => {
    const saves = await tempSaves();
    expect(await saves.load('../../package')).toBeNull();
    const { app: a } = app({ saves });
    for (let i = 0; i < 3; i++) await newGame(a);
    await saves.prune(2);
    expect((await readdir(saves.dir)).filter((n) => n.endsWith('.json'))).toHaveLength(2);
  });
});

function uiError(key: string) {
  return { error: world.texts[key] };
}

/** Odpowiedź postaci w formacie, którego żąda gra. */
const speech = (mowa: string) => JSON.stringify({ akcja: 'nic', mowa });

function withCharacters(fetchFn: typeof fetch, firstTokenTimeoutMs: number): GameLlm {
  const client = new OllamaClient({ url: 'http://ollama', model: 'bielik', keepAlive: '30m', numCtx: 4096, fetch: fetchFn });
  return {
    parser: fakeParser().parser,
    characters: new Characters(client, {
      promptTemplate: readPrompt('postac'), personas: readNpcPrompts(world), firstTokenTimeoutMs, totalTimeoutMs: 20_000,
    }),
  };
}

async function waitFor(check: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('nie doczekałem się');
    await new Promise((r) => setTimeout(r, 20));
  }
}
