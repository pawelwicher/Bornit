import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, buildScope, checkCondition, createInitialState, hiddenThings, keyFacts, loadWorld,
  matchingRules, startGame, stripMarks, type Command, type GameState, type TurnResult,
} from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

const world = loadWorld(fixtureBundle());

/** Wykonuje kolejne komendy od stanu początkowego (albo podanego) i zwraca wynik ostatniej. */
function play(...cmds: Command[]): TurnResult {
  return playFrom(createInitialState(world), ...cmds);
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

const texts = (r: TurnResult) => r.texts.map((t) => t.text);

describe('warunki', () => {
  const s = createInitialState(world);
  s.flags['a'] = true;
  s.items['list'] = 'inventory';

  it.each([
    ['flag:a', true], ['!flag:a', false], ['flag:b', false],
    ['has:list', true], ['has:klucz', false],
    ['here:skrzynia', true], ['here:klucz', false], ['here:list', false], ['here:dozorca', false],
    ['at:piwnica', true], ['!at:podworze', true],
  ])('%s → %s', (cond, expected) => {
    expect(checkCondition(world, s, cond)).toBe(expected);
  });

  it('zły warunek to błąd danych, nie cicha porażka', () => {
    expect(() => checkCondition(world, s, 'flaga:a')).toThrow(/Zły warunek/);
  });
});

describe('zasięg gracza', () => {
  it('ukryty przedmiot i nieznane wyjście nie trafiają do zasięgu', () => {
    const s = createInitialState(world);
    const scope = buildScope(world, s);
    expect(scope.visible.map((o) => o.id)).toEqual(['skrzynia', 'list']);
    expect(scope.exits.map((e) => [e.id, e.to, e.name])).toEqual([['wyjdz', 'podworze', 'Podwórze']]);
  });

  it('postacie są w zasięgu, wyjście pojawia się po spełnieniu visibleWhen', () => {
    const s = createInitialState(world);
    s.location = 'podworze';
    expect(buildScope(world, s).visible.map((o) => [o.id, o.kind])).toEqual([['dozorca', 'npc'], ['brama', 'item']]);
    expect(buildScope(world, s).exits.map((e) => e.id)).toEqual(['wejdz', 'brama']);
    s.flags['zna_ogrod'] = true;
    expect(buildScope(world, s).exits.map((e) => e.id)).toEqual(['wejdz', 'brama', 'ogrod']);
  });
});

describe('reguły', () => {
  it('reguła ze spełnionym warunkiem wykonuje efekty i odsłania ukryty przedmiot', () => {
    const r = play(action('otworz', { object: 'skrzynia' }));
    expect(texts(r)).toEqual(['Podważasz wieko. W środku błyszczy klucz.']);
    expect(r.state.flags).toEqual({ skrzynia_otwarta: true });
    expect(r.events).toEqual(['regula:otworz_skrzynie', 'flaga:skrzynia_otwarta']);
    expect(buildScope(world, r.state).visible.map((o) => o.id)).toContain('klucz');
  });

  it('bliski czasownik z listy daje ten sam wynik, a drugi raz działa else', () => {
    const r = play(action('przeszukaj', { object: 'skrzynia' }), action('otworz', { object: 'skrzynia' }));
    expect(texts(r)).toEqual(['Skrzynia jest już otwarta.']);
    expect(r.events).toEqual(['regula:otworz_skrzynie:else']);
  });

  it('warunek has: decyduje między effects a else', () => {
    const toGate = action('idz', { direction: 'wyjdz' });
    expect(texts(play(toGate, action('otworz', { object: 'brama' })))).toEqual(['Brama ani drgnie. Przydałby się klucz.']);
    const r = play(
      action('otworz', { object: 'skrzynia' }), action('wez', { object: 'klucz' }), toGate,
      action('otworz', { object: 'brama' }),
    );
    expect(texts(r)).toEqual(['Klucz pasuje. Brama skrzypi i ustępuje.']);
    expect(r.sounds).toEqual(['brama']);
  });

  it('reguła z niespełnionym when i bez else oddaje głos zachowaniu domyślnemu', () => {
    const r = play(action('wez', { object: 'list' }), action('wez', { object: 'list' }));
    expect(texts(r)).toEqual(['Już to masz.']);
  });

  it('szczegółowe reguły wygrywają z ogólnymi, przy remisie decyduje kolejność', () => {
    const b = fixtureBundle();
    b.rules.unshift(
      { id: 'ogolna', verb: 'zbadaj', effects: [{ text: 't.ulica.opis' }] },
      { id: 'w_piwnicy', verb: 'zbadaj', object: 'skrzynia', at: 'piwnica', effects: [{ text: 't.ogrod.opis' }] },
    );
    const w = loadWorld(b);
    const ids = matchingRules(w, createInitialState(w), { verb: 'zbadaj', object: 'skrzynia', tool: null, target: null })
      .map((r) => r.id);
    expect(ids).toEqual(['w_piwnicy', 'ogolna']);
  });

  it('postać mówi przez efekt say i odsłania nowe wyjście', () => {
    const r = play(action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'dozorca' }));
    expect(r.texts).toEqual([{
      kind: 'speech', key: 't.dozorca.ogrod', text: '— Za szopą jest ogród, ale cicho sza.', speaker: 'dozorca',
      facts: [], narrate: false, voice: false,
    }]);
    expect(buildScope(world, r.state).exits.map((e) => e.id)).toContain('ogrod');
  });
});

