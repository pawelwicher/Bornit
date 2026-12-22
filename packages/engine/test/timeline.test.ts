// Mechanika aktu II w silniku: znaczniki tur, temperatura, liczniki, punkty zapisu i postać,
// która idzie z graczem. Świat testowy to atrapa z fixtures/world.ts z dopisaną małą kopalnią:
// sztolnia z aparatem, chodnik, w którym przychodzi tąpnięcie, i zadymiona komora z górnikiem.
import { describe, expect, it } from 'vitest';
import {
  action, applyCommand, applyTalk, checkCondition, createInitialState, heatDisplay, loadWorld, validateWorld,
  type Command, type ContentBundle, type GameState, type TurnResult,
} from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

const MINE_TEXTS = `
## t.sztolnia.opis
Sztolnia przy windzie.

## t.chodnik.opis
Chodnik z rurami.

## t.chodnik.wstrzas
Ziemia drży. Za tobą sypie się strop.

## t.komora.opis
Komora pełna dymu.

## t.aparat.opis
Aparat do oddychania.

## t.aparat.zalozony
Zakładasz aparat.

## t.wentylator.opis
Wentylator.

## t.wentylator.dziala
Wentylator rusza.

## t.gornik.opis
Górnik w kasku.

## t.gornik.idzie
— Idę z tobą.

## t.gornik.zostaje
— Zostanę tutaj.

## t.kop.telefon
Dzwoni telefon.

## t.kop.goraco
Pot zalewa ci oczy.

## t.kop.omdlenie
Mdlejesz.

## t.kop.kapie
Z sufitu kapie woda.

## t.kop.dusisz_sie
Dusisz się i wycofujesz.

## t.telefon.opis
Telefon kopalniany.

## t.dyspozytor.opis
Głos dyspozytora.

## t.dyspozytor.slucham
— Dyspozytor, słucham.

## t.glos.opis
Inny głos.

## t.glos.mowi
— Tu nie dyspozytor.

## t.nadszybie.opis
Nadszybie o świcie.
`;

