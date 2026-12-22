import { describe, expect, it } from 'vitest';
import { hasFact, namePattern, splitSentences, takeSentences } from '@bornit/llm';

describe('zdania w strumieniu', () => {
  it('oddaje tylko zdania zakończone, resztę zostawia na następny kawałek', () => {
    expect(takeSentences('Stoisz w garażu. Na stole leży')).toEqual({
      sentences: ['Stoisz w garażu.'], rest: ' Na stole leży',
    });
    // Kropka na samym końcu bufora: nie wiadomo, czy zdanie się skończyło („K.” przed dalszym ciągiem).
    expect(takeSentences('Kartka od K.')).toEqual({ sentences: [], rest: 'Kartka od K.' });
    expect(takeSentences('Kartka od K.', true)).toEqual({ sentences: ['Kartka od K.'], rest: '' });
  });

  it('nie tnie po inicjale, skrócie ani w środku cytatu', () => {
    expect(splitSentences('Kartka od K. leży na podłodze. Na niej np. kratki! Koniec?')).toEqual([
      'Kartka od K. leży na podłodze.', 'Na niej np. kratki!', 'Koniec?',
    ]);
    expect(splitSentences('Ołówkiem: „GIEŁDA, SOBOTA. STOISKO Z KRYSZTAŁKAMI. K.” Nic więcej.')).toEqual([
      'Ołówkiem: „GIEŁDA, SOBOTA. STOISKO Z KRYSZTAŁKAMI. K.”', 'Nic więcej.',
    ]);
  });

  it('koniec akapitu kończy zdanie, wielokropek i zamknięty nawias też', () => {
    expect(splitSentences('Cisza…\nTylko radio (stare). Dalej')).toEqual(['Cisza…', 'Tylko radio (stare).', 'Dalej']);
  });
});

describe('odmiana nazw', () => {
  it.each([
    ['rulon kalki', 'Między lampami tkwi rulon kalki.', true],
    ['rulon kalki', 'Wyciągasz rulonu kalkami', true],
    ['kalka', 'Rozkładasz kalkę na stole.', true],
    ['plan', 'To chyba jakiś plan.', true],
    ['plan', 'Patrzysz na planie numer.', true],
    ['plan', 'Nikt tego nie planował.', false],
    ['plan', 'Plac pod blokami zastawiony łóżkami.', false],
    ['plan', 'Na planach są strzałki.', true],
    ['mapa', 'Coś zaznaczono na mapie.', true],
    ['list', 'Czytasz listy od K.', true],
    ['garaż 341', 'Idziesz pod garaż 341.', true],
    ['garaż 341', 'Stoisz w garażu numer 3410.', false],
    ['341', 'Numer 341 na drzwiach.', true],
    ['341', 'Numer 13410.', false],
    ['garaż K.', 'To garaż K., dwa rzędy dalej.', true],
    ['garaż K.', 'To garaż kolegi.', false],
  ])('„%s” w zdaniu „%s” → %s', (name, sentence, expected) => {
    expect(namePattern(name).test(sentence)).toBe(expected);
  });
});

describe('fakty obowiązkowe', () => {
  it('padł fakt: wszystkie słowa, w dowolnej formie i kolejności', () => {
    expect(hasFact('Na podłodze widzisz złożoną kartkę.', 'złożona kartka')).toBe(true);
    expect(hasFact('Kartka, złożona na czworo.', 'złożona kartka')).toBe(true);
    expect(hasFact('Na podłodze leży kartka.', 'złożona kartka')).toBe(false);
    expect(hasFact('Rozmawiasz z panem Henrykiem.', 'pan Henryk')).toBe(true);
    expect(hasFact('Garaż ma numer 341.', '341')).toBe(true);
    expect(hasFact('Garaż ma numer 314.', '341')).toBe(false);
    // Kwota z faktu może paść słowami.
    expect(hasFact('Trzy tysiące złotych, kolego!', '3000')).toBe(true);
    expect(hasFact('Dwa tysiące, szefie?', '2000')).toBe(true);
    expect(hasFact('Dwa tysiące, szefie?', '1800')).toBe(false);
    expect(hasFact('Za tysiąc osiemset oddam.', '1800')).toBe(true);
    expect(hasFact('Garaż trzysta czterdzieści jeden.', 'garaż 341')).toBe(true);
  });
});