describe('zachowania domyślne', () => {
  it('weź: przenośny do ekwipunku, nieruchomy zostaje, postaci nie da się wziąć', () => {
    const r = play(action('otworz', { object: 'skrzynia' }), action('wez', { object: 'klucz' }));
    expect(texts(r)).toEqual(['Bierzesz klucz.']);
    expect(r.state.items['klucz']).toBe('inventory');
    expect(texts(play(action('wez', { object: 'skrzynia' })))).toEqual(['Ani drgnie.']);
    expect(texts(play(action('idz', { direction: 'wyjdz' }), action('wez', { object: 'dozorca' }))))
      .toEqual(['Dozorca by się nie zgodził.']);
  });

  it('weź bez obiektu pyta własnym tekstem czasownika, inne czasowniki ogólnym', () => {
    expect(texts(play(action('wez')))).toEqual(['Co chcesz wziąć?']);
    expect(texts(play(action('otworz')))).toEqual(['Co?']);
  });

  it('odłóż: przedmiot zostaje w lokacji i opis mówi „Leży tu”', () => {
    const r = play(
      action('otworz', { object: 'skrzynia' }), action('wez', { object: 'klucz' }),
      action('idz', { direction: 'wyjdz' }), action('odloz', { object: 'klucz' }), action('patrz'),
    );
    expect(r.state.items['klucz']).toBe('podworze');
    expect(texts(r)).toEqual([
      'Podwórze. Brama jest zamknięta.', 'Przy bramie stoi dozorca.', 'Leży tu: klucz.',
    ]);
    expect(texts(play(action('odloz', { object: 'list' })))).toEqual(['Nie masz tego przy sobie.']);
  });

  it('zbadaj używa wariantu tekstu zależnego od stanu', () => {
    expect(texts(play(action('zbadaj', { object: 'skrzynia' })))).toEqual(['Drewniana skrzynia z wiekiem.']);
    expect(texts(play(action('otworz', { object: 'skrzynia' }), action('zbadaj', { object: 'skrzynia' }))))
      .toEqual(['Otwarta skrzynia.']);
  });

  it('przeczytaj daje cytat albo tekst systemowy', () => {
    const r = play(action('przeczytaj', { object: 'list' }));
    expect(r.texts).toEqual([
      { kind: 'quote', key: 't.list.tresc', text: '„Spotkajmy się o północy.”', facts: [], narrate: false, voice: false },
    ]);
    expect(texts(play(action('przeczytaj', { object: 'skrzynia' })))).toEqual(['Nie ma tu nic do czytania.']);
  });

  it('inwentarz, czekaj, zapytaj rzecz, czasownik z własnym tekstem domyślnym', () => {
    expect(texts(play(action('inwentarz')))).toEqual(['Masz puste kieszenie.']);
    expect(texts(play(action('wez', { object: 'list' }), action('inwentarz')))).toEqual(['Masz przy sobie: list.']);
    expect(texts(play(action('czekaj')))).toEqual(['Mija chwila.']);
    expect(texts(play(action('zapytaj', { object: 'skrzynia' })))).toEqual(['Rzeczy rzadko odpowiadają.']);
    expect(texts(play(action('wlacz', { object: 'skrzynia' })))).toEqual(['Nie ma tu czego włączyć.']);
    expect(texts(play(action('uzyj', { object: 'skrzynia' })))).toEqual(['Nic się nie dzieje.']);
  });

  it('opis lokacji pomija zabrane przedmioty', () => {
    expect(texts(play(action('patrz')))).toEqual([
      'Ciemna piwnica. Pachnie kartoflami.', 'W kącie stoi skrzynia.', 'Na podłodze leży list.',
    ]);
    expect(texts(play(action('wez', { object: 'list' }), action('patrz'))))
      .toEqual(['Ciemna piwnica. Pachnie kartoflami.', 'W kącie stoi skrzynia.']);
  });
});

