// Formatowanie gry w terminalu: nagłówek, zawijanie, kolory i teksty interfejsu.
import { describe, expect, it } from 'vitest';
import { loadWorld, type TurnText } from '@bornit/engine';
import { readContent } from '../tools/lib/read-content.ts';
import {
  formatClock, formatHeader, formatTexts, painter, UI_KEYS, uiList, uiText, wrap,
} from '../tools/lib/terminal.ts';

const plain = painter(false);
const world = loadWorld(readContent());
const days = uiList(world, 't.ui.dni_tygodnia');

describe('nagłówek', () => {
  it('data i godzina jak na makiecie ekranu', () => {
    expect(formatClock('1987-11-28T08:15', days)).toBe('SOBOTA 28.11.1987  8:15');
    expect(formatClock('1987-11-29T23:05', days)).toBe('NIEDZIELA 29.11.1987  23:05');
  });

  it('nazwa lokacji wielkimi literami z lewej, czas z prawej, razem 78 znaków', () => {
    const [line, rule] = formatHeader('Aleja garaży, Katanga', 'SOBOTA 28.11.1987  8:20', plain);
    expect(line).toMatch(/^ALEJA GARAŻY, KATANGA +SOBOTA 28\.11\.1987 {2}8:20$/);
    expect(line).toHaveLength(78);
    expect(rule).toBe('─'.repeat(78));
  });
});

describe('teksty tury', () => {
  it('zawija do szerokości, bez dzielenia słów', () => {
    const lines = wrap('Dwa rzędy blaszanych drzwi ciągną się aż do topoli.', 20);
    expect(lines).toEqual(['Dwa rzędy blaszanych', 'drzwi ciągną się aż', 'do topoli.']);
    expect(wrap('— A, sąsiad. Ty, a ten twój kolega', 16, '  ')).toEqual(['— A, sąsiad. Ty,', '  a ten twój', '  kolega']);
  });

  it('opis lokacji to jeden akapit, wypowiedź ma wcięcie, cytat osobny wiersz', () => {
    const texts: TurnText[] = [
      { kind: 'description', key: 't.a', text: 'Twój warsztat.' },
      { kind: 'description', key: 't.b', text: 'Na podłodze leży kartka.' },
      { kind: 'quote', key: 't.c', text: 'Ołówkiem:\n„GIEŁDA, SOBOTA.”' },
      { kind: 'speech', key: 't.d', text: '— K.? Od tygodnia go nie widziałem.', speaker: 'henryk' },
    ];
    expect(formatTexts(texts, plain, 24)).toEqual([
      'Twój warsztat. Na', 'podłodze leży kartka.',
      'Ołówkiem:', '„GIEŁDA, SOBOTA.”',
      '— K.? Od tygodnia go nie', '  widziałem.',
    ]);
  });

  it('koloruje paletą grafiki, a cytat jest biały', () => {
    const lines = formatTexts([{ kind: 'quote', key: 't.c', text: 'Ołówkiem:\n„K.”' }], painter(true));
    expect(lines[0]).toBe('\x1b[38;2;201;199;205mOłówkiem:\x1b[0m');
    expect(lines[1]).toBe('\x1b[38;2;242;239;233m„K.”\x1b[0m');
  });
});

describe('teksty interfejsu', () => {
  it('istnieją wszystkie, których używa gra w terminalu', () => {
    expect(UI_KEYS.filter((k) => world.texts[k] === undefined)).toEqual([]);
    expect(days).toHaveLength(7);
    expect(uiList(world, 't.ui.slowa_wyjscia')).toContain('koniec');
  });

  it('podstawia zmienne', () => {
    expect(uiText(world, 't.ui.brak_ollamy', { adres: 'http://x:1' })).toContain('http://x:1');
  });
});
