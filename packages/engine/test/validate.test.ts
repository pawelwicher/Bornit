import { describe, expect, it } from 'vitest';
import { activeSecrets, createInitialState, loadWorld, validateWorld, WorldError, type ContentBundle } from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

const messages = (b: ContentBundle) => validateWorld(loadWorld(b)).map((i) => `${i.level}: ${i.where}: ${i.message}`);

describe('validateWorld', () => {
  it('poprawny świat nie ma żadnych uwag', () => {
    expect(messages(fixtureBundle())).toEqual([]);
  });

  it('wykrywa złe odwołania w lokacjach, przedmiotach i regułach', () => {
    const b = fixtureBundle();
    const piwnica = b.locations[0]!;
    piwnica.exits = { wyjdz: 'strych', 'w-gore': 'podworze' };
    piwnica.objects!.push('brama');
    b.items[1]!.visibleWhen = ['here:skrzynia'];
    b.rules.push({
      id: 'zla', verb: 'tancz', object: 'duch', when: ['flag:nigdy', 'kiedys'],
      effects: [{ text: 't.nie_ma' }, { goto: 'ksiezyc' }, { setTime: 'jutro' }],
    });
    expect(messages(b)).toEqual([
      'error: lokacja piwnica: wyjście wyjdz prowadzi do nieznanej lokacji strych',
      'error: lokacja piwnica, wyjście w-gore: id „w-gore” musi być w snake_case bez polskich znaków',
      'error: lokacja podworze: przedmiot brama leży już w lokacji piwnica',
      'error: przedmiot klucz: warunek here:skrzynia: here: nie wolno tu użyć, bo zależy od miejsca gracza',
      'error: reguła zla: nieznany czasownik tancz',
      'error: reguła zla: nieznany obiekt duch',
      'error: reguła zla: zły warunek „kiedys”',
      'error: reguła zla: brak tekstu t.nie_ma',
      'error: reguła zla: goto: nieznana lokacja ksiezyc',
      'error: reguła zla: setTime: zły czas „jutro” (wzór: 1987-11-28T16:00 albo 16:00)',
      'error: reguła zla: flaga nigdy jest sprawdzana, ale nic jej nie ustawia',
    ]);
  });

  it('sekrety: zły wzorzec nie daje się wczytać, a warunek bez here: i z ustawianą flagą', () => {
    const bad = fixtureBundle();
    bad.secrets.push({ id: 'zly', patterns: ['(niedomkniety'] });
    expect(() => loadWorld(bad)).toThrow(WorldError);
    const b = fixtureBundle();
    b.secrets.push(
      { id: 'Zly-Id', patterns: [] },
      { id: 'tutaj', patterns: ['x'], activeUntil: 'here:skrzynia' },
      { id: 'nigdy', patterns: ['y'], activeUntil: 'flag:nikt_nie_ustawia' },
    );
    expect(messages(b)).toEqual([
      'error: sekret Zly-Id: id „Zly-Id” musi być w snake_case bez polskich znaków',
      'error: sekret Zly-Id: brak wzorców',
      'error: sekret tutaj: warunek here:skrzynia: here: nie wolno tu użyć, bo zależy od miejsca gracza',
      'error: sekret nigdy: flaga nikt_nie_ustawia jest sprawdzana, ale nic jej nie ustawia',
    ]);
  });

  it('postacie: fazy, fakty, pożegnanie, tekst awaryjny i pamięć', () => {
    const b = fixtureBundle();
    const postman = b.npcs.find((n) => n.id === 'listonosz')!;
    delete postman.fallbackText;
    postman.farewell = 't.pa';
    postman.memory = { lastExchanges: 0 };
    postman.phases!.push({ id: 'sluzbowy', until: 'here:brama', prompt: ' ' });
    postman.facts!.push({ id: 'plotka', text: 't.nie_ma', revealWhen: ['flag:nikt_nie_ustawia'] });
    b.npcs.find((n) => n.id === 'dozorca')!.facts = [{ id: 'brama', text: 't.brama.opis' }];
    expect(messages(b)).toEqual([
      'warning: postać dozorca: postać bez faz nie mówi głosem Bielika, więc jej fakty nie są używane',
      'error: postać listonosz, faza sluzbowy: brak promptu',
      'error: postać listonosz, faza sluzbowy: warunek here:brama: here: nie wolno tu użyć, bo zależy od miejsca gracza',
      'error: postać listonosz: faza sluzbowy występuje dwa razy',
      'error: postać listonosz, fakt plotka: brak tekstu t.nie_ma',
      'error: postać listonosz: brak tekstu t.pa',
      'error: postać listonosz: memory.lastExchanges musi być liczbą całkowitą od 1',
      'error: postać listonosz: postać mówi głosem Bielika (ma fazy), więc potrzebuje fallbackText na wypadek, gdy Bielik zawiedzie',
      'error: postać listonosz, fakt plotka: flaga nikt_nie_ustawia jest sprawdzana, ale nic jej nie ustawia',
      'warning: teksty: tekst t.listonosz.idzie nie jest nigdzie używany',
      'warning: teksty: tekst t.listonosz.mruczy nie jest nigdzie używany',
    ]);
  });

  it('sekret obowiązuje, dopóki jego warunek nie jest spełniony, a bez warunku zawsze', () => {
    const w = loadWorld(fixtureBundle());
    const s = createInitialState(w);
    expect(activeSecrets(w, s).map((x) => x.id)).toEqual(['ogrod', 'skarb']);
    s.flags['zna_ogrod'] = true;
    expect(activeSecrets(w, s).map((x) => x.id)).toEqual(['skarb']);
    expect(w.secrets[1]?.patterns.some((p) => p.test('ZŁOTA moneta'))).toBe(true);
  });

  it('handel, pieniądze, droga po mieście, wejście do lokacji, tematy i zdarzenia', () => {
    const b = fixtureBundle();
    const loc = (id: string) => b.locations.find((l) => l.id === id)!;
    const item = (id: string) => b.items.find((i) => i.id === id)!;
    b.game.money = -5;
    const street = loc('ulica').exits!['rynek'];
    if (typeof street === 'object') street.minutes = 0;
    loc('targ').travel!.knownWhen = ['here:lampa'];
    loc('targ').onEnter!.push({ effects: [{ goto: 'rynek' }] });
    item('lampa').minPrice = 600;
    item('gazeta').seller = 'nikt';
    item('moneta').sellTo = { buyer: 'handlarz', price: 0 };
    Object.assign(item('krzyz'), { price: 10, onSell: [{ startTalk: 'duch' }] });
    item('brama').onBuy = [{ quote: 't.brak_cytatu' }];
    item('list').visibleWhen = ['value=abc'];
    b.npcs.find((n) => n.id === 'listonosz')!.topics!.push({ id: 'bez_nazwy', name: ' ' });
    b.rules.push({ id: 'temat', verb: 'zapytaj', object: 'dozorca', topic: 'pogoda', effects: [{ text: 't.dozorca.ogrod' }] });
    b.events!.push({
      id: 'zle', when: [],
      effects: [{ moveNpc: { npc: 'duch', to: 'ksiezyc' } }, { money: 0 }, { card: 't.brak' }, { improvise: 'dozorca' }],
    });
    expect(messages(b)).toEqual([
      'error: game.json: money musi być liczbą całkowitą od 0',
      'error: lokacja ulica, wyjście rynek: minutes musi być liczbą całkowitą od 1',
      'error: lokacja targ, travel: warunek here:lampa: here: nie wolno tu użyć, bo zależy od miejsca gracza',
      'error: lokacja targ, onEnter 3: goto przy wejściu do lokacji jest zabronione (pętla przejść)',
      'error: przedmiot list: warunek value=abc: value= działa tylko w regułach',
      'error: przedmiot moneta: sellTo.price musi być liczbą całkowitą od 1',
      'error: przedmiot brama: onBuy bez ceny (price)',
      'error: przedmiot brama: brak tekstu t.brak_cytatu',
      'error: przedmiot krzyz: przedmiot z ceną potrzebuje sprzedawcy (seller)',
      'error: przedmiot krzyz: przedmiot z ceną musi dać się zabrać (portable)',
      'error: przedmiot krzyz: onSell bez kupca (sellTo)',
      'error: przedmiot krzyz: startTalk: nieznana postać duch',
      'error: przedmiot lampa: minPrice musi być od 1 do price',
      'error: przedmiot gazeta: seller: nieznany sprzedawca nikt',
      'error: postać listonosz, temat bez_nazwy: brak nazwy tematu dla promptu parsera',
      'error: reguła temat: nieznany temat pogoda',
      'warning: zdarzenie zle: zdarzenie bez warunków wydarzy się po pierwszej turze',
      'error: zdarzenie zle: moveNpc: nieznana postać duch',
      'error: zdarzenie zle: moveNpc: nieznana lokacja ksiezyc',
      'error: zdarzenie zle: money: kwota musi być liczbą całkowitą różną od zera',
      'error: zdarzenie zle: brak tekstu t.brak',
      'warning: zdarzenie zle: improvise: postać dozorca nie ma faz, więc nie odpowie od siebie',
      // knownWhen targu nie czyta już zna_targ
      'warning: flagi: flaga zna_targ jest ustawiana, ale jeszcze nic jej nie sprawdza',
    ]);
  });

  it('handel wymaga czasowników kup i sprzedaj oraz swoich tekstów', () => {
    const b = fixtureBundle();
    b.verbs = b.verbs.filter((v) => v.id !== 'kup' && v.id !== 'sprzedaj');
    b.texts[0]!.content = b.texts[0]!.content.replace('## t.sys.kup.obraza\nZa {oferta} zł? Obraza.\n', '');
    const m = messages(b);
    expect(m).toContain('error: verbs.json: coś ma cenę, więc potrzebny czasownik kup');
    expect(m).toContain('error: verbs.json: coś ma kupca, więc potrzebny czasownik sprzedaj');
    expect(m).toContain('error: handel: brak tekstu t.sys.kup.obraza');
  });

  it('sprawdza ceny wstawiane do tekstów', () => {
    const b = fixtureBundle();
    b.texts.push({ name: 'ceny.md', content: '## t.sys.cennik\nLampa {cena:lampa}, moneta {cena:moneta}, lampa w skupie {skup:lampa}, {cena:duch}.' });
    const m = messages(b);
    expect(m).not.toContain('error: t.sys.cennik: {cena:lampa}: przedmiot nie ma ceny (price)');
    expect(m).toContain('error: t.sys.cennik: {cena:moneta}: przedmiot nie ma ceny (price)');
    expect(m).toContain('error: t.sys.cennik: {skup:lampa}: nikt tego nie kupuje (sellTo)');
    expect(m).toContain('error: t.sys.cennik: {cena:duch}: nieznany przedmiot');
  });

  it('wymaga czasowników i tekstów systemowych oraz pilnuje zarezerwowanych id', () => {
    const b = fixtureBundle();
    b.verbs = b.verbs.filter((v) => v.id !== 'wez');
    b.verbs[0] = { ...b.verbs[0]!, simple: 'rzecz' as never };
    b.texts[0]!.content = b.texts[0]!.content.replace('## t.sys.czekaj\nMija chwila.\n', '');
    b.items.push({ id: 'inne', name: 'coś', text: 't.moneta.opis' });
    const m = messages(b);
    expect(m).toContain('error: verbs.json: brak czasownika systemowego wez');
    expect(m).toContain('error: czasownik patrz: simple: nieznana wartość rzecz');
    expect(m).toContain('error: silnik: brak tekstu t.sys.czekaj');
    expect(m).toContain('error: przedmiot inne: id „inne” jest zarezerwowane');
  });

  it('ostrzega o nieużywanych tekstach, flagach bez odczytu i dublach nazw w jednym miejscu', () => {
    const b = fixtureBundle();
    b.texts.push({ name: 'extra.md', content: '## t.zapomniany\nNikt mnie nie czyta.' });
    b.rules.push({ id: 'flaga', verb: 'czekaj', effects: [{ setFlag: 'na_pozniej' }] });
    b.items.find((i) => i.id === 'list')!.aliases = ['skrzynka'];
    expect(messages(b)).toEqual([
      'warning: lokacja piwnica: nazwa „skrzynka” pasuje do skrzynia i list',
      'warning: flagi: flaga na_pozniej jest ustawiana, ale jeszcze nic jej nie sprawdza',
      'warning: teksty: tekst t.zapomniany nie jest nigdzie używany',
    ]);
  });

  it('akt II: znaczniki, liczniki, temperatura, punkty zapisu i postacie idące z graczem', () => {
    const b = fixtureBundle();
    b.game.heatLevels = { warm: 40, hot: 40 };
    b.rules.push(
      {
        id: 'zle_czasy', verb: 'czekaj', when: ['since:wstrzas>=3', 'count:powietrze<1', 'temp>=40.5'],
        effects: [{ heat: {} }, { counter: { id: 'Powietrze', add: 0.5 } }, { restore: true }, { follow: 'duch' }, { unfollow: 'zjawa' }],
      },
      { id: 'liczniki', verb: 'patrz', effects: [{ counter: { id: 'woda' } }, { heat: { perTurn: Number.NaN } }, { mark: 'Zle' }] },
    );
    expect(messages(b)).toEqual([
      'error: game.json: heatLevels: warm musi być niższe niż hot',
      'error: reguła zle_czasy: heat: podaj set albo perTurn',
      'error: reguła zle_czasy: id „Powietrze” musi być w snake_case bez polskich znaków',
      'error: reguła zle_czasy: counter Powietrze: set i add muszą być liczbami całkowitymi',
      'error: reguła zle_czasy: follow: nieznana postać duch',
      'error: reguła zle_czasy: unfollow: nieznana postać zjawa',
      'error: reguła liczniki: counter woda: podaj set albo add',
      'error: reguła liczniki: heat: set i perTurn muszą być liczbami',
      'error: reguła liczniki: id „Zle” musi być w snake_case bez polskich znaków',
      'error: reguła zle_czasy: znacznik wstrzas jest sprawdzany (since:), ale nic go nie ustawia (mark)',
      'error: reguła zle_czasy: licznik powietrze jest sprawdzany (count:), ale nic go nie zmienia (counter)',
      'error: reguła zle_czasy: restore: żaden efekt nie ustawia punktu zapisu (checkpoint)',
    ]);
  });

  it('ekran tytułowy i intro: dźwięki, teksty i grafiki', () => {
    const b = fixtureBundle();
    b.game.opening = {
      ambient: 'wicher',
      pages: [{ scene: 'title/obraz.png', text: 't.intro.brak', ambient: null }],
    };
    expect(messages(b)).toEqual([
      'error: game.json, opening: dźwięk tła wicher nie jest na liście audio.ambients w game.json',
      'error: game.json, intro 1: brak tekstu t.intro.brak',
      'error: game.json, intro 1: grafika „title/obraz.png” musi mieć postać scenes/<nazwa>.png, nazwa w snake_case',
    ]);
  });

  it('finał: dźwięki, podpowiedzi i zakończenia', () => {
    const b = fixtureBundle();
    b.game.audio = { ambients: ['piwnica', 'miasto', 'burza', 'Wiatr', 'cisza_nocna', 'miasto'], sounds: ['brama', 'grzmot'] };
    b.locations.find((l) => l.id === 'ulica')!.ambient = [{ when: ['flag:burza'], ambient: 'burza' }];
    b.locations.find((l) => l.id === 'ogrod')!.ambient = [{ ambient: 'miasto' }, { when: ['flag:burza'], ambient: 'deszcz' }];
    b.rules.push({ id: 'dzwiek', verb: 'patrz', at: 'ogrod', effects: [{ sound: 'dzwonek' }, { end: 'Zly-Koniec' }] });
    b.hints!.push(
      { id: 'pusta', done: ['flag:nigdy_nie'], texts: [] },
      { id: 'Zla', when: ['kiedys'], done: [], texts: ['t.podp.brak', 't.podp.skrzynia.1'] },
    );
    expect(messages(b)).toEqual([
      'error: game.json, audio.ambients: id „Wiatr” musi być w snake_case bez polskich znaków',
      'error: game.json: audio.ambients: miasto występuje dwa razy',
      'warning: lokacja ulica: ostatni dźwięk tła burza ma warunki: lokacja może zostać w ciszy',
      'error: lokacja ogrod: dźwięk tła miasto bez warunków zasłania następne warianty: musi być ostatni',
      'error: lokacja ogrod: dźwięk tła deszcz nie jest na liście audio.ambients w game.json',
      'warning: lokacja ogrod: ostatni dźwięk tła deszcz ma warunki: lokacja może zostać w ciszy',
      'error: reguła dzwiek: sound: dzwonek nie jest na liście audio.sounds w game.json',
      'error: reguła dzwiek: id „Zly-Koniec” musi być w snake_case bez polskich znaków',
      'error: podpowiedź pusta: brak stopni podpowiedzi (texts)',
      'error: podpowiedź Zla: id „Zla” musi być w snake_case bez polskich znaków',
      'error: podpowiedź Zla: zły warunek „kiedys”',
      'error: podpowiedź Zla: brak warunku done: podpowiedź padałaby do końca gry',
      'warning: podpowiedź Zla: 2 stopnie zamiast trzech (kierunek, konkret, rozwiązanie)',
      'error: podpowiedź Zla: brak tekstu t.podp.brak',
      'error: podpowiedź pusta, done: flaga nigdy_nie jest sprawdzana, ale nic jej nie ustawia',
      'warning: game.json: dźwięk tła Wiatr nie gra w żadnej lokacji',
      'warning: game.json: dźwięk tła cisza_nocna nie gra w żadnej lokacji',
    ]);
  });
});