function mineBundle(): ContentBundle {
  const b = fixtureBundle();
  b.game.start = { location: 'sztolnia', time: '1987-12-04T22:40' };
  b.game.heatLevels = { warm: 33, hot: 35 };
  b.locations.push(
    {
      id: 'sztolnia', name: 'Sztolnia', text: 't.sztolnia.opis', exits: { chodnik: 'chodnik', gora: 'nadszybie' },
      objects: ['aparat', 'telefon'],
    },
    // Wyjście na powierzchnię wyłącza temperaturę.
    { id: 'nadszybie', name: 'Nadszybie', text: 't.nadszybie.opis', onEnter: [{ effects: [{ heat: { set: null } }] }] },
    {
      id: 'chodnik', name: 'Chodnik', text: 't.chodnik.opis', exits: { sztolnia: 'sztolnia', komora: 'komora' },
      objects: ['wentylator'],
      onEnter: [{
        when: ['!flag:tapniecie'],
        effects: [
          { setFlag: 'tapniecie' }, { mark: 'tapniecie' }, { heat: { set: 31, perTurn: 1 } },
          { checkpoint: 'po_tapnieciu' }, { text: 't.chodnik.wstrzas' },
        ],
      }],
    },
    { id: 'komora', name: 'Komora', text: 't.komora.opis', exits: { chodnik: 'chodnik' }, npcs: ['gornik'] },
  );
  b.items.push(
    { id: 'aparat', name: 'aparat', portable: true, text: 't.aparat.opis' },
    { id: 'wentylator', name: 'wentylator', text: 't.wentylator.opis' },
    { id: 'telefon', name: 'telefon', text: 't.telefon.opis' },
  );
  b.npcs.push(
    { id: 'gornik', name: 'górnik', acc: 'górnika', text: 't.gornik.opis' },
    // Postacie przez telefon: nie stoją w żadnej lokacji.
    { id: 'dyspozytor', name: 'dyspozytor', acc: 'dyspozytora', text: 't.dyspozytor.opis', phone: true },
    { id: 'glos', name: 'głos', text: 't.glos.opis', phone: true },
  );
  b.rules.push(
    { id: 'zaloz_aparat', verb: 'uzyj', object: 'aparat', effects: [{ counter: { id: 'powietrze', set: 3 } }, { text: 't.aparat.zalozony' }] },
    { id: 'wentylacja', verb: 'wlacz', object: 'wentylator', effects: [{ heat: { perTurn: -1 } }, { text: 't.wentylator.dziala' }] },
    { id: 'gornik_idzie', verb: 'zapytaj', object: 'gornik', effects: [{ follow: 'gornik' }, { say: { npc: 'gornik', text: 't.gornik.idzie' } }] },
    { id: 'gornik_zostaje', verb: 'powiedz', object: 'gornik', effects: [{ unfollow: 'gornik' }, { say: { npc: 'gornik', text: 't.gornik.zostaje' } }] },
    { id: 'dzwon', verb: 'wlacz', object: 'telefon', effects: [{ startTalk: 'dyspozytor' }, { say: { npc: 'dyspozytor', text: 't.dyspozytor.slucham' } }] },
    { id: 'dzwon_inaczej', verb: 'uzyj', object: 'telefon', effects: [{ startTalk: 'glos' }, { say: { npc: 'glos', text: 't.glos.mowi' } }] },
  );
  b.events = [
    ...(b.events ?? []),
    { id: 'telefon', when: ['since:tapniecie>=3'], effects: [{ text: 't.kop.telefon' }] },
    { id: 'goraco', when: ['temp>=33'], effects: [{ text: 't.kop.goraco' }] },
    { id: 'omdlenie', when: ['temp>=35'], effects: [{ card: 't.kop.omdlenie' }, { restore: true }] },
    // Po omdleniu (powrót do chodnika) to zdarzenie nie może już zadziałać w tej samej turze.
    { id: 'kapie', when: ['at:chodnik', 'flag:tapniecie'], effects: [{ text: 't.kop.kapie' }], repeat: true },
    { id: 'dym', when: ['at:komora'], effects: [{ counter: { id: 'powietrze', add: -1 } }], repeat: true },
    {
      id: 'bez_powietrza', when: ['at:komora', 'count:powietrze<1'],
      effects: [{ text: 't.kop.dusisz_sie' }, { goto: 'chodnik' }], repeat: true,
    },
  ];
  const postman = b.npcs.find((n) => n.id === 'listonosz')!;
  postman.intents!.push(
    { id: 'zapisz', description: 'zapisuje grę', effects: [{ checkpoint: 'u_listonosza' }] },
    { id: 'cofnij', description: 'cofa grę', effects: [{ restore: true }] },
  );
  b.texts.push({ name: 'kopalnia.md', content: MINE_TEXTS });
  return b;
}

const world = loadWorld(mineBundle());
const go = (direction: string) => action('idz', { direction });
const wait = action('czekaj');
const texts = (r: TurnResult) => r.texts.map((t) => t.text);
/** Odpowiedź na „czekaj” z atrapy (t.sys.czekaj). */
const WAIT = 'Mija chwila.';

function play(start: GameState, ...cmds: Command[]): TurnResult[] {
  const out: TurnResult[] = [];
  let state = start;
  for (const c of cmds) {
    const r = applyCommand(world, state, c);
    out.push(r);
    state = r.state;
  }
  return out;
}
const last = (rs: TurnResult[]): TurnResult => rs.at(-1)!;

/** Gracz w chodniku po tąpnięciu, z powietrzem w aparacie i bez upału, który by tu tylko przeszkadzał. */
function afterQuake(): GameState {
  const s = createInitialState(world);
  s.location = 'chodnik';
  s.visited.push('chodnik');
  s.flags['tapniecie'] = true;
  s.counters['powietrze'] = 9;
  return s;
}

describe('kopalnia testowa', () => {
  it('przechodzi walidację bez błędów', () => {
    expect(validateWorld(world).filter((i) => i.level === 'error')).toEqual([]);
  });
});

