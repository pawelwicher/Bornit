// Reguły ostrożności szybkiego parsera na małym zasięgu z atrapy.
import { describe, expect, it } from 'vitest';
import type { ParserPort, TurnScope, VerbDef } from '@bornit/engine';
import { fastParse, withFastParser } from '@bornit/llm';

const verb = (id: string, forms: string[], simple?: VerbDef['simple']): VerbDef => ({
  id, description: id, forms, ...(simple ? { simple } : {}),
});
const item = (id: string, name: string, acc: string, aliases: string[] = []) => ({ id, name, acc, aliases, kind: 'item' as const });

const scope: TurnScope = {
  location: { id: 'piwnica', name: 'Piwnica' },
  visible: [
    { id: 'dozorca', name: 'Dozorca', acc: 'dozorcę', aliases: ['stróż'], kind: 'npc' },
    item('skrzynia', 'stara skrzynia', 'starą skrzynię', ['kufer', 'skrzynka']),
    item('mapa', 'mapa na ścianie', 'mapę na ścianie'),
  ],
  inventory: [item('klucz', 'klucz', 'klucz', ['kluczyk']), item('plan', 'plan piwnicy', 'plan piwnicy', ['mapa'])],
  exits: [
    { id: 'wyjdz', to: 'podworze', name: 'Podwórze', aliases: ['na zewnątrz', 'brama'] },
    { id: 'strych', to: 'strych', name: 'Strych', aliases: ['góra'] },
  ],
  verbs: [
    verb('wez', ['weź', 'podnieś', 'schowaj'], 'object'),
    verb('zbadaj', ['zbadaj', 'spójrz na'], 'object'),
    verb('odbierz', ['odbierz', 'podnieś słuchawkę'], 'none'),
    verb('czekaj', ['czekaj'], 'none'),
    verb('idz', ['idź', 'wyjdź', 'wejdź'], 'exit'),
    verb('wloz', ['włóż', 'schowaj do']),
    verb('daj', ['daj']),
    verb('pozegnaj', ['do widzenia', 'na razie'], 'partner'),
  ],
  talkingTo: null,
  topics: [],
};
const short = (say: string, s: TurnScope = scope) => {
  const c = fastParse(say, s);
  return c && [c.verb, c.object ?? c.direction];
};

describe('szybki parser', () => {
  it('jeden czasownik i jedna rzecz: nazwa, biernik, alias, bez polskich znaków i z interpunkcją', () => {
    for (const say of ['weź starą skrzynię', 'weź stara skrzynia', 'WEZ STARA SKRZYNIE!', 'podnieś kufer', 'weź skrzynkę']) {
      expect(short(say), say).toEqual(['wez', 'skrzynia']);
    }
    expect(short('spójrz na dozorcę')).toEqual(['zbadaj', 'dozorca']);
    expect(short('weź kluczyk')).toEqual(['wez', 'klucz']);
    expect(fastParse('weź klucz', scope)).toEqual({
      intent: 'akcja', verb: 'wez', object: 'klucz', tool: null, target: null, direction: null, value: null, topic: null,
    });
  });

  it('wyjście po nazwie, z przyimkiem i bez, a samo „wyjdź” tylko przy wyjściu wyjdz', () => {
    expect(short('idź na strych')).toEqual(['idz', 'strych']);
    expect(short('idź na górę')).toEqual(['idz', 'strych']);
    expect(short('wyjdź na zewnątrz')).toEqual(['idz', 'wyjdz']);
    expect(short('wyjdź')).toEqual(['idz', 'wyjdz']);
    expect(short('wejdź')).toBeNull();
    expect(short('wyjdź', { ...scope, exits: scope.exits.slice(1) })).toBeNull();
  });

  it('nieznane słowo, pytanie albo druga rzecz: decyduje Bielik', () => {
    for (const say of ['weź młotek', 'weź klucz ze ściany', 'weź tę skrzynkę', 'weź klucz i kufer', 'weź', 'weź klucz?', 'czekaj na dozorcę',
      'klucz', 'daj klucz', 'włóż klucz', 'idź do dozorcy', 'idź spać']) {
      expect(short(say), say).toBeNull();
    }
  });

  it('niejednoznaczne słowo: decyduje Bielik', () => {
    // Alias „mapa” pasuje cały tylko do planu, ale mapa wisi też na ścianie.
    expect(short('spójrz na mapę')).toBeNull();
    // „Podnieś słuchawkę” to odebranie telefonu albo wzięcie słuchawki.
    expect(short('podnieś słuchawkę')).toBeNull();
    // „Schowaj” to też początek „schowaj do”.
    expect(short('schowaj klucz')).toBeNull();
  });

  it('w rozmowie przejmuje tylko polecenia z nazwaną rzeczą albo wyjściem', () => {
    const talking = { ...scope, talkingTo: scope.visible[0]! };
    expect(short('czekaj')).toEqual(['czekaj', null]);
    expect(short('czekaj', talking)).toBeNull();
    expect(short('wyjdź', talking)).toBeNull();
    expect(short('weź klucz', talking)).toEqual(['wez', 'klucz']);
    expect(short('idź na strych', talking)).toEqual(['idz', 'strych']);
  });

  it('samo pożegnanie przejmuje tylko w rozmowie', () => {
    const talking = { ...scope, talkingTo: scope.visible[0]! };
    expect(short('Do widzenia!', talking)).toEqual(['pozegnaj', null]);
    expect(short('na razie', talking)).toEqual(['pozegnaj', null]);
    for (const say of ['dziękuję, do widzenia', 'na razie nie mam pieniędzy', 'do widzenia?']) expect(short(say, talking), say).toBeNull();
    expect(short('do widzenia')).toBeNull();
  });

  it('port złożony: Bielik dostaje tylko to, czego szybki parser nie przejął', async () => {
    const asked: string[] = [];
    const llm: ParserPort = { parse: async (input) => { asked.push(input); return { ok: false, reason: 'timeout' }; } };
    const parser = withFastParser(llm);
    expect(await parser.parse('weź klucz', scope)).toMatchObject({ ok: true, fast: true, command: { verb: 'wez', object: 'klucz' } });
    expect(asked).toEqual([]);
    expect(await parser.parse('weź młotek', scope)).toEqual({ ok: false, reason: 'timeout' });
    expect(asked).toEqual(['weź młotek']);
  });
});
