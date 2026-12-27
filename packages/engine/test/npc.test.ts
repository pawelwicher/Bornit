// Postacie w silniku: kto mówi głosem Bielika, fazy, fakty dawkowane flagami i pamięć.
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, buildScope, createInitialState, currentPhase, loadWorld, rememberTalk, revealedFacts, spokenWords, type Command, type GameState, type TurnResult,
} from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

const world = loadWorld(fixtureBundle());

/** Gracz na ulicy, przy listonoszu, z dodatkowymi flagami. */
function onStreet(...flags: string[]): GameState {
  const s = createInitialState(world);
  s.location = 'ulica';
  s.visited.push('podworze', 'ulica');
  for (const f of ['brama_otwarta', ...flags]) s.flags[f] = true;
  return s;
}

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

const ask = (object: string | null = 'listonosz') => action('zapytaj', { object });

describe('rozmowa w turze', () => {
  it('kwestia z reguły pada dosłownie, potem rozmowa jest wolna (głos Bielika)', () => {
    const first = playFrom(onStreet(), ask());
    expect(first.texts).toEqual([{
      kind: 'speech', key: 't.listonosz.paczka', text: '— Na piwnicę jest paczka, ale wydam ją tylko lokatorowi.',
      voice: false, speaker: 'listonosz',
    }]);
    expect(first.state.flags['zna_paczke']).toBe(true);
    expect(first.state.talk.with).toBe('listonosz');
    expect(first.events).toContain('rozmowa:listonosz');

    const next = playFrom(first.state, ask());
    expect(next.texts).toEqual([{
      kind: 'speech', key: 't.listonosz.mruczy', text: '— Nie mam czasu, poczta czeka.',
      voice: true, speaker: 'listonosz',
    }]);
    expect(next.events).not.toContain('rozmowa:listonosz'); // rozmowa trwa, nie zaczyna się od nowa
  });

  it('postać bez faz mówi tylko tekstem autorskim', () => {
    const s = createInitialState(world);
    const r = playFrom(s, action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'dozorca' }));
    expect(r.texts[0]).toMatchObject({ kind: 'speech', voice: false, speaker: 'dozorca' });
  });

  it('w trakcie rozmowy „zapytaj” bez obiektu idzie do rozmówcy, a parser widzi rozmówcę w zasięgu', () => {
    const talking = playFrom(onStreet('zna_paczke'), ask());
    expect(buildScope(world, talking.state).talkingTo).toMatchObject({ id: 'listonosz', name: 'listonosz', kind: 'npc' });
    expect(playFrom(talking.state, ask(null)).texts[0]).toMatchObject({ speaker: 'listonosz', voice: true });
    // Bez rozmowy „zapytaj” bez obiektu to pytanie „kogo?”.
    expect(playFrom(onStreet(), ask(null)).texts[0]?.kind).toBe('system');
  });

  it('wyjście z lokacji kończy rozmowę', () => {
    const talking = playFrom(onStreet('zna_paczke'), ask());
    const left = playFrom(talking.state, action('idz', { direction: 'wroc' }));
    expect(left.state.talk.with).toBeNull();
    expect(left.events).toContain('rozmowa:-listonosz');
    expect(buildScope(world, left.state).talkingTo).toBeNull();
  });

  it('pożegnanie kończy rozmowę tekstem postaci, bez głosu Bielika', () => {
    const talking = playFrom(onStreet('zna_paczke'), ask()).state;
    const bye = playFrom(talking, action('pozegnaj'));
    expect(bye.state.talk.with).toBeNull();
    expect(bye.events).toContain('rozmowa:-listonosz');
    expect(bye.texts).toEqual([{
      kind: 'narration', key: 't.listonosz.idzie', text: 'Listonosz poprawia torbę i idzie dalej.', voice: false,
    }]);
    // Drugie pożegnanie nie ma już adresata.
    expect(playFrom(bye.state, action('pozegnaj')).texts.map((t) => [t.kind, t.key])).toEqual([['system', 't.sys.pozegnaj.nikt']]);
  });

  it('postać bez własnego tekstu na pożegnanie dostaje ogólny', () => {
    const r = playFrom(createInitialState(world), action('idz', { direction: 'wyjdz' }), ask('dozorca'), action('pozegnaj', { object: 'dozorca' }));
    expect(r.state.talk.with).toBeNull();
    expect(r.texts.map((t) => t.key)).toEqual(['t.sys.pozegnaj.koniec']);
  });

  it('rozmówca, który zniknął z lokacji, nie jest już rozmówcą', () => {
    const talking = playFrom(onStreet('zna_paczke'), ask());
    talking.state.npcs['listonosz'] = null;
    expect(buildScope(world, talking.state).talkingTo).toBeNull();
  });

  it('w lokacji scriptOnly postać nie mówi głosem Bielika', () => {
    const s = createInitialState(world);
    s.location = 'wzgorze';
    s.npcs['listonosz'] = 'wzgorze';
    s.flags['zna_paczke'] = true;
    const r = playFrom(s, ask());
    expect(r.texts).toEqual([{
      kind: 'speech', key: 't.listonosz.mruczy', text: '— Nie mam czasu, poczta czeka.',
      voice: false, speaker: 'listonosz',
    }]);
  });
});

describe('wiedza i fazy postaci', () => {
  it('faza: pierwsza, której until nie jest spełnione', () => {
    expect(currentPhase(world, onStreet(), 'listonosz')?.id).toBe('sluzbowy');
    expect(currentPhase(world, onStreet('paczka_oddana'), 'listonosz')?.id).toBe('po_sluzbie');
    expect(currentPhase(world, onStreet(), 'dozorca')).toBeNull();
  });

  it('fakty postaci odsłania silnik flagami', () => {
    expect(revealedFacts(world, onStreet(), 'listonosz').map((f) => f.id)).toEqual(['rejon']);
    expect(revealedFacts(world, onStreet('zna_paczke'), 'listonosz').map((f) => f.id)).toEqual(['rejon', 'paczka']);
  });
});

describe('pamięć rozmowy', () => {
  it('spokenWords: do pamięci idą same słowa, bez narracji w środku kwestii', () => {
    expect(spokenWords('— Woda. — K. słucha szumu i kiwa głową. — Dobrze. Pamięć tonie.')).toBe('Woda. Dobrze. Pamięć tonie.');
    expect(spokenWords('— Stało się. — K. patrzy na ekran.')).toBe('Stało się.');
    expect(spokenWords('Jestem wszędzie, gdzie jest telefon.')).toBe('Jestem wszędzie, gdzie jest telefon.');
  });

  it('wypowiedź z aktywnym sekretem nie trafia do pamięci, bo pamięć idzie do promptu', () => {
    const tell = (s: GameState) => rememberTalk(world, s, { npc: 'listonosz', player: 'co tam?', said: 'Za szopą jest ogród.' });
    expect(tell(onStreet()).talk.memory['listonosz']).toBeUndefined();
    expect(tell(onStreet('zna_ogrod')).talk.memory['listonosz']).toHaveLength(1);
  });

  it('pamięć trzyma ostatnie wymiany (listonosz: 3) i wchodzi do zapisu gry', () => {
    let s = onStreet();
    for (const n of [1, 2, 3, 4]) s = rememberTalk(world, s, { npc: 'listonosz', player: `p${n}`, said: `o${n}` });
    expect(s.talk.memory['listonosz']).toEqual([
      { player: 'p2', npc: 'o2' },
      { player: 'p3', npc: 'o3' },
      { player: 'p4', npc: 'o4' },
    ]);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});