describe('ruch', () => {
  it('wyjście prowadzi do nowej lokacji z opisem i zapisuje wizytę', () => {
    const r = play(action('idz', { direction: 'wyjdz' }));
    expect(r.moved).toBe(true);
    expect(r.location).toEqual({ id: 'podworze', name: 'Podwórze', scene: 'scenes/podworze.png', ambient: null });
    expect(r.texts.every((t) => t.kind === 'description')).toBe(true);
    expect(r.state.visited).toEqual(['piwnica', 'podworze']);
  });

  it('sam kierunek bez czasownika też jest ruchem', () => {
    expect(play(action(null, { direction: 'wyjdz' })).state.location).toBe('podworze');
  });

  it('zablokowane wyjście daje tekst else, a nieznane wyjście nie istnieje', () => {
    const r = play(action('idz', { direction: 'wyjdz' }), action('idz', { direction: 'brama' }));
    expect(r.state.location).toBe('podworze');
    expect(texts(r)).toEqual(['Brama jest zamknięta na kłódkę.']);
    expect(texts(play(action('idz', { direction: 'wyjdz' }), action('idz', { direction: 'ogrod' }))))
      .toEqual(['Tędy nie przejdziesz.']);
  });

  it('idź bez kierunku pyta dokąd, a idź do miejsca spoza wyjść mówi, że przejścia nie ma', () => {
    expect(texts(play(action('idz')))).toEqual(['Dokąd?']);
    expect(texts(play(action('idz', { object: 'inne' })))).toEqual(['Tędy nie przejdziesz.']);
    expect(texts(play(action('idz', { object: 'list' })))).toEqual(['Tędy nie przejdziesz.']);
  });
});

describe('teksty dla narratora', () => {
  const kinds = (r: TurnResult) => r.texts.map((x) => `${x.kind}:${x.narrate ? 'opowiada' : 'dosłownie'}`);

  it('opis i wynik akcji opowiada narrator, cytat, wypowiedź i komunikat idą dosłownie', () => {
    expect(kinds(play(action('patrz')))).toEqual(['description:opowiada', 'description:opowiada', 'description:opowiada']);
    expect(kinds(play(action('otworz', { object: 'skrzynia' })))).toEqual(['narration:opowiada']);
    expect(kinds(play(action('przeczytaj', { object: 'list' })))).toEqual(['quote:dosłownie']);
    expect(kinds(play(action('idz', { direction: 'wyjdz' }), action('zapytaj', { object: 'dozorca' }))))
      .toEqual(['speech:dosłownie']);
    expect(kinds(play(action('inwentarz')))).toEqual(['system:dosłownie']);
    expect(kinds(play(action('wez')))).toEqual(['system:dosłownie']);
  });

  it('odpowiedzi domyślne silnika są narracją, którą narrator może opowiedzieć', () => {
    expect(kinds(play(action('wez', { object: 'skrzynia' })))).toEqual(['narration:opowiada']);
    expect(kinds(play(action('wlacz', { object: 'skrzynia' })))).toEqual(['narration:opowiada']);
    expect(kinds(play(action('wez', { object: 'inne' })))).toEqual(['narration:opowiada']);
    expect(kinds(play(action('czekaj')))).toEqual(['narration:opowiada']);
  });

  it('fakt obowiązkowy: gracz widzi tekst bez gwiazdek, narrator dostaje listę faktów', () => {
    expect(play(action('otworz', { object: 'skrzynia' })).texts[0]).toMatchObject({
      text: 'Podważasz wieko. W środku błyszczy klucz.', facts: ['klucz'],
    });
    expect(keyFacts('Na podłodze leży **złożona kartka**, obok **341**.')).toEqual(['złożona kartka', '341']);
    expect(stripMarks('leży **złożona kartka**')).toBe('leży złożona kartka');
  });

  it('w lokacji scriptOnly nic nie idzie do narratora, a akcje bez reguły dostają stały tekst lokacji', () => {
    const s = createInitialState(world);
    s.location = 'wzgorze';
    expect(kinds(startGame(world, s))).toEqual(['description:dosłownie']);
    expect(texts(playFrom(s, action('otworz', { object: 'krzyz' })))).toEqual(['Stoisz chwilę w milczeniu.']);
    expect(texts(playFrom(s, action('wlacz', { object: 'krzyz' })))).toEqual(['Stoisz chwilę w milczeniu.']);
    expect(playFrom(s, action('zbadaj', { object: 'krzyz' })).texts[0]).toMatchObject({
      text: 'Drewniany krzyż.', narrate: false,
    });
  });
});

describe('wiedza gracza', () => {
  const hidden = (s: GameState) => hiddenThings(world, s).map((h) => h.id);

  it('ukryte są przedmioty z niespełnionym visibleWhen i lokacje, do których gracz nie zna drogi', () => {
    const start = createInitialState(world);
    expect(hidden(start)).toEqual(['klucz', 'ulica', 'ogrod', 'wzgorze', 'targ']);
    expect(hiddenThings(world, start)[0]).toEqual({ id: 'klucz', kind: 'item', names: ['klucz'] });
  });

  it('przedmiot przestaje być ukryty, gdy się pokaże, a lokacja, gdy widać do niej drogę', () => {
    expect(hidden(play(action('otworz', { object: 'skrzynia' })).state)).toEqual(['ulica', 'ogrod', 'wzgorze', 'targ']);
    // Na podwórzu widać bramę na ulicę (choć zamkniętą), ogród dopiero po rozmowie z dozorcą.
    const yard = play(action('idz', { direction: 'wyjdz' }));
    expect(hidden(yard.state)).toEqual(['klucz', 'ogrod', 'wzgorze', 'targ']);
    expect(hidden(playFrom(yard.state, action('zapytaj', { object: 'dozorca' })).state)).toEqual(['klucz', 'wzgorze', 'targ']);
  });
});
