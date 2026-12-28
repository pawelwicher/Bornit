// Prawdziwe dane gry z content/ muszą się wczytać i przejść walidację.
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, buildScope, createInitialState, INVENTORY, loadWorld, startGame, validateWorld, type GameState,
} from '@bornit/engine';
import { readContent } from '@bornit/content';

const world = loadWorld(readContent());

describe('dane gry', () => {
  it('nie mają błędów', () => {
    const errors = validateWorld(world).filter((i) => i.level === 'error');
    expect(errors).toEqual([]);
  });

  it('mają tylko znane ostrzeżenia', () => {
    // Nowe ostrzeżenie trzeba albo naprawić, albo świadomie dopisać tutaj.
    const warnings = validateWorld(world).filter((i) => i.level === 'warning').map((i) => i.message);
    expect(warnings).toEqual([]);
  });

  it('teksty nie mają znaczników, bo idą na ekran dosłownie', () => {
    expect(Object.entries(world.texts).filter(([, text]) => /[*_`]{2}|<!--|-->/.test(text)).map(([key]) => key)).toEqual([]);
  });

  it('gra zaczyna się w garażu 117 w sobotę o 8:15', () => {
    const s = createInitialState(world);
    const start = startGame(world, s);
    expect(start.location).toEqual({ id: 'garaz_117', name: 'Garaż 117', scene: 'scenes/garaz_117_kartka.png', ambient: 'garaz' });
    expect(start.hud.time).toBe('1987-11-28T08:15');
    expect(start.texts[0]?.text).toMatch(/^Twój warsztat\./);
  });

  it('plan pracowni jest ukryty, a garaż 341 i giełda nieznane na starcie', () => {
    const s = createInitialState(world);
    s.location = 'garaz_341';
    expect(buildScope(world, s).visible.map((o) => o.id)).not.toContain('plan_pracowni');
    s.location = 'aleja_przed_117';
    // Z alei widać miejsca w mieście, które zna każdy w Lubinie, ale nie te, o których gracz jeszcze nie wie.
    expect(buildScope(world, s).exits.map((e) => e.id)).toEqual(['wejdz', 'rynek', 'park_jesionowy', 'wzgorze_zamkowe']);
  });
});

describe('silnik poprawia role pomylone przez parser (przypadki z gry w terminalu)', () => {
  const at = (location: string, held: string[], flags: string[] = []): GameState => {
    const s = createInitialState(world);
    s.location = location;
    s.visited.push(location);
    s.money = 3500;
    for (const id of held) s.items[id] = INVENTORY;
    for (const f of flags) s.flags[f] = true;
    return s;
  };

  it('„sprzedaj interfejs Zenkowi”: postać w object, interfejs w tool', () => {
    const r = applyCommand(world, at('gielda', ['interfejs_joysticka'], ['zna_gielde']),
      action('sprzedaj', { object: 'zenek', tool: 'interfejs_joysticka', target: 'zenek' }));
    expect(r.command).toMatchObject({ verb: 'sprzedaj', object: 'interfejs_joysticka', tool: null, target: 'zenek' });
    expect(r.events).toContain('sprzedaj:interfejs_joysticka:3000');
  });

  it('„wpisz na terminalu: kim jesteś”: pisanie do BORNIT-a to rozmowa, a „wpisz kod” przy drzwiach zostaje', () => {
    const lab = at('laboratorium', [], ['tapniecie', 'pracownia_otwarta', 'bornit_przywital']);
    const r = applyCommand(world, lab, action('wpisz', { object: 'terminal', value: 'kim jesteś' }));
    expect(r.command).toMatchObject({ verb: 'zapytaj', object: 'terminal', value: 'kim jesteś' });
    expect(r.state.talk.with).toBe('terminal');
    expect(r.texts.map((t) => [t.key, t.speaker, t.voice])).toEqual([['t.terminal.namawia', 'terminal', true]]);
    const door = applyCommand(world, at('przed_pracownia', [], ['tapniecie']), action('wpisz', { value: '12345678' }));
    expect(door.command).toMatchObject({ verb: 'wpisz', object: null });
    expect(door.texts.map((t) => t.key)).toEqual(['t.zamek_szyfrowy.zly_kod']);
  });

  it('K.: najpierw prawda dosłownie, potem tematy (procedura, wyjście), po decyzji swobodna rozmowa', () => {
    const freed = at('laboratorium', [], ['tapniecie', 'pracownia_otwarta', 'k_uwolniony', 'maska_opadla', 'drzwi_komory_otwarte']);
    freed.npcs['k'] = 'laboratorium';
    freed.followers = ['k'];
    const ask = (topic?: string) => action('zapytaj', { object: 'k', ...(topic ? { topic } : {}) });
    const truth = applyCommand(world, freed, ask('procedura'));
    expect(truth.texts.map((t) => [t.key, t.voice])).toEqual([['t.k.prawda', false]]);
    expect(truth.state.flags['zna_procedure']).toBeUndefined();
    const procedure = applyCommand(world, truth.state, ask('procedura'));
    expect(procedure.texts.map((t) => [t.key, t.voice])).toEqual([['t.k.procedura', false]]);
    expect(procedure.state.flags['zna_procedure']).toBe(true);
    const exit = applyCommand(world, procedure.state, ask('wyjscie'));
    expect(exit.texts.map((t) => t.key)).toEqual(['t.k.wyjscie']);
    expect(exit.state.flags['k_mowil_o_wyjsciu']).toBe(true);
    const free = applyCommand(world, exit.state, ask());
    expect(free.texts.map((t) => [t.key, t.voice])).toEqual([['t.k.decyzja', true]]);
    exit.state.flags['bornit_wolny'] = true;
    exit.state.fired.push('k_o_modemie'); // K. już zareagował na płytkę w slocie
    const late = applyCommand(world, exit.state, ask('procedura'));
    expect(late.texts.map((t) => [t.key, t.voice])).toEqual([['t.k.po_wolnym', true]]);
  });

  it('„kupuję kamień”: postać w object, kamień w target, kartka w tool', () => {
    const r = applyCommand(world, at('gielda', ['kartka_od_k'], ['zna_gielde']),
      action('kup', { object: 'zenek', tool: 'kartka_od_k', target: 'bornit' }));
    expect(r.command).toMatchObject({ verb: 'kup', object: 'bornit', tool: null, target: 'zenek' });
    expect(r.state.asks['bornit']).toBe(3000);
  });

  it('„włóż baterie do latarki”: latarka w object, baterie w tool', () => {
    const r = applyCommand(world, at('gielda', ['latarka', 'baterie'], ['zna_gielde']),
      action('wloz', { object: 'latarka', tool: 'baterie', target: 'bornit' }));
    expect(r.command).toMatchObject({ verb: 'wloz', object: 'baterie', tool: null, target: 'latarka' });
    expect(r.state.flags['latarka_z_bateriami']).toBe(true);
  });

  it('„wsadź baterie w latarkę” i „włóż baterie do latarki” w innych układach', () => {
    const s = at('gielda', ['latarka', 'baterie'], ['zna_gielde']);
    for (const roles of [
      { object: 'baterie', tool: 'latarka', target: 'latarka' },
      { object: 'latarka', target: 'baterie' },
      { object: 'latarka', tool: 'baterie' },
    ]) {
      const r = applyCommand(world, s, action('wloz', roles));
      expect(r.command).toMatchObject({ object: 'baterie', tool: null, target: 'latarka' });
    }
  });

  it('wartość z nazwą rzeczy nie przeszkadza w pokazaniu, ale inne słowa to rozmowa', () => {
    const friday = at('biuro_notarialne', ['kartka_ze_schowka'], ['zna_notariusza', 'zna_haslo']);
    friday.time = '1987-12-04T08:30';
    const shown = applyCommand(world, friday, action('powiedz', { object: 'notariusz', tool: 'kartka_ze_schowka', value: 'kartka ze schowka' }));
    expect(shown.command).toMatchObject({ verb: 'daj', object: 'kartka_ze_schowka', value: null });
    const said = applyCommand(world, friday, action('powiedz', { object: 'notariusz', tool: 'kartka_ze_schowka', value: 'chalkozyn' }));
    expect(said.command).toMatchObject({ verb: 'powiedz', object: 'notariusz', value: 'chalkozyn' });
    expect(said.state.items['list_k']).toBe(INVENTORY);
  });

  it('parser dostaje informację, kto co sprzedaje (bez cen)', () => {
    const scope = buildScope(world, at('gielda', [], ['zna_gielde']));
    expect(scope.visible.find((o) => o.id === 'bornit')?.seller).toEqual({ id: 'zenek', name: 'Zenek' });
    expect(scope.visible.find((o) => o.id === 'baterie')?.seller).toEqual({ id: 'stragan', name: 'stragan z drobiazgami' });
    expect(scope.visible.find((o) => o.id === 'stoisko_zenka')?.seller).toBeUndefined();
  });

  it('„daj notariuszowi kartkę” i „pokaż notariuszowi kartkę” (jako powiedz z kartką w tool)', () => {
    const friday = at('biuro_notarialne', ['kartka_ze_schowka'], ['zna_notariusza', 'zna_haslo']);
    friday.time = '1987-12-04T08:30';
    for (const verb of ['daj', 'powiedz']) {
      const r = applyCommand(world, friday, action(verb, { object: 'notariusz', tool: 'kartka_ze_schowka', target: 'notariusz' }));
      expect(r.command).toMatchObject({ verb: 'daj', object: 'kartka_ze_schowka', tool: null, target: 'notariusz' });
      expect(r.state.items['list_k']).toBe(INVENTORY);
    }
  });
});

describe('intro', () => {
  it('nie zdradza pracowni, BORNIT-a ani roku 1982', () => {
    // Intro stoi przed grą: gracz nie może się z niego dowiedzieć, dokąd zmierza fabuła.
    const texts = world.game.opening.pages.map((p) => world.texts[p.text] ?? '');
    expect(texts).toHaveLength(3);
    for (const t of texts) expect(t).not.toMatch(/pracowni|bornit|1982|zbrodni|modem/i);
  });
});

describe('dedykacja', () => {
  // Zatwierdzona przez Pawła słowo w słowo 23 grudnia 2026. Zmiana tekstu wymaga nowego zatwierdzenia,
  // a dopiero potem zmiany tutaj.
  it('ma dokładnie zatwierdzony tekst', () => {
    expect(world.texts['t.plansza.dedykacja']).toBe([
      'Pamięci ofiar zbrodni lubińskiej',
      '31 sierpnia 1982 roku, w drugą rocznicę Porozumień Sierpniowych, ZOMO i milicja otworzyły ogień do pokojowej manifestacji w Lubinie.',
      'Zginęli Michał Adamowicz, Andrzej Trajkowski i Mieczysław Poźniak. Kilkadziesiąt osób zostało rannych.',
      'Tego dnia mieszkańcy układali na rynku krzyż z kwiatów.',
      'Winnych prawomocnie skazano dopiero w 2007 roku.',
      'Pracownia nr 7 i BORNIT są zmyślone. Ta zbrodnia wydarzyła się naprawdę.',
    ].join('\n'));
  });
});
