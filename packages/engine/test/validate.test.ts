import { describe, expect, it } from 'vitest';
import { loadWorld, validateWorld, type ContentBundle } from '@bornit/engine';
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
      'error: przedmiot klucz: warunek here:skrzynia: here: nie wolno użyć w visibleWhen',
      'error: reguła zla: nieznany czasownik tancz',
      'error: reguła zla: nieznany obiekt duch',
      'error: reguła zla: zły warunek „kiedys”',
      'error: reguła zla: brak tekstu t.nie_ma',
      'error: reguła zla: goto: nieznana lokacja ksiezyc',
      'error: reguła zla: setTime: zły czas „jutro”',
      'error: reguła zla: flaga nigdy jest sprawdzana, ale nic jej nie ustawia',
    ]);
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
