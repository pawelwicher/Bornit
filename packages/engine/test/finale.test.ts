// Mechanika finału w silniku: podpowiedzi, koniec gry, wstrząs, dźwięki (docs/projekt.md,
// „Zakończenia i epilog”, decyzje z 22 grudnia).
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, createInitialState, currentAmbient, currentHint, loadWorld, restoreCheckpoint, runTurn, takeCheckpoint,
  type Command, type GameState, type ParserPort, type TurnResult, type TurnScope,
} from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

const world = loadWorld(fixtureBundle());

function playFrom(start: GameState, ...cmds: Command[]): TurnResult {
  let state = start;
  let last: TurnResult | null = null;
  for (const c of cmds) {
    last = applyCommand(world, state, c);
    state = last.state;
  }
  if (!last) throw new Error('brak komend');
  return last;
}

const texts = (r: TurnResult) => r.texts.map((t) => t.text);
const go = (direction: string) => action('idz', { direction });
const meta: Command = { ...action(null), intent: 'meta' };
const wait = action('czekaj');

/** Gracz w podanej lokacji, która jest już odwiedzona, z flagami. */
function standingAt(location: string, ...flags: string[]): GameState {
  const s = createInitialState(world);
  s.location = location;
  s.visited.push(location);
  for (const f of flags) s.flags[f] = true;
  return s;
}

describe('podpowiedzi', () => {
  it('kolejne pytania odsłaniają kolejne stopnie, a po ostatnim zostaje ostatni', () => {
    const s = createInitialState(world);
    const first = applyCommand(world, s, meta);
    expect(texts(first)).toEqual(['Podpowiedź 1 z 3: W piwnicy coś jest zamknięte.']);
    expect(first.texts[0]).toMatchObject({ kind: 'system', narrate: false });
    expect(first.events).toEqual(['podpowiedz:skrzynia:1']);
    const second = applyCommand(world, first.state, meta);
    expect(texts(second)).toEqual(['Podpowiedź 2 z 3: Skrzynia ma wieko.']);
    const third = applyCommand(world, second.state, meta);
    expect(texts(third)).toEqual(['Podpowiedź 3 z 3: Napisz „otwórz skrzynię”.']);
    const again = applyCommand(world, third.state, meta);
    expect(texts(again)).toEqual(['Podpowiedź 3 z 3: Napisz „otwórz skrzynię”.']);
    expect(again.state.hints).toEqual({ skrzynia: 3 });
  });

  it('podpowiedź nie zużywa tury ani czasu i nie uruchamia zdarzeń', () => {
    const s = standingAt('ogrod', 'dzwon');
    const r = applyCommand(world, s, meta);
    expect(r.understood).toBe(false);
    expect(r.state.turn).toBe(0);
    expect(r.state.time).toBe(s.time);
    expect(r.events).not.toContain('zdarzenie:dzwon');
  });

  it('po rozwiązaniu zagadki podpowiedź przechodzi do następnej, którą gracz już zaczął', () => {
    const s = createInitialState(world);
    expect(currentHint(world, s)?.id).toBe('skrzynia');
    const opened = playFrom(s, meta, action('otworz', { object: 'skrzynia' }));
    expect(currentHint(world, opened.state)?.id).toBe('brama');
    expect(texts(applyCommand(world, opened.state, meta))).toEqual(['Podpowiedź 1 z 3: Klucz do czegoś pasuje.']);
  });

  it('bez otwartej zagadki gracz dostaje ogólną radę', () => {
    const r = applyCommand(world, standingAt('ulica', 'skrzynia_otwarta', 'brama_otwarta'), meta);
    expect(texts(r)).toEqual(['Tu podpowiedź nic nie da.']);
    expect(r.events).toEqual(['meta']);
    expect(r.state.hints).toEqual({});
  });

  it('powrót do punktu zapisu nie cofa przeczytanych podpowiedzi', () => {
    const s = createInitialState(world);
    takeCheckpoint(s, 'start');
    s.hints['skrzynia'] = 2;
    s.flags['skrzynia_otwarta'] = true;
    expect(restoreCheckpoint(s)).toBe('start');
    expect(s.flags).toEqual({});
    expect(s.hints).toEqual({ skrzynia: 2 });
  });
});

