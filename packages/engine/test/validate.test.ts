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
      'error: reguła zla: setTime: zły czas „jutro”',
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

  it('postacie: fazy, fakty, akcje, tekst awaryjny i pamięć', () => {
    const b = fixtureBundle();
    const postman = b.npcs.find((n) => n.id === 'listonosz')!;
    delete postman.fallbackText;
    postman.memory = { lastExchanges: 0 };
    postman.phases!.push({ id: 'sluzbowy', until: 'here:brama', prompt: ' ' });
    postman.facts!.push({ id: 'plotka', text: 't.nie_ma', revealWhen: ['flag:nikt_nie_ustawia'] });
    postman.intents!.push({ id: 'nic', description: '', effects: [{ goto: 'ksiezyc' }] });
    b.npcs.find((n) => n.id === 'dozorca')!.facts = [{ id: 'brama', text: 't.brama.opis' }];
    expect(messages(b)).toEqual([
      'warning: postać dozorca: postać bez faz nie mówi głosem Bielika, więc jej fakty i akcje nie są używane',
      'error: postać listonosz, faza sluzbowy: brak promptu',
      'error: postać listonosz, faza sluzbowy: warunek here:brama: here: nie wolno tu użyć, bo zależy od miejsca gracza',
      'error: postać listonosz: faza sluzbowy występuje dwa razy',
      'error: postać listonosz, fakt plotka: brak tekstu t.nie_ma',
      'error: postać listonosz, akcja nic: akcja „nic” jest wbudowana, nie dopisuj jej',
      'error: postać listonosz, akcja nic: brak opisu dla promptu postaci',
      'error: postać listonosz, akcja nic: goto: nieznana lokacja ksiezyc',
      'error: postać listonosz: memory.lastExchanges musi być liczbą całkowitą od 1',
      'error: postać listonosz: postać mówi głosem Bielika (ma fazy), więc potrzebuje fallbackText na wypadek, gdy Bielik zawiedzie',
      'error: postać listonosz, fakt plotka: flaga nikt_nie_ustawia jest sprawdzana, ale nic jej nie ustawia',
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

  it('wymaga czasowników i tekstów systemowych oraz pilnuje zarezerwowanych id', () => {
    const b = fixtureBundle();
    b.verbs = b.verbs.filter((v) => v.id !== 'wez');
    b.texts[0]!.content = b.texts[0]!.content.replace('## t.sys.czekaj\nMija chwila.\n', '');
    b.items.push({ id: 'inne', name: 'coś', text: 't.moneta.opis' });
    const m = messages(b);
    expect(m).toContain('error: verbs.json: brak czasownika systemowego wez');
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
});
