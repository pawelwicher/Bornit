import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@bornit/protocol';
import {
  activeCard, addLine, applyEvent, cardStops, colorOf, EMPTY_LOG, isGameLog, logEnd, restartLog, trimLog, type GameLog,
} from '../src/app/log';
import { advance } from '../src/app/typewriter';

const apply = (events: ServerEvent[], log: GameLog = EMPTY_LOG) => events.reduce(applyEvent, log);
const turn: ServerEvent = {
  type: 'turn', moved: false, sounds: [], shake: false,
  view: {
    location: { id: 'garaz_117', name: 'Garaż 117' }, time: '1987-11-28T08:15', clock: 'SOBOTA 28.11.1987  8:15', heat: null, scene: null,
    ambient: null, ended: false,
  },
};
const text = (block: number, t: string, kind: 'description' | 'speech' | 'quote' = 'description'): ServerEvent => ({
  type: 'text', block, kind, text: t,
});
const card = (block: number, t: string): ServerEvent => ({ type: 'text', block, kind: 'card', text: t });

describe('dziennik', () => {
  it('zdania jednego fragmentu tury łączą się w akapit, nowy fragment to nowy akapit', () => {
    const log = apply([turn, text(0, 'Twój warsztat.'), text(0, 'Na stole telewizor.'), text(1, '— Dzień dobry.', 'speech')]);
    expect(log.paragraphs.map((p) => [p.tone, p.text])).toEqual([
      ['description', 'Twój warsztat. Na stole telewizor.'],
      ['speech', '— Dzień dobry.'],
    ]);
  });

  it('blok 0 następnej tury nie dopisuje się do poprzedniej', () => {
    const log = apply([turn, text(0, 'Pierwsza.'), turn, text(0, 'Druga.')]);
    expect(log.paragraphs.map((p) => p.text)).toEqual(['Pierwsza.', 'Druga.']);
  });

  it('\\n zaczyna nowy akapit w tym samym fragmencie, następne zdanie dopisuje się do ostatniego', () => {
    const log = apply([turn, text(0, 'Kartka.\n\n„GIEŁDA, SOBOTA.”', 'quote'), text(0, 'K.', 'quote')]);
    expect(log.paragraphs.map((p) => p.text)).toEqual(['Kartka.', '„GIEŁDA, SOBOTA.” K.']);
  });

  it('polecenie gracza i komunikaty to osobne akapity', () => {
    let log = apply([turn, text(0, 'Opis.')]);
    log = addLine(log, 'echo', '> rozejrzyj się');
    log = apply([turn, text(0, 'Opis.'), { type: 'notice', text: '(Bielik nie zdążył.)' }], log);
    expect(log.paragraphs.map((p) => p.tone)).toEqual(['description', 'echo', 'description', 'notice']);
  });

  it('każdy akapit wie, od którego znaku dziennika się zaczyna, także po przycięciu', () => {
    const log = apply([turn, text(0, 'Raz.'), text(1, 'Dwa.'), text(2, 'Trzy.')]);
    expect(log.paragraphs.map((p) => p.start)).toEqual([0, 4, 8]);
    const trimmed = trimLog(log, 2);
    expect(trimmed.paragraphs.map((p) => p.start)).toEqual([4, 8]);
    expect(logEnd(trimmed.paragraphs)).toBe(13);
    expect(apply([text(2, 'Cztery.')], trimmed).paragraphs.map((p) => p.start)).toEqual([4, 8]);
  });

  it('kolory jak na makiecie: cytat w całości biały, wypowiedź niebieska, polecenie żółte', () => {
    let log = apply([turn, text(0, 'Opis.'), text(1, '„GIEŁDA, SOBOTA.”', 'quote'), text(2, '— A, sąsiad.', 'speech')]);
    log = addLine(log, 'echo', '> „cytat”');
    log = addLine(log, 'error', 'Serwer gry nie odpowiada.');
    expect(log.paragraphs.map(colorOf)).toEqual(['g5', 'white', 'sky', 'och3', 'red3']);
  });

  it('plansza z ostatniej tury: wiersze i miejsce w dzienniku', () => {
    const sleep = apply([turn, card(0, 'Piątek, 4 grudnia 1987\n\nBarbórka'), text(1, 'Budzisz się.')]);
    expect(activeCard(sleep)).toEqual({ lines: ['Piątek, 4 grudnia 1987', 'Barbórka'], start: 0 });
    // Na stacji plansza przychodzi po opisie.
    const station = apply([turn, text(0, 'Stacja nocą.'), card(1, 'Piątek, 4 grudnia 1987, 22:10\n\nKoniec aktu I')]);
    expect(activeCard(station)).toEqual({ lines: ['Piątek, 4 grudnia 1987, 22:10', 'Koniec aktu I'], start: 12 });
    expect(activeCard(apply([turn, text(0, 'Opis.')]))).toBeNull();
  });

  it('plansza znika przy następnym poleceniu i w następnej turze, komunikat jej nie zasłania', () => {
    const sleep = apply([turn, card(0, 'Piątek\n\nBarbórka'), text(1, 'Budzisz się.')]);
    expect(activeCard(addLine(sleep, 'notice', '(Bielik nie zdążył.)'))?.lines).toEqual(['Piątek', 'Barbórka']);
    expect(activeCard(addLine(sleep, 'echo', '> wyjdź'))).toBeNull();
    expect(activeCard(apply([turn, text(0, 'Aleja.')], sleep))).toBeNull();
    // Przycięty dziennik: plansza bez pierwszych wierszy dalej jest planszą.
    expect(activeCard(trimLog(sleep, 2))).toEqual({ lines: ['Barbórka'], start: 6 });
  });

  it('kilka plansz w jednej turze: po kolei, a maszyna czeka przed następną', () => {
    // „Pisk.” (0–5), zakończenie (5–26), dedykacja od 26.
    const end = apply([turn, text(0, 'Pisk.'), card(1, 'Wolny BORNIT\n\nTelefony.'), card(2, 'Pamięci ofiar\n\nDedykacja.')]);
    expect(cardStops(end)).toEqual([26]);
    expect(activeCard(end, 5)).toBeNull();
    expect(activeCard(end, 6)).toEqual({ lines: ['Wolny BORNIT', 'Telefony.'], start: 5 });
    // Maszyna czeka na początku dedykacji: na scenie dalej zakończenie.
    expect(activeCard(end, 26)?.lines[0]).toBe('Wolny BORNIT');
    expect(activeCard(end, 27)).toEqual({ lines: ['Pamięci ofiar', 'Dedykacja.'], start: 26 });
    // Po odświeżeniu maszyna stoi na końcu: na scenie ostatnia plansza.
    expect(activeCard(end)?.lines[0]).toBe('Pamięci ofiar');
    // Jedna plansza w turze: maszyna nie czeka.
    expect(cardStops(apply([turn, card(0, 'Piątek\n\nBarbórka'), text(1, 'Budzisz się.')]))).toEqual([]);
    expect(cardStops(addLine(end, 'echo', '> rozejrzyj się'))).toEqual([]);
  });

  it('nowa gra: czysty dziennik, ale pozycje i numery akapitów liczą się dalej, więc maszyna pisze ją od początku', () => {
    // Koniec gry: „Pisk.” (0–5), zakończenie (5–26). Maszyna stoi na końcu, w 26.
    const old = apply([turn, text(0, 'Pisk.'), card(1, 'Wolny BORNIT\n\nTelefony.')]);
    const fresh = restartLog(old, 'notice', 'Wskazówka.');
    expect(fresh.paragraphs).toEqual([{ id: old.nextId, tone: 'notice', text: 'Wskazówka.', start: 26 }]);
    const game = apply([turn, text(0, 'Twój warsztat.')], fresh);
    expect(game.paragraphs.map((p) => p.start)).toEqual([26, 36]);
    expect(activeCard(game)).toBeNull();
    // Komunikat maszyna przeskakuje, a opis garażu pisze znak po znaku (400 znaków na sekundę).
    expect(advance(game.paragraphs, 26, 10)).toBe(40);
  });

  it('sprawdza kształt dziennika z localStorage', () => {
    expect(isGameLog(apply([turn, text(0, 'Opis.')]))).toBe(true);
    expect(isGameLog({ paragraphs: [{ id: 1, tone: 'bzdura', text: 'x', start: 0 }], turn: 1, nextId: 2 })).toBe(false);
    expect(isGameLog(null)).toBe(false);
  });
});