describe('koniec gry', () => {
  it('efekt end kończy grę po tej turze, a reszta efektów jeszcze działa', () => {
    const r = applyCommand(world, standingAt('wzgorze'), wait);
    expect(r.understood).toBe(true);
    expect(r.texts[0]).toMatchObject({ kind: 'card', text: 'Wiatr cichnie. Koniec.' });
    expect(r.events).toContain('koniec:cisza');
    expect(r.ended).toBe('cisza');
    expect(r.state.ended).toBe('cisza');
  });

  it('po końcu każde polecenie dostaje tylko komunikat i nic nie zmienia', () => {
    const end = applyCommand(world, standingAt('wzgorze'), wait).state;
    const r = applyCommand(world, end, go('wroc'));
    expect(texts(r)).toEqual(['Gra się skończyła.']);
    expect(r.events).toEqual(['koniec_gry']);
    expect(r.understood).toBe(false);
    expect(r.state).toEqual(end);
    expect(r.ended).toBe('cisza');
    expect(texts(applyCommand(world, end, meta))).toEqual(['Gra się skończyła.']);
  });

  it('po końcu parser już nie pracuje', async () => {
    const scopes: TurnScope[] = [];
    const parser: ParserPort = {
      async parse(_input, scope) {
        scopes.push(scope);
        return { ok: true, command: go('wroc') };
      },
    };
    const end = applyCommand(world, standingAt('wzgorze'), wait).state;
    const r = await runTurn(world, end, 'wróć na ulicę', { parser });
    expect(texts(r)).toEqual(['Gra się skończyła.']);
    expect(r.state.location).toBe('wzgorze');
    expect((await runTurn(world, end, '  ', { parser })).texts).toEqual([]);
    expect(scopes).toHaveLength(0);
  });
});

describe('ruch do przedmiotu', () => {
  it('„wejdź do skrzyni” bez wyjścia przez skrzynię obsługuje reguła z czasownikiem idz', () => {
    const r = applyCommand(world, createInitialState(world), action('idz', { object: 'skrzynia' }));
    expect(texts(r)).toEqual(['Skrzynia jest za mała, żeby do niej wejść.']);
    expect(r.events).toContain('regula:wejdz_do_skrzyni');
    expect(r.state.location).toBe('piwnica');
  });

  it('bez takiej reguły zostaje „Tędy nie przejdziesz”', () => {
    const r = applyCommand(world, createInitialState(world), action('idz', { object: 'list' }));
    expect(texts(r)).toEqual(['Tędy nie przejdziesz.']);
  });
});

describe('wstrząs i dźwięki', () => {
  it('wstrząs i dźwięk są tylko w turze, w której zadziałała reguła', () => {
    const storm = applyCommand(world, standingAt('rynek'), wait);
    expect(storm.shake).toBe(true);
    expect(storm.sounds).toEqual(['grzmot']);
    expect(storm.events).toContain('wstrzas');
    const after = applyCommand(world, storm.state, action('patrz'));
    expect(after.shake).toBe(false);
    expect(after.sounds).toEqual([]);
  });

  it('dźwięk tła: jeden na lokację albo pierwszy pasujący wariant', () => {
    const s = createInitialState(world);
    expect(currentAmbient(world, s)).toBe('piwnica');
    expect(applyCommand(world, s, action('patrz')).location.ambient).toBe('piwnica');
    expect(currentAmbient(world, standingAt('rynek'))).toBe('miasto');
    const storm = applyCommand(world, standingAt('rynek'), wait);
    expect(storm.location.ambient).toBe('burza');
    expect(currentAmbient(world, standingAt('ogrod'))).toBeNull();
  });
});
