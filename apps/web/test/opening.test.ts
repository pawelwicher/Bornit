import { describe, expect, it } from 'vitest';
import { INTRO_CHARS_PER_SECOND, Opening } from '../src/app/opening';
import type { OpeningData } from '../src/app/opening-data';

const page = (n: number) => ({ scene: `/opening/${n}.png`, location: `l${n}`, text: `Tekst numer ${n}.`, ambient: `tlo${n}` });
const DATA: OpeningData = {
  title: { image: 't.png', lift: 'w.png', motion: { lift: { x: 0, top: 0, bottom: 9 }, lamp: { x: 0, y: 0 }, windows: [], dark: '#000' }, ambient: 'tytul' },
  pages: [page(1), page(2)],
};

function opening(hasSave: boolean, data = DATA) {
  const started: string[] = [];
  return { o: new Opening({ data, hasSave, start: (kind) => void started.push(kind) }), started };
}
const actions = (o: Opening) => o.menu().map((m) => m.action);

describe('ekran tytułowy', () => {
  it('bez zapisu: sama „Nowa gra”, Enter otwiera intro, a gra jeszcze nie rusza', () => {
    const { o, started } = opening(false);
    expect([o.phase(), actions(o), o.sound()?.ambient, o.page()]).toEqual(['title', ['new'], 'tytul', null]);
    expect(o.key('Enter')).toBe(true);
    expect([o.phase(), o.page()?.scene, o.sound()?.ambient]).toEqual(['intro', '/opening/1.png', 'tlo1']);
    expect(started).toEqual([]);
  });

  it('z zapisem: „Graj dalej” jest pierwsze i wraca prosto do gry, bez intra', () => {
    const { o, started } = opening(true);
    expect(actions(o)).toEqual(['continue', 'new']);
    o.key('Enter');
    expect([o.phase(), o.page(), o.sound()]).toEqual(['game', null, null]);
    expect(started).toEqual(['continue']);
  });

  it('z zapisem: „Nowa gra” najpierw pyta, a domyślna odpowiedź i Esc niczego nie kasują', () => {
    const { o, started } = opening(true);
    for (const answer of ['Enter', 'Escape']) {
      o.key('ArrowRight');
      o.key('Enter');
      expect([o.phase(), actions(o), o.selected()]).toEqual(['confirm', ['back', 'confirm'], 0]);
      o.key(answer);
      expect([o.phase(), o.selected()]).toEqual(['title', 0]);
    }
    o.choose(1);
    o.choose(1);
    expect(o.phase()).toBe('intro');
    expect(started).toEqual([]);
  });

  it('strzałki chodzą w kółko, a inne klawisze nic nie robią', () => {
    const { o } = opening(true);
    o.key('ArrowUp');
    expect(o.selected()).toBe(1);
    o.key('ArrowDown');
    expect(o.selected()).toBe(0);
    expect([o.key('a'), o.key('F2'), o.key('Escape'), o.phase()]).toEqual([false, false, false, 'title']);
  });
});

describe('intro', () => {
  it('Enter pokazuje cały tekst, potem następny obraz, a po ostatnim zaczyna grę', () => {
    const { o, started } = opening(false);
    o.key('Enter');
    expect(o.type(1000 / INTRO_CHARS_PER_SECOND)).toBe(true);
    expect(o.shown()).toBe(1);
    o.key('Enter');
    expect([o.shown(), o.page()?.location]).toEqual([DATA.pages[0]!.text.length, 'l1']);
    o.key('Enter');
    expect([o.shown(), o.page()?.location]).toEqual([0, 'l2']);
    expect(o.type(60_000)).toBe(false);
    o.key('Enter');
    expect(started).toEqual(['new']);
    // Ostatni obraz zostaje, dopóki serwer nie poda grafiki z gry.
    expect([o.phase(), o.page()?.location, o.sound()]).toEqual(['game', 'l2', null]);
    expect(o.key('Enter')).toBe(false);
    expect(started).toEqual(['new']);
  });

  it('Esc pomija całość, a bez obrazów gra zaczyna się od razu', () => {
    const skipped = opening(false);
    skipped.o.key('Enter');
    skipped.o.key('Escape');
    expect([skipped.o.phase(), skipped.started]).toEqual(['game', ['new']]);
    const bare = opening(false, { ...DATA, pages: [] });
    bare.o.key('Enter');
    expect([bare.o.phase(), bare.started]).toEqual(['game', ['new']]);
  });
});