describe('warunki aktu II', () => {
  const s = createInitialState(world);
  s.turn = 40;
  s.marks['tapniecie'] = 10;
  s.temperature = 36.5;
  s.counters['powietrze'] = 2;

  it.each([
    ['since:tapniecie>=30', true], ['since:tapniecie>=31', false], ['since:tapniecie<31', true], ['since:tapniecie<30', false],
    ['since:wstrzas>=0', false], ['since:wstrzas<1000', false],
    ['temp>=36.5', true], ['temp>=37', false], ['temp<37', true], ['temp<36', false],
    ['count:powietrze>=2', true], ['count:powietrze<2', false], ['count:inny<1', true], ['count:inny>=1', false],
  ])('%s → %s', (cond, expected) => {
    expect(checkCondition(world, s, cond)).toBe(expected);
  });

  it('bez temperatury (akt I) warunki temp są fałszywe', () => {
    const cold = createInitialState(world);
    expect(checkCondition(world, cold, 'temp>=0')).toBe(false);
    expect(checkCondition(world, cold, 'temp<100')).toBe(false);
  });

  it('zły zapis to błąd danych', () => {
    expect(() => checkCondition(world, s, 'since:tapniecie>=dużo')).toThrow(/Zły warunek/);
    expect(() => checkCondition(world, s, 'temp>=gorąco')).toThrow(/Zły warunek/);
    expect(() => checkCondition(world, s, 'count:Aparat>=1')).toThrow(/Zły warunek/);
  });
});

describe('tąpnięcie, temperatura i zdarzenia czasowe', () => {
  it('przed tąpnięciem nie ma temperatury ani HUD-u z temperaturą', () => {
    const r = applyCommand(world, createInitialState(world), wait);
    expect(r.state.temperature).toBeNull();
    expect(r.hud.heat).toBeNull();
  });

  it('tąpnięcie ustawia znacznik, temperaturę i punkt zapisu; temperatura rośnie co turę', () => {
    const [enter, w1, w2] = play(createInitialState(world), go('chodnik'), wait, wait);
    expect(texts(enter!)).toContain('Ziemia drży. Za tobą sypie się strop.');
    expect(enter!.state.marks).toEqual({ tapniecie: 0 });
    // W turze tąpnięcia temperatura jest taka, jak ustawiono; rośnie od następnej tury.
    expect(enter!.state.temperature).toBe(31);
    expect(enter!.hud.heat).toEqual({ celsius: 31, level: 'normal' });
    expect(enter!.events).toContain('zapis:po_tapnieciu');
    expect(enter!.state.checkpoint?.id).toBe('po_tapnieciu');
    // Punkt zapisu to stan po tej turze, bez poprzedniego punktu zapisu w środku.
    expect(enter!.state.checkpoint?.state).toMatchObject({ location: 'chodnik', turn: 1, temperature: 31 });
    expect(enter!.state.checkpoint?.state).not.toHaveProperty('checkpoint');
    expect(w1!.state.temperature).toBe(32);
    // Trzecia tura od znacznika: telefon. 33°C: pierwszy próg.
    expect(texts(w2!)).toEqual(expect.arrayContaining(['Dzwoni telefon.', 'Pot zalewa ci oczy.']));
    expect(w2!.hud.heat).toEqual({ celsius: 33, level: 'warm' });
  });

  it('ułamkowy przyrost nie zbiera błędów zaokrągleń, a HUD pokazuje pełne stopnie', () => {
    const s = createInitialState(world);
    s.temperature = 28;
    s.heatRate = 0.15;
    const rs = play(s, ...Array.from({ length: 20 }, () => wait));
    expect(last(rs).state.temperature).toBe(31);
    expect(rs[9]!.state.temperature).toBe(29.5);
    expect(rs[9]!.hud.heat).toEqual({ celsius: 29, level: 'normal' });
  });

  it('wentylacja zmienia samo tempo, temperatura zostaje', () => {
    const [, vent, after] = play(createInitialState(world), go('chodnik'), action('wlacz', { object: 'wentylator' }), wait);
    expect(texts(vent!)).toContain('Wentylator rusza.');
    expect(vent!.state.heatRate).toBe(-1);
    expect(vent!.state.temperature).toBe(30);
    expect(after!.state.temperature).toBe(29);
  });

  it('omdlenie wraca do punktu zapisu: plansza, opis miejsca, a reszta tury przepada', () => {
    const rs = play(createInitialState(world), go('chodnik'), wait, wait, wait, wait);
    const faint = last(rs);
    // „Z sufitu kapie woda” stoi w zdarzeniach za omdleniem, więc w tej turze już nie pada.
    expect(faint.texts.map((t) => [t.kind, t.text])).toEqual([
      ['narration', WAIT], ['card', 'Mdlejesz.'], ['description', 'Chodnik z rurami.'],
    ]);
    expect(faint.events).toContain('powrot:po_tapnieciu');
    // Stan jak po turze z tąpnięciem: tura, temperatura i zdarzenia, które jeszcze się nie wydarzyły.
    expect(faint.state).toMatchObject({ location: 'chodnik', turn: 1, temperature: 31, fired: [] });
    expect(faint.state.checkpoint?.id).toBe('po_tapnieciu');
    expect(faint.hud.heat).toEqual({ celsius: 31, level: 'normal' });
    // Gra toczy się dalej od punktu zapisu, a telefon zadzwoni jeszcze raz.
    const again = play(faint.state, wait, wait);
    expect(again[0]!.state).toMatchObject({ turn: 2, temperature: 32 });
    expect(texts(again[1]!)).toContain('Dzwoni telefon.');
  });

  it('bez punktu zapisu powrót nic nie zmienia, a tura toczy się dalej', () => {
    const s = createInitialState(world);
    s.temperature = 35;
    const r = applyCommand(world, s, wait);
    expect(texts(r)).toContain('Mdlejesz.');
    expect(r.events).toContain('powrot:-');
    expect(r.state.turn).toBe(1);
    expect(r.state.fired).toContain('omdlenie');
  });
});

