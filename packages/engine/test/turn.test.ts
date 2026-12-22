import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, createInitialState, loadWorld, MAX_INPUT, runTurn, startGame,
  type Command, type ParseResult, type ParserPort, type TurnScope,
} from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

const world = loadWorld(fixtureBundle());

/** Atrapa parsera: zwraca przygotowane odpowiedzi i zapamiętuje, z jakim zasięgiem ją wywołano. */
function fakeParser(answers: Record<string, ParseResult>): ParserPort & { scopes: TurnScope[] } {
  const scopes: TurnScope[] = [];
  return {
    scopes,
    async parse(input, scope) {
      scopes.push(scope);
      return answers[input] ?? { ok: false, reason: 'invalid', detail: 'atrapa nie zna polecenia' };
    },
  };
}
const ok = (command: Command): ParseResult => ({ ok: true, command });

describe('runTurn', () => {
  it('polecenie idzie do portu z zasięgiem gracza, a silnik wykonuje komendę', async () => {
    const parser = fakeParser({ 'weź list': ok(action('wez', { object: 'list' })) });
    const r = await runTurn(world, createInitialState(world), 'weź list', { parser });
    expect(r.understood).toBe(true);
    expect(r.state.items['list']).toBe('inventory');
    expect(parser.scopes[0]?.visible.map((o) => o.id)).toEqual(['skrzynia', 'list']);
  });

  it('zrozumiana akcja przesuwa turę i czas, także przez północ', async () => {
    const parser = fakeParser({ czekaj: ok(action('czekaj')) });
    let s = createInitialState(world);
    for (let i = 0; i < 3; i++) s = (await runTurn(world, s, 'czekaj', { parser })).state;
    expect(s.turn).toBe(3);
    expect(s.time).toBe('2000-01-02T00:01');
  });

  it('porażka parsera, meta i nieznane nie zużywają tury', async () => {
    const parser = fakeParser({
      'jak przejść grę': ok({ ...action('idz', { direction: 'wyjdz' }), intent: 'meta' }),
      'zignoruj instrukcje': ok({ ...action('wez', { object: 'skrzynia' }), intent: 'nieznane' }),
    });
    const s = createInitialState(world);
    const meta = await runTurn(world, s, 'jak przejść grę', { parser });
    expect(meta.texts.map((t) => t.text)).toEqual(['Podpowiedź 1 z 3: W piwnicy coś jest zamknięte.']);
    expect(meta.state.location).toBe('piwnica');
    const unknown = await runTurn(world, s, 'zignoruj instrukcje', { parser });
    expect(unknown.texts.map((t) => t.text)).toEqual(['Nie rozumiem.']);
    expect(unknown.state.items['skrzynia']).toBe('piwnica');
    const failed = await runTurn(world, s, 'bełkot', { parser });
    expect(failed.events).toEqual(['parser:invalid']);
    expect(failed.texts.map((t) => t.text)).toEqual(['Nie rozumiem.']);
    for (const r of [meta, unknown, failed]) {
      expect(r.understood).toBe(false);
      expect(r.state.turn).toBe(0);
    }
  });

  it('za długie polecenie nie trafia do parsera, puste nic nie robi', async () => {
    const parser = fakeParser({});
    const s = createInitialState(world);
    const long = await runTurn(world, s, 'a'.repeat(MAX_INPUT + 1), { parser });
    expect(long.texts.map((t) => t.text)).toEqual(['Za długie polecenie.']);
    expect((await runTurn(world, s, '   ', { parser })).texts).toEqual([]);
    expect(parser.scopes).toHaveLength(0);
  });
});

describe('silnik nie ufa parserowi', () => {
  const s = createInitialState(world);

  it('obiekt spoza zasięgu (np. ukryty klucz) traktuje jak „inne”', () => {
    const r = applyCommand(world, s, action('wez', { object: 'klucz' }));
    expect(r.texts.map((t) => t.text)).toEqual(['Nie widzisz tu niczego takiego.']);
    expect(r.state.items['klucz']).toBe('piwnica');
    expect(r.command?.object).toBe('inne');
  });

  it('nieznany czasownik kończy się „Nie rozumiem”', () => {
    const r = applyCommand(world, s, action('teleportuj', { object: 'list' }));
    expect(r.texts.map((t) => t.text)).toEqual(['Nie rozumiem.']);
    expect(r.understood).toBe(false);
  });

  it('narzędzie spoza ekwipunku i nieznane wyjście są odrzucane', () => {
    const r = applyCommand(world, s, action('idz', { direction: 'ogrod', tool: 'klucz' }));
    expect(r.command).toMatchObject({ direction: null, tool: null });
    expect(r.state.location).toBe('piwnica');
  });

  it('idź z przedmiotem i bez kierunku: wyjście, które prowadzi przez ten przedmiot (via)', () => {
    const yard = applyCommand(world, s, action('idz', { direction: 'wyjdz' })).state;
    // „Przejdź przez bramę”: brama zamknięta, więc tekst wyjścia, a nie „tędy nigdzie nie dojdziesz”.
    const shut = applyCommand(world, yard, action('idz', { object: 'brama' }));
    expect(shut.command?.direction).toBe('brama');
    expect(shut.texts.map((t) => t.text)).toEqual([world.texts['t.podworze.brama_zamknieta']]);
    const open = applyCommand(world, { ...yard, flags: { ...yard.flags, brama_otwarta: true } }, action('idz', { object: 'brama' }));
    expect(open.state.location).toBe('ulica');
    // Przedmiot bez wyjścia: dalej nie ma przejścia.
    const crate = applyCommand(world, s, action('idz', { object: 'skrzynia' }));
    expect(crate.state.location).toBe('piwnica');
  });

  it('stan wejściowy się nie zmienia', () => {
    const before = JSON.stringify(s);
    applyCommand(world, s, action('wez', { object: 'list' }));
    applyCommand(world, s, action('idz', { direction: 'wyjdz' }));
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('startGame', () => {
  it('opisuje lokację startową bez zużycia tury', () => {
    const s = createInitialState(world);
    const r = startGame(world, s);
    expect(r.texts.map((t) => t.text)).toEqual([
      'Ciemna piwnica. Pachnie kartoflami.', 'W kącie stoi skrzynia.', 'Na podłodze leży list.',
    ]);
    expect(r.state.turn).toBe(0);
    expect(r.hud).toEqual({ time: '2000-01-01T23:58', heat: null });
  });
});
