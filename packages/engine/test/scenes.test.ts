import { describe, expect, it } from 'vitest';
import {
  createInitialState, currentScene, loadWorld, sceneName, sceneRefPaths, startGame, validateWorld, type ContentBundle,
  type GameState,
} from '@bornit/engine';
import { fixtureBundle } from './fixtures/world.ts';

/** Podwórze z trzema grafikami: brama otwarta, dozorca przy bramie, puste. */
function bundle(): ContentBundle {
  const b = fixtureBundle();
  b.locations.find((l) => l.id === 'podworze')!.scene = [
    { when: ['flag:brama_otwarta'], scene: 'scenes/podworze_otwarta.png' },
    { when: ['here:dozorca', 'time<2000-01-02T06:00'], scene: 'scenes/podworze_noc_dozorca.png' },
    { scene: 'scenes/podworze.png' },
  ];
  return b;
}

const messages = (b: ContentBundle) => validateWorld(loadWorld(b)).map((i) => `${i.level}: ${i.where}: ${i.message}`);

describe('grafika lokacji', () => {
  const world = loadWorld(bundle());
  const at = (change: (s: GameState) => void = () => {}) => {
    const s = createInitialState(world);
    s.location = 'podworze';
    change(s);
    return currentScene(world, s);
  };

  it('wybiera pierwszy wariant ze spełnionymi warunkami: stan, postać na miejscu, czas', () => {
    expect(at()).toBe('scenes/podworze_noc_dozorca.png');
    expect(at((s) => { s.npcs['dozorca'] = null; })).toBe('scenes/podworze.png');
    expect(at((s) => { s.time = '2000-01-02T06:00'; })).toBe('scenes/podworze.png');
    expect(at((s) => { s.flags['brama_otwarta'] = true; })).toBe('scenes/podworze_otwarta.png');
  });

  it('jedna grafika bez wariantów, brak grafiki i wynik tury z bieżącym wariantem', () => {
    const s = createInitialState(world);
    expect(currentScene(world, s)).toBeNull();
    expect(startGame(world, { ...s, location: 'podworze' }).location.scene).toBe('scenes/podworze_noc_dozorca.png');
    const plain = loadWorld(fixtureBundle());
    expect(currentScene(plain, { ...createInitialState(plain), location: 'podworze' })).toBe('scenes/podworze.png');
  });

  it('nazwa grafiki ze ścieżki i lista wszystkich grafik lokacji', () => {
    expect(sceneName('scenes/rynek_zmierzch.png')).toBe('rynek_zmierzch');
    expect(sceneName('scenes/../secrets.json')).toBeNull();
    expect(sceneName('scenes/Rynek.png')).toBeNull();
    expect(sceneRefPaths(world.locations['podworze']!.scene)).toEqual([
      'scenes/podworze_otwarta.png', 'scenes/podworze_noc_dozorca.png', 'scenes/podworze.png',
    ]);
    expect(sceneRefPaths(null)).toEqual([]);
  });

  it('walidacja: poprawne warianty bez uwag, a złe ścieżki, warunki, kolejność i nazwy wykryte', () => {
    expect(messages(bundle())).toEqual([]);
    const b = bundle();
    const loc = (id: string) => b.locations.find((l) => l.id === id)!;
    loc('podworze').scene = [
      { scene: 'scenes/podworze.png' },
      { when: ['flag:brama_otwarta', 'kiedys'], scene: 'grafika/podworze.jpg' },
    ];
    loc('ogrod').scene = 'scenes/podworze.png';
    loc('piwnica').scene = [];
    expect(messages(b)).toEqual([
      'error: lokacja piwnica: pusta lista grafik: bez grafiki pomiń pole scene',
      'error: lokacja podworze: grafika scenes/podworze.png bez warunków zasłania następne warianty: musi być ostatnia',
      'error: lokacja podworze: grafika „grafika/podworze.jpg” musi mieć postać scenes/<nazwa>.png, nazwa w snake_case',
      'error: lokacja podworze, grafika grafika/podworze.jpg: zły warunek „kiedys”',
      'warning: lokacja podworze: ostatnia grafika grafika/podworze.jpg ma warunki: lokacja może zostać bez grafiki',
    ]);
  });

  it('walidacja: ta sama grafika w dwóch lokacjach jest dozwolona', () => {
    const b = bundle();
    b.locations.find((l) => l.id === 'ogrod')!.scene = 'scenes/podworze.png';
    expect(messages(b)).toEqual([]);
  });
});
