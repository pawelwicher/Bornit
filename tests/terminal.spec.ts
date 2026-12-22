// Formatowanie gry w terminalu: nagłówek, zawijanie, kolory i teksty interfejsu.
import { describe, expect, it } from 'vitest';
import { loadWorld, type TurnText } from '@bornit/engine';
import { readContent } from '@bornit/content';
import {
  formatCard, formatClock, formatHeader, formatTexts, painter, TextFlow, UI_KEYS, uiList, uiText, wrap,
} from '../tools/lib/terminal.ts';

const plain = painter(false);
/** Tekst tury do testów formatowania: pola dla narratora nie mają tu znaczenia. */
const tt = (kind: TurnText['kind'], text: string, speaker?: string): TurnText => ({
  kind, key: 't.x', text, facts: [], narrate: false, voice: false, ...(speaker ? { speaker } : {}),
});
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

  it('w akcie II za zegarem stoi temperatura w kolorze poziomu', () => {
    const [line] = formatHeader('Korytarz z rurami', 'PIĄTEK 04.12.1987  23:05', plain, 78, { celsius: 31, level: 'normal' });
    expect(line).toMatch(/^KORYTARZ Z RURAMI +PIĄTEK 04\.12\.1987 {2}23:05 {2}31°C$/);
    expect(line).toHaveLength(78);
    const [hot] = formatHeader('Gniazdo', 'SOBOTA 05.12.1987  0:40', painter(true), 78, { celsius: 44, level: 'hot' });
    expect(hot).toContain('\x1b[38;2;196;69;58m  44°C');
  });
});

describe('teksty tury', () => {
  it('zawija do szerokości, bez dzielenia słów', () => {
    const lines = wrap('Dwa rzędy blaszanych drzwi ciągną się aż do topoli.', 20);
    expect(lines).toEqual(['Dwa rzędy blaszanych', 'drzwi ciągną się aż', 'do topoli.']);
    expect(wrap('— A, sąsiad. Ty, a ten twój kolega', 16, '  ')).toEqual(['— A, sąsiad. Ty,', '  a ten twój', '  kolega']);
  });

  it('opis lokacji to jeden akapit, wypowiedź ma wcięcie, cytat osobny wiersz', () => {
    const texts = [
      tt('description', 'Twój warsztat.'),
      tt('description', 'Na podłodze leży kartka.'),
      tt('quote', 'Ołówkiem:\n„GIEŁDA, SOBOTA.”'),
      tt('speech', '— K.? Od tygodnia go nie widziałem.', 'henryk'),
    ];
    expect(formatTexts(texts, plain, 24)).toEqual([
      'Twój warsztat. Na', 'podłodze leży kartka.',
      'Ołówkiem:', '„GIEŁDA, SOBOTA.”',
      '— K.? Od tygodnia go nie', '  widziałem.',
    ]);
  });

  it('koloruje paletą grafiki, a cytat jest biały', () => {
    const lines = formatTexts([tt('quote', 'Ołówkiem:\n„K.”')], painter(true));
    expect(lines[0]).toBe('\x1b[38;2;201;199;205mOłówkiem:\x1b[0m');
    expect(lines[1]).toBe('\x1b[38;2;242;239;233m„K.”\x1b[0m');
  });
});

describe('tekst płynący zdanie po zdaniu', () => {
  it('dokleja zdania do akapitu, zawija słowa, nowy blok to nowy akapit, wypowiedź z wcięciem', () => {
    let out = '';
    const flow = new TextFlow((s) => { out += s; }, plain, 24);
    flow.text({ block: 0, kind: 'description', text: 'Stoisz w garażu.' });
    flow.text({ block: 0, kind: 'description', text: 'Na podłodze leży kartka.' });
    flow.text({ block: 1, kind: 'speech', text: '— K.? Od tygodnia go nie widziałem.' });
    flow.text({ block: 2, kind: 'quote', text: 'Ołówkiem:\n„K.”' });
    flow.end();
    expect(out.split('\n')).toEqual([
      'Stoisz w garażu. Na', 'podłodze leży kartka.',
      '— K.? Od tygodnia go nie', '  widziałem.',
      'Ołówkiem:', '„K.”', '',
    ]);
  });
});

describe('plansza', () => {
  const rule = (n: number) => '─'.repeat(n);

  it('wiersze na środku między kreskami, z pustym wierszem przed i po', () => {
    expect(formatCard('Piątek, 4 grudnia 1987\n\nBarbórka', plain, 30)).toEqual([
      '', rule(30), '    Piątek, 4 grudnia 1987', '           Barbórka', rule(30), '',
    ]);
  });

  it('za długi wiersz zawija się i każdy kawałek stoi na środku', () => {
    const lines = formatCard('Piątek, 4 grudnia 1987, 22:10', plain, 20).slice(2, -2);
    expect(lines).toEqual(['     Piątek, 4', '   grudnia 1987,', '       22:10']);
  });

  it('tytuł żółty, reszta szara', () => {
    const [, , title, rest] = formatCard('Koniec\n\nAkt I', painter(true), 24);
    expect(title).toContain('\x1b[38;2;240;210;100mKoniec');
    expect(rest).toContain('\x1b[38;2;201;199;205mAkt I');
  });

  it('w tekstach tury i w tekście płynącym plansza przerywa akapity', () => {
    expect(formatTexts([tt('narration', 'Zasypiasz.'), tt('card', 'Piątek\n\nBarbórka'), tt('narration', 'Budzisz się.')], plain, 24))
      .toEqual(['Zasypiasz.', '', rule(24), '         Piątek', '        Barbórka', rule(24), '', 'Budzisz się.']);
    let out = '';
    const flow = new TextFlow((s) => { out += s; }, plain, 24);
    flow.text({ block: 0, kind: 'description', text: 'Stoisz na stacji.' });
    flow.text({ block: 1, kind: 'card', text: 'Koniec\n\nAkt I' });
    flow.text({ block: 2, kind: 'narration', text: 'Cisza.' });
    flow.end();
    expect(out.split('\n')).toEqual([
      'Stoisz na stacji.', '', rule(24), '         Koniec', '         Akt I', rule(24), '', 'Cisza.', '',
    ]);
    // Plansza na końcu tury: bez pustego wiersza pod spodem, bo odstęp po turze robi gra.
    out = '';
    const last = new TextFlow((s) => { out += s; }, plain, 24);
    last.text({ block: 0, kind: 'card', text: 'Koniec' });
    last.end();
    expect(out.split('\n')).toEqual(['', rule(24), '         Koniec', rule(24), '']);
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
