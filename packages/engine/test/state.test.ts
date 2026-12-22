import { describe, expect, it } from 'vitest';
import {
  addMinutes, cloneState, createInitialState, inventory, isGameTime, loadWorld, WorldError,
} from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

describe('loadWorld', () => {
  it('uzupełnia wartości domyślne', () => {
    const w = loadWorld(fixtureBundle());
    expect(w.items['brama']).toMatchObject({ acc: 'bramę', portable: false, visibleWhen: [], readText: null });
    expect(w.items['klucz']?.acc).toBe('klucz');
    expect(w.locations['ogrod']).toMatchObject({ aliases: [], scene: null, objects: [], npcs: [], scriptOnly: false });
    expect(w.npcs['dozorca']).toMatchObject({ phases: [], facts: [], intents: [], fallbackText: null, memory: 8 });
    expect(w.npcs['listonosz']?.phases[1]).toEqual({ id: 'po_sluzbie', until: null, prompt: 'prompts/listonosz.po_sluzbie.md' });
    expect(w.npcs['listonosz']?.facts[0]).toEqual({ id: 'rejon', text: 't.listonosz.fakt.rejon', revealWhen: [] });
    expect(w.npcs['listonosz']?.intents[0]?.when).toEqual([]);
    expect(w.npcs['listonosz']?.memory).toBe(3);
    expect(w.locations['piwnica']?.exits['wyjdz']).toEqual({ to: 'podworze' });
    expect(w.texts['t.piwnica.opis']).toBe('Ciemna piwnica. Pachnie kartoflami.');
  });

  it('liczy szczegółowość i kolejność reguł', () => {
    const w = loadWorld(fixtureBundle());
    expect(w.rules.map((r) => [r.id, r.specificity, r.order])).toEqual([
      ['otworz_skrzynie', 1, 0], ['otworz_brame', 1, 1], ['wez_list', 1, 2], ['zapytaj_dozorce', 1, 3],
      ['listonosz_o_paczce', 1, 4], ['listonosz_o_zakupach', 2, 5], ['listonosz_o_pogodzie', 2, 6], ['haslo', 1, 7],
      ['burza', 1, 8], ['noc_w_ogrodzie', 1, 9], ['koniec', 1, 10], ['przeczytaj_gazete', 1, 11], ['lampa_do_gazety', 2, 12],
      ['wejdz_do_skrzyni', 1, 13],
    ]);
    expect(w.rules[0]?.verbs).toEqual(['otworz', 'przeszukaj']);
  });

  it('zbiera wszystkie problemy naraz', () => {
    const b = fixtureBundle();
    b.items.push({ id: 'klucz', name: 'drugi klucz', text: 't.klucz.opis' });
    b.npcs.push({ id: 'list', name: 'List', text: 't.list.opis' });
    b.texts.push({ name: 'dubel.md', content: '## t.ulica.opis\nInna ulica.' });
    try {
      loadWorld(b);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(WorldError);
      expect((e as WorldError).problems).toEqual([
        'przedmioty: id klucz występuje dwa razy',
        'id list jest jednocześnie przedmiotem i postacią',
        'dubel.md: klucz t.ulica.opis jest już w innym pliku',
      ]);
    }
  });
});

describe('stan gry', () => {
  it('stan początkowy rozkłada przedmioty i postacie według lokacji', () => {
    const s = createInitialState(loadWorld(fixtureBundle()));
    expect(s).toEqual({
      version: 3,
      location: 'piwnica',
      turn: 0,
      time: '2000-01-01T23:58',
      temperature: null,
      heatRate: 0,
      marks: {},
      counters: {},
      followers: [],
      checkpoint: null,
      flags: {},
      items: {
        skrzynia: 'piwnica', klucz: 'piwnica', list: 'piwnica', moneta: null, brama: 'podworze', krzyz: 'wzgorze', paczka: null,
        lampa: 'targ', gazeta: 'targ',
      },
      npcs: { dozorca: 'podworze', listonosz: 'ulica', handlarz: 'targ' },
      visited: ['piwnica'],
      talk: { with: null, memory: {} },
      money: 0,
      asks: {},
      fired: [],
      hints: {},
      ended: null,
    });
    expect(inventory(s)).toEqual([]);
  });

  it('stan przechodzi przez JSON bez strat, a kopia jest niezależna', () => {
    const s = createInitialState(loadWorld(fixtureBundle()));
    s.items['list'] = 'inventory';
    s.flags['x'] = true;
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    const c = cloneState(s);
    c.items['klucz'] = 'inventory';
    expect(s.items['klucz']).toBe('piwnica');
    expect(inventory(c)).toEqual(['klucz', 'list']);
  });

  it('czas gry przechodzi przez północ i nie zależy od strefy', () => {
    expect(addMinutes('1987-11-28T08:15', 1)).toBe('1987-11-28T08:16');
    expect(addMinutes('1987-12-04T23:58', 5)).toBe('1987-12-05T00:03');
    expect(isGameTime('1987-11-28T08:15')).toBe(true);
    expect(isGameTime('1987-11-28 08:15')).toBe(false);
    expect(isGameTime('1987-13-45T08:15')).toBe(false);
  });
});