describe('liczniki', () => {
  it('aparat daje zapas powietrza, a bez niego dym wypycha gracza z komory', () => {
    const rs = play(createInitialState(world), action('uzyj', { object: 'aparat' }), go('chodnik'), go('komora'), wait, wait);
    expect(rs[0]!.state.counters).toEqual({ powietrze: 3 });
    expect(rs[2]!.state).toMatchObject({ location: 'komora', counters: { powietrze: 2 } });
    expect(rs[3]!.state.counters).toEqual({ powietrze: 1 });
    const out = rs[4]!;
    expect(out.state.location).toBe('chodnik');
    expect(out.state.counters).toEqual({ powietrze: 0 });
    expect(texts(out)).toEqual(expect.arrayContaining(['Dusisz się i wycofujesz.', 'Chodnik z rurami.']));
  });

  it('bez aparatu dym wypycha od razu', () => {
    const [, r] = play(createInitialState(world), go('chodnik'), go('komora'));
    expect(r!.state.location).toBe('chodnik');
    expect(texts(r!)).toContain('Komora pełna dymu.');
    expect(texts(r!)).toContain('Dusisz się i wycofujesz.');
  });
});

describe('postać idzie z graczem', () => {
  const ask = action('zapytaj', { object: 'gornik' });

  it('przechodzi z graczem do każdej lokacji, a rozmowa z nią trwa', () => {
    const rs = play(afterQuake(), go('komora'), ask, go('chodnik'));
    expect(rs[1]!.state.followers).toEqual(['gornik']);
    expect(rs[1]!.events).toContain('idzie_z_toba:gornik');
    const moved = rs[2]!.state;
    expect(moved.npcs['gornik']).toBe('chodnik');
    expect(moved.talk.with).toBe('gornik');
    expect(texts(rs[2]!)).toContain('Chodnik z rurami.');
  });

  it('unfollow zostawia postać na miejscu, a rozmowa kończy się przy wyjściu', () => {
    const rs = play(afterQuake(), go('komora'), ask, go('chodnik'), action('powiedz', { object: 'gornik' }), go('sztolnia'));
    expect(rs[3]!.state.followers).toEqual([]);
    expect(rs[3]!.events).toContain('idzie_z_toba:-gornik');
    expect(last(rs).state.npcs['gornik']).toBe('chodnik');
    expect(last(rs).state.talk.with).toBeNull();
  });
});

