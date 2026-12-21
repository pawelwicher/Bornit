import { describe, expect, it } from 'vitest';
import { fillTemplate, parseTexts, resolveTextRef, TextsError } from '@bornit/engine';

describe('parseTexts', () => {
  it('czyta klucze z nagłówków ## i pomija tytuł oraz komentarze', () => {
    const md = [
      '# Garaż 117',
      'wstęp, który nie jest tekstem',
      '',
      '## t.garaz_117.opis',
      '<!-- notatka autora, nie dla gracza -->',
      'Twój warsztat.',
      'Na stole telewizor.',
      '',
      'Drugi akapit.',
      '',
      '## t.kartka.tresc',
      '„GIEŁDA, SOBOTA.”',
    ].join('\r\n');
    expect(parseTexts(md)).toEqual({
      't.garaz_117.opis': 'Twój warsztat. Na stole telewizor.\nDrugi akapit.',
      't.kartka.tresc': '„GIEŁDA, SOBOTA.”',
    });
  });

  it('odrzuca zdublowany klucz, zły klucz i pusty tekst', () => {
    expect(() => parseTexts('## t.a\nx\n## t.a\ny', 'a.md')).toThrow(TextsError);
    expect(() => parseTexts('## T.Zły-klucz\nx')).toThrow(/zły klucz/);
    expect(() => parseTexts('## t.pusty\n\n## t.b\nx')).toThrow(/pusty tekst t\.pusty/);
  });
});

describe('resolveTextRef', () => {
  const ref = [
    { when: ['flag:otwarte'], text: 't.otwarte' },
    { text: 't.zamkniete' },
  ];

  it('zwraca pierwszy wariant ze spełnionymi warunkami', () => {
    expect(resolveTextRef(ref, (c) => c.includes('flag:otwarte'))).toBe('t.otwarte');
    expect(resolveTextRef(ref, (c) => c.length === 0)).toBe('t.zamkniete');
  });

  it('zwykły klucz zwraca bez sprawdzania warunków', () => {
    expect(resolveTextRef('t.x', () => false)).toBe('t.x');
  });

  it('zwraca null, gdy żaden wariant nie pasuje', () => {
    expect(resolveTextRef([{ when: ['flag:x'], text: 't.x' }], () => false)).toBeNull();
  });
});

describe('fillTemplate', () => {
  it('podstawia znane zmienne i zostawia nieznane', () => {
    expect(fillTemplate('Bierzesz {acc}. {nieznane}', { acc: 'kartkę' })).toBe('Bierzesz kartkę. {nieznane}');
  });

  it('nie dubluje kropki po nazwie zakończonej kropką', () => {
    expect(fillTemplate('Bierzesz {acc}.', { acc: 'kartkę od K.' })).toBe('Bierzesz kartkę od K.');
    expect(fillTemplate('Masz: {lista}.', { lista: 'latarka, kartka od K.' })).toBe('Masz: latarka, kartka od K.');
    expect(fillTemplate('{name} mówi.', { name: 'K.' })).toBe('K. mówi.');
  });
});
