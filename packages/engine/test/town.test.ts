// Mechanika aktu I w silniku: pieniądze, czas, droga po mieście, wejście do lokacji, handel,
// tematy rozmowy, wartość z polecenia (hasło), zdarzenia po turze i plansze.
import { describe, expect, it } from 'vitest';
import {
  action, amountsIn, applyCommand, ASK_PRICE, buildScope, checkCondition, createInitialState, currentAsk, fillPrices, haggle, hiddenThings, INVENTORY,
  isTimeSpec, knownLocations, laterTime, loadWorld, normalizeValue, parseAmount, tradePrices,
  type Command, type GameState, type TurnResult,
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

/** Gracz w podanej lokacji, która jest już odwiedzona, z flagami. */
function standingAt(location: string, ...flags: string[]): GameState {
  const s = createInitialState(world);
  s.location = location;
  s.visited.push(location);
  for (const f of flags) s.flags[f] = true;
  return s;
}

describe('warunki: pieniądze, czas i wartość', () => {
  const s = createInitialState(world);
  s.money = 300;
  s.time = '2000-01-02T07:30';

  it.each([
    ['money>=300', true], ['money>=301', false], ['money<301', true], ['money<300', false],
    ['time>=07:30', true], ['time<07:30', false], ['time>=08:00', false], ['time<08:00', true],
    ['time>=2000-01-02T07:00', true], ['time>=2000-01-03T00:00', false], ['time<2000-01-02T07:31', true],
  ])('%s → %s', (cond, expected) => {
    expect(checkCondition(world, s, cond)).toBe(expected);
  });

  it('value= porównuje bez wielkości liter, spacji i znaków przestankowych', () => {
    expect(normalizeValue('Sezamie, otwórz się!')).toBe('sezamieotwórzsię');
    expect(checkCondition(world, s, 'value=Sezamie, otwórz się', { value: '  sezamie otwórz SIĘ!' })).toBe(true);
    expect(checkCondition(world, s, 'value=Sezamie, otwórz się', { value: 'sezam' })).toBe(false);
    expect(checkCondition(world, s, 'value=Sezamie, otwórz się')).toBe(false);
  });

  it('value= z kreską przyjmuje każdą z wartości', () => {
    const cond = 'value=20031963|20 marca 1963';
    expect(checkCondition(world, s, cond, { value: '20.03.1963' })).toBe(true);
    expect(checkCondition(world, s, cond, { value: '20 Marca 1963' })).toBe(true);
    expect(checkCondition(world, s, cond, { value: '1963' })).toBe(false);
    expect(() => checkCondition(world, s, 'value=abc|')).toThrow(/Zły warunek/);
  });

  it('zły zapis kwoty albo godziny to błąd danych', () => {
    expect(() => checkCondition(world, s, 'money>=dużo')).toThrow(/Zły warunek/);
    expect(() => checkCondition(world, s, 'time>=25:00')).toThrow(/Zły warunek/);
  });

  it('zegar ustawia się tylko do przodu: sama godzina znaczy ten sam dzień', () => {
    expect(laterTime('2000-01-01T23:58', '12:00')).toBe('2000-01-01T23:58');
    expect(laterTime('2000-01-02T00:13', '08:00')).toBe('2000-01-02T08:00');
    expect(laterTime('2000-01-01T23:58', '2000-01-03T06:00')).toBe('2000-01-03T06:00');
    expect([isTimeSpec('16:00'), isTimeSpec('1987-11-28T16:00'), isTimeSpec('jutro'), isTimeSpec('24:00')])
      .toEqual([true, true, false, false]);
  });
});

describe('droga po mieście', () => {
  it('zwykłe wyjście z minutami: droga zastępuje minutę tury', () => {
    const r = playFrom(standingAt('ulica', 'brama_otwarta'), go('rynek'));
    expect(r.state.location).toBe('rynek');
    expect(r.state.time).toBe('2000-01-02T00:03');
    expect(r.state.turn).toBe(1);
    expect(texts(r)).toEqual(['Rynek z ratuszem.']);
  });

  it('miejsca w mieście łączą się same, a nieznane miejsce nie ma wyjścia', () => {
    const s = standingAt('rynek', 'brama_otwarta');
    expect(buildScope(world, s).exits.map((e) => [e.id, e.to, e.name])).toEqual([['ulica', 'ulica', 'Ulica']]);
    s.flags['zna_targ'] = true;
    expect(buildScope(world, s).exits.map((e) => [e.id, e.to, e.name])).toEqual([
      ['ulica', 'ulica', 'Ulica'], ['targ', 'targ', 'Targ'],
    ]);
    expect(world.locations['targ']?.exits['rynek']).toMatchObject({ to: 'rynek', minutes: 10, travel: true });
  });

  it('wejście do lokacji: zegar skacze do 8:00 przed opisem, ale tylko do przodu', () => {
    const first = playFrom(standingAt('rynek', 'zna_targ'), go('targ'));
    expect(first.state.time).toBe('2000-01-02T08:00');
    expect(texts(first).slice(0, 4)).toEqual([
      'Czekasz do rana, aż rozłożą stragany.', '— Czym mogę służyć?', 'Targ pod blaszanymi daszkami.',
      'Za straganem stoi handlarz.',
    ]);
    expect(first.state.talk.with).toBe('handlarz'); // efekt startTalk przy wejściu
    const again = playFrom(first.state, go('rynek'), go('targ'));
    expect(again.state.time).toBe('2000-01-02T08:25');
    expect(texts(again)[1]).toBe('Targ pod blaszanymi daszkami.');
  });

  it('oneWay: do miejsca dojdzie się z miasta, ale z niego nie ma dróg po mieście', () => {
    const b = fixtureBundle();
    b.locations.find((l) => l.id === 'targ')!.travel!.oneWay = true;
    const w = loadWorld(b);
    expect(Object.keys(w.locations['targ']!.exits)).toEqual([]);
    expect(w.locations['rynek']!.exits['targ']).toMatchObject({ to: 'targ', travel: true });
  });

  it('znane miejsce może być zamknięte: wtedy pada tekst z travel.else', () => {
    const r = playFrom(standingAt('rynek', 'zna_targ'), action('czekaj'), go('targ'));
    expect(texts(r)).toEqual(['W taką burzę nikt nie handluje.']);
    expect(r.state.location).toBe('rynek');
    expect(r.events).toContain('zablokowane:targ');
  });

  it('miejsca w mieście gracz zna z nazwy, razem z widocznymi drogami z nich', () => {
    const start = createInitialState(world);
    expect([...knownLocations(world, start)]).toEqual(['piwnica', 'rynek', 'podworze']);
    start.flags['zna_targ'] = true;
    expect(knownLocations(world, start).has('targ')).toBe(true);
    expect(hiddenThings(world, start).map((h) => h.id)).toEqual(['klucz', 'ulica', 'ogrod', 'wzgorze']);
    start.flags['brama_otwarta'] = true; // z rynku widać teraz drogę na ulicę
    expect(knownLocations(world, start).has('ulica')).toBe(true);
  });

  it('knownWhen lokacji: gracz zna miejsce z nazwy, choć nie widzi do niego drogi', () => {
    const bundle = fixtureBundle();
    const wzgorze = bundle.locations.find((l) => l.id === 'wzgorze');
    if (!wzgorze) throw new Error('brak wzgórza w fixturze');
    wzgorze.knownWhen = ['flag:zna_wzgorze'];
    const w = loadWorld(bundle);
    const start = createInitialState(w);
    expect(knownLocations(w, start).has('wzgorze')).toBe(false);
    expect(hiddenThings(w, start).map((h) => h.id)).toContain('wzgorze');
    start.flags['zna_wzgorze'] = true;
    expect(knownLocations(w, start).has('wzgorze')).toBe(true);
    expect(hiddenThings(w, start).map((h) => h.id)).not.toContain('wzgorze');
    expect(knownLocations(world, start).has('wzgorze')).toBe(false); // bez knownWhen flaga nic nie daje
  });
});

describe('handel', () => {
  /** Gracz na targu z pieniędzmi. */
  function market(money: number): GameState {
    const s = standingAt('targ', 'zna_targ');
    s.money = money;
    return s;
  }
  const buy = (value: string | null = null, object = 'lampa') => action('kup', { object, value });

  it('towaru na sprzedaż nie można po prostu wziąć', () => {
    const r = playFrom(market(1000), action('wez', { object: 'lampa' }));
    expect(texts(r)).toEqual(['Lampa jest na sprzedaż.']);
    expect(r.state.items['lampa']).toBe('targ');
  });

  it('bez kwoty: najpierw cena głosem sprzedawcy, za drugim razem zakup', () => {
    const asked = playFrom(market(1000), buy());
    expect(asked.texts).toEqual([{
      kind: 'speech', key: 't.sys.kup.cena.handlarz', text: '— 500 zł i ani grosza mniej.',
      voice: false, speaker: 'handlarz',
    }]);
    expect(asked.state.asks).toEqual({ lampa: 500 });
    expect(asked.state.talk.with).toBe('handlarz');
    expect(asked.state.money).toBe(1000);

    const bought = playFrom(asked.state, buy());
    expect(texts(bought)).toEqual(['Płacisz 500 zł i bierzesz lampę.', 'Handlarz zawija lampę w gazetę.']);
    expect(bought.state.money).toBe(500);
    expect(bought.state.items['lampa']).toBe(INVENTORY);
    expect(bought.state.asks).toEqual({});
    expect(bought.events).toContain('kup:lampa:500');
  });

  it('samo pytanie o cenę nigdy nie kupuje, także gdy cena już padła i jest stała', () => {
    let s = market(1000);
    for (let i = 0; i < 3; i++) {
      const r = playFrom(s, buy(ASK_PRICE));
      expect(texts(r)).toEqual(['— 500 zł i ani grosza mniej.']);
      expect(r.state.money).toBe(1000);
      s = r.state;
    }
    expect(playFrom(s, buy()).events).toContain('kup:lampa:500');
  });

  it('targowanie: obraza, schodzenie w pół drogi, upór, zakup po wytargowanej cenie', () => {
    const steps: [string, string, number][] = [
      ['100', 'Za 100 zł? Obraza.', 500],
      ['200 zł', '— No dobra, 350.', 350],
      ['340', 'Taniej nie będzie: 350 zł.', 350],
      ['300', '— No dobra, 330.', 330],
    ];
    let s = market(1000);
    for (const [offer, text, ask] of steps) {
      const r = playFrom(s, buy(offer));
      expect(texts(r), offer).toEqual([text]);
      expect(r.state.asks['lampa'], offer).toBe(ask);
      s = r.state;
    }
    const done = playFrom(s, buy('330'));
    expect(texts(done)[0]).toBe('Płacisz 330 zł i bierzesz lampę.');
    expect(done.state.money).toBe(670);
  });

  it('oferta powyżej ceny: płaci się cenę, nie więcej', () => {
    const r = playFrom(market(1000), buy('900'));
    expect(texts(r)[0]).toBe('Płacisz 500 zł i bierzesz lampę.');
    expect(r.state.money).toBe(500);
  });

  it('za mało pieniędzy, stała cena, rzecz już kupiona, brak sprzedawcy, rzecz nie na sprzedaż', () => {
    expect(texts(playFrom(market(100), buy('300')))).toEqual(['Masz tylko 100 zł.']);
    expect(texts(playFrom(market(100), buy(), buy()))).toEqual(['Masz tylko 100 zł.']);

    const paper = playFrom(market(10), buy(null, 'gazeta'));
    expect(texts(paper)).toEqual(['Płacisz 2 zł i bierzesz gazetę.']);
    expect(paper.state.money).toBe(8);
    expect(texts(playFrom(market(10), buy('1', 'gazeta')))).toEqual(['Cena jest stała: 2 zł.']);

    const held = market(1000);
    held.items['lampa'] = INVENTORY;
    expect(texts(playFrom(held, buy()))).toEqual(['Już to masz.']);

    const empty = market(1000);
    empty.npcs['handlarz'] = null;
    expect(texts(playFrom(empty, buy()))).toEqual(['Nie ma od kogo kupić.']);

    expect(texts(playFrom(market(1000), buy(null, 'handlarz')))).toEqual(['Handlarz nie jest na sprzedaż.']);
  });

  it('sprzedaż: tylko rzecz z ekwipunku i tylko kupcowi, który tu jest', () => {
    const s = market(0);
    s.items['moneta'] = INVENTORY;
    const sold = playFrom(s, action('sprzedaj', { object: 'moneta' }));
    expect(sold.texts[0]).toMatchObject({ kind: 'speech', text: '— Biorę. Masz 150 zł.', speaker: 'handlarz' });
    expect(texts(sold)[1]).toBe('Handlarz chowa monetę do kieszeni.'); // onSell
    expect(sold.state.money).toBe(150);
    expect(sold.state.items['moneta']).toBeNull();
    expect(sold.events).toContain('sprzedaj:moneta:150');

    expect(texts(playFrom(market(0), action('sprzedaj', { object: 'lampa' })))).toEqual(['Nie masz tego przy sobie.']);
    const street = standingAt('ulica', 'brama_otwarta');
    street.items['moneta'] = INVENTORY;
    expect(texts(playFrom(street, action('sprzedaj', { object: 'moneta' })))).toEqual(['Tu nikt tego nie kupi.']);
  });

  it('ekwipunek pokazuje pieniądze, a „puste kieszenie” tylko bez rzeczy i bez pieniędzy', () => {
    const s = createInitialState(world);
    s.money = 150;
    expect(texts(playFrom(s, action('inwentarz')))).toEqual(['Pieniędzy: 150 zł.']);
    s.items['list'] = INVENTORY;
    expect(texts(playFrom(s, action('inwentarz')))).toEqual(['Masz przy sobie: list.', 'Pieniędzy: 150 zł.']);
    expect(texts(playFrom(createInitialState(world), action('inwentarz')))).toEqual(['Masz puste kieszenie.']);
  });

  it('efekt money dodaje i odejmuje, ale nie schodzi poniżej zera', () => {
    const b = fixtureBundle();
    b.rules.push(
      { id: 'znalezisko', verb: 'przeszukaj', object: 'list', effects: [{ money: 50 }] },
      { id: 'kradziez', verb: 'czekaj', at: 'piwnica', effects: [{ money: -100 }] },
    );
    const w = loadWorld(b);
    const found = applyCommand(w, createInitialState(w), action('przeszukaj', { object: 'list' }));
    expect(found.state.money).toBe(50);
    expect(found.events).toContain('pieniadze:50');
    expect(applyCommand(w, found.state, action('czekaj')).state.money).toBe(0);
  });

  it('kwota z polecenia i cena po targu', () => {
    expect([parseAmount('1500'), parseAmount('1 500 zł'), parseAmount('dam 1.500'), parseAmount('dużo')])
      .toEqual([1500, 1500, 1500, null]);
    expect([haggle(500, 200, 300), haggle(350, 300, 300), haggle(350, 100, 300)]).toEqual([350, 330, 300]);
  });

  it('kwoty słownie i potocznie, także bez polskich liter', () => {
    const cases: [string, number | null][] = [
      ['tysiąc osiemset', 1800], ['dam dwa tysiące', 2000], ['2 tys.', 2000], ['1,5 tysiąca', 1500],
      ['półtora tysiąca', 1500], ['dwie stówy', 200], ['półtorej stówy', 150], ['trzy patyki', 3000],
      ['tysiac piecset zl', 1500], ['dwiescie piecdziesiat', 250], ['nie dam więcej niż dwóch tysięcy', 2000],
      ['3 tys. 500', 3500], ['dwa i pół patyka', 2500], ['pół tysiąca', 500], ['sto', 100], ['kamień', null],
    ];
    expect(cases.map(([text]) => parseAmount(text))).toEqual(cases.map(([, n]) => n));
  });

  it('kwoty w zdaniu: każda osobno, z walutą albo mnożnikiem jako pieniądze', () => {
    expect(amountsIn('Dam ci 1500 zł, a nie dwa tysiące. O 16:00 zamykam.')).toEqual([
      { value: 1500, money: true }, { value: 2000, money: true }, { value: 16, money: false }, { value: 0, money: false },
    ]);
    expect(amountsIn('Numer 46-31-07.').map((a) => a.value)).toEqual([46, 31, 7]);
  });

  it('ceny w tekstach: {cena:…} po targu, {skup:…} z danych', () => {
    const b = fixtureBundle();
    b.texts.push({ name: 'cennik.md', content: '## t.lampa.cennik\nLampa za {cena:lampa} zł, moneta w skupie po {skup:moneta} zł.' });
    const w = loadWorld(b);
    const s = standingAt('targ');
    expect(fillPrices(w, s, w.texts['t.lampa.cennik'] ?? '')).toBe('Lampa za 500 zł, moneta w skupie po 150 zł.');
    s.asks['lampa'] = 400;
    expect(fillPrices(w, s, w.texts['t.lampa.cennik'] ?? '')).toBe('Lampa za 400 zł, moneta w skupie po 150 zł.');
    expect(currentAsk(w, s, 'lampa')).toBe(400);
    s.items['lampa'] = INVENTORY;
    expect(currentAsk(w, s, 'lampa')).toBeNull();
  });

  it('ceny w rozmowie: najniższa cena handlarza i kwoty, które wolno mu powiedzieć', () => {
    const s = standingAt('targ');
    expect(tradePrices(world, s, 'handlarz')).toEqual({ floor: 2, known: [150] });
    s.items['gazeta'] = INVENTORY;
    expect(tradePrices(world, s, 'handlarz')?.floor).toBe(500);
    expect(tradePrices(world, s, 'duch')).toBeNull();
  });
});

describe('efekty quote i cel w ekwipunku', () => {
  it('quote pokazuje tekst jako cytat', () => {
    const r = playFrom(standingAt('targ'), action('przeczytaj', { object: 'gazeta' }));
    expect(r.texts.at(-1)).toMatchObject({ kind: 'quote', text: '„Sprzedam lampę. Tanio.”' });
  });

  it('cel polecenia może być w ekwipunku, narzędzie tylko w ekwipunku', () => {
    const s = standingAt('targ');
    s.items['lampa'] = INVENTORY;
    s.items['gazeta'] = INVENTORY;
    const r = playFrom(s, action('uzyj', { object: 'lampa', target: 'gazeta' }));
    expect(r.command?.target).toBe('gazeta');
    expect(texts(r)).toEqual(['Handlarz zawija lampę w gazetę.']);
    expect(playFrom(standingAt('piwnica'), action('uzyj', { object: 'list', tool: 'skrzynia' })).command?.tool).toBeNull();
  });
});

describe('tematy rozmowy', () => {
  const street = (...flags: string[]) => standingAt('ulica', 'brama_otwarta', ...flags);
  const ask = (topic: string | null) => action('zapytaj', { object: 'listonosz', topic });

  it('do zasięgu trafiają tematy postaci w lokacji, a temat z warunkiem dopiero, gdy gracz o nim wie', () => {
    expect(buildScope(world, street()).topics).toEqual([
      { id: 'pogoda', name: 'pogoda', aliases: ['deszcz'] },
      { id: 'zakupy', name: 'zakupy', aliases: ['sklep'] },
    ]);
    expect(buildScope(world, street('zna_paczke')).topics.map((t) => t.id)).toEqual(['pogoda', 'zakupy', 'paczka']);
    expect(buildScope(world, createInitialState(world)).topics).toEqual([]);
  });

  it('temat spoza zasięgu silnik odrzuca, a reguła z tematem wygrywa z ogólną', () => {
    const hidden = playFrom(street(), ask('paczka'));
    expect(hidden.command?.topic).toBeNull();
    expect(hidden.texts[0]?.key).toBe('t.listonosz.paczka');

    const shopping = playFrom(street(), ask('zakupy'));
    expect(texts(shopping)).toEqual(['— Na targu za rynkiem wszystko dostaniesz.']);
    expect(shopping.state.flags['zna_targ']).toBe(true);
    expect(shopping.state.flags['zna_paczke']).toBeUndefined();
    expect(playFrom(street(), ask('polityka')).command?.topic).toBeNull();
  });

  it('efekt improvise: postać z głosem Bielika odpowiada od siebie', () => {
    const r = playFrom(street(), ask('pogoda'));
    expect(r.texts).toEqual([{
      kind: 'speech', key: 't.listonosz.mruczy', text: '— Nie mam czasu, poczta czeka.',
      voice: true, speaker: 'listonosz',
    }]);
  });
});

describe('wartość z polecenia: hasło', () => {
  const yard = () => standingAt('podworze');
  const say = (value: string | null, object: string | null = 'dozorca') => action('powiedz', { object, value });

  it('dobre hasło otwiera bramę, złe albo żadne daje tekst z else', () => {
    const ok = playFrom(yard(), say('  sezamie, otwórz się!  '));
    expect(ok.command?.value).toBe('sezamie, otwórz się!');
    expect(texts(ok)).toEqual(['— Hasło się zgadza. Brama otwarta.']);
    expect(ok.state.flags['brama_otwarta']).toBe(true);
    expect(ok.state.talk.with).toBe('dozorca');
    for (const v of ['abrakadabra', null]) {
      const bad = playFrom(yard(), say(v));
      expect(texts(bad)).toEqual(['— Nie znam takiego hasła.']);
      expect(bad.state.flags['brama_otwarta']).toBeUndefined();
    }
  });

  it('wartość jest przycinana, a „powiedz” bez obiektu w rozmowie idzie do rozmówcy', () => {
    expect(playFrom(yard(), say('x'.repeat(100))).command?.value).toHaveLength(40);
    const talking = yard();
    talking.talk.with = 'dozorca';
    expect(playFrom(talking, say('Sezamie otwórz się', null)).state.flags['brama_otwarta']).toBe(true);
  });

  it('„powiedz” bez reguły do postaci z głosem Bielika to swobodna rozmowa', () => {
    const r = playFrom(standingAt('ulica', 'brama_otwarta'), say('dzień dobry', 'listonosz'));
    expect(r.texts[0]).toMatchObject({ kind: 'speech', voice: true, speaker: 'listonosz' });
    expect(r.state.talk.with).toBe('listonosz');
  });
});

describe('zdarzenia po turze', () => {
  it('zdarzenie z warunkiem czasu zdarza się raz; odejście rozmówcy kończy rozmowę', () => {
    const s = standingAt('ulica', 'brama_otwarta');
    s.time = '2000-01-02T05:58';
    s.talk.with = 'listonosz';
    const before = playFrom(s, action('czekaj'));
    expect(before.events).not.toContain('zdarzenie:swit');

    const dawn = playFrom(before.state, action('czekaj'));
    expect(dawn.state.time).toBe('2000-01-02T06:00');
    expect(dawn.events).toEqual(expect.arrayContaining(['zdarzenie:swit', 'rozmowa:-listonosz', 'postac:listonosz:rynek']));
    expect(dawn.state.npcs['listonosz']).toBe('rynek');
    expect(dawn.state.talk.with).toBeNull();
    expect(dawn.state.fired).toEqual(['swit']);
    expect(playFrom(dawn.state, action('czekaj')).events).not.toContain('zdarzenie:swit');
  });

  it('niezrozumiana tura nie uruchamia zdarzeń', () => {
    const s = createInitialState(world);
    s.time = '2000-01-02T06:30';
    const r = applyCommand(world, s, { ...action('czekaj'), intent: 'meta' });
    expect(r.events).not.toContain('zdarzenie:swit');
    expect(r.state.fired).toEqual([]);
  });

  it('plansza z reguły, a zdarzenie z repeat zdarza się po każdej turze', () => {
    const night = playFrom(standingAt('ogrod'), action('czekaj'));
    expect(night.texts[0]).toMatchObject({ kind: 'card', key: 't.plansza.noc', text: 'Noc mija powoli.' });
    expect(texts(night)).toEqual(['Noc mija powoli.', 'Gdzieś bije dzwon.']);
    const later = playFrom(night.state, go('wroc'));
    expect(texts(later).at(-1)).toBe('Gdzieś bije dzwon.');
    expect(later.events).toContain('zdarzenie:dzwon');
    expect(later.state.fired).toEqual([]);
  });
});