describe('punkty zapisu w akcjach postaci', () => {
  const said = { npc: 'listonosz', player: 'zapisz', said: 'Zapisane.' };

  it('akcja postaci może ustawić punkt zapisu; wymiana trafia do pamięci', () => {
    const s = createInitialState(world);
    const r = applyTalk(world, s, { ...said, intent: 'zapisz' });
    expect(r.state.checkpoint?.id).toBe('u_listonosza');
    expect(r.state.talk.memory['listonosz']).toHaveLength(1);
    // W punkcie zapisu jest już ta wymiana? Nie: pamięć dochodzi po punkcie zapisu, jak po turze.
    expect(r.state.checkpoint?.state.talk.memory['listonosz']).toBeUndefined();
  });

  it('po powrocie do punktu zapisu wymiany z tej tury nie ma w pamięci', () => {
    const s = createInitialState(world);
    const saved = applyTalk(world, s, { ...said, intent: 'zapisz' }).state;
    saved.flags['zna_paczke'] = true;
    const back = applyTalk(world, saved, { ...said, intent: 'cofnij' });
    expect(back.state.flags['zna_paczke']).toBeUndefined();
    expect(back.state.talk.memory['listonosz']).toBeUndefined();
  });
});

describe('postać przez telefon', () => {
  const call = action('wlacz', { object: 'telefon' });

  it('staje przy graczu, gdy zaczyna się rozmowa, i znika z odłożoną słuchawką albo przy wyjściu', () => {
    const start = createInitialState(world);
    expect(start.npcs['dyspozytor']).toBeNull();
    const rs = play(start, call, action('powiedz'), go('chodnik'));
    expect(rs[0]!.state.npcs['dyspozytor']).toBe('sztolnia');
    expect(rs[0]!.state.talk.with).toBe('dyspozytor');
    expect(texts(rs[0]!)).toEqual(['— Dyspozytor, słucham.']);
    // „Powiedz” bez obiektu idzie do rozmówcy przez telefon (bez reguły i bez głosu Bielika: wzrusza ramionami).
    expect(texts(rs[1]!)).toEqual(['Dyspozytor wzrusza ramionami.']);
    expect(last(rs).state.npcs['dyspozytor']).toBeNull();
    expect(last(rs).state.talk.with).toBeNull();
  });

  it('nowa rozmowa odkłada poprzednią słuchawkę', () => {
    const rs = play(createInitialState(world), call, action('uzyj', { object: 'telefon' }));
    expect(last(rs).state.npcs['dyspozytor']).toBeNull();
    expect(last(rs).state.npcs['glos']).toBe('sztolnia');
    expect(last(rs).events).toEqual(expect.arrayContaining(['rozmowa:-dyspozytor', 'rozmowa:glos']));
  });

  it('postać przez telefon w lokacji to błąd danych', () => {
    const b = mineBundle();
    b.locations.find((l) => l.id === 'sztolnia')!.npcs = ['dyspozytor'];
    expect(validateWorld(loadWorld(b))).toContainEqual(expect.objectContaining({
      level: 'error', where: 'lokacja sztolnia', message: 'postać dyspozytor mówi przez telefon, więc nie stoi w żadnej lokacji',
    }));
  });
});

describe('wyjście na powierzchnię', () => {
  it('heat z set: null wyłącza temperaturę: znika z HUD-u i już nie rośnie', () => {
    const rs = play(createInitialState(world), go('chodnik'), go('sztolnia'), go('gora'), wait);
    expect(rs[1]!.hud.heat).not.toBeNull();
    expect(rs[2]!.state.temperature).toBeNull();
    expect(rs[2]!.state.heatRate).toBe(0);
    expect(rs[2]!.hud.heat).toBeNull();
    expect(last(rs).state.temperature).toBeNull();
  });
});

describe('HUD', () => {
  it('poziom temperatury z progów w game.json', () => {
    const s = createInitialState(world);
    const at = (t: number) => { s.temperature = t; return heatDisplay(world, s); };
    expect(at(32.9)).toEqual({ celsius: 32, level: 'normal' });
    expect(at(33)).toEqual({ celsius: 33, level: 'warm' });
    expect(at(35.4)).toEqual({ celsius: 35, level: 'hot' });
  });
});
