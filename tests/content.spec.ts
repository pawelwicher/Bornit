// Prawdziwe dane gry z content/ muszą się wczytać i przejść walidację.
import { describe, expect, it } from 'vitest';
import { buildScope, createInitialState, loadWorld, startGame, validateWorld } from '@bornit/engine';
import { readContent } from '@bornit/content';

const world = loadWorld(readContent());

describe('dane gry', () => {
  it('nie mają błędów', () => {
    const errors = validateWorld(world).filter((i) => i.level === 'error');
    expect(errors).toEqual([]);
  });

  it('mają tylko znane ostrzeżenia', () => {
    // Nowe ostrzeżenie trzeba albo naprawić, albo świadomie dopisać tutaj.
    const warnings = validateWorld(world).filter((i) => i.level === 'warning').map((i) => i.message);
    expect(warnings).toEqual([]);
  });

  it('gra zaczyna się w garażu 117 w sobotę o 8:15', () => {
    const s = createInitialState(world);
    const start = startGame(world, s);
    expect(start.location).toEqual({ id: 'garaz_117', name: 'Garaż 117', scene: 'scenes/garaz_117.png' });
    expect(start.hud.time).toBe('1987-11-28T08:15');
    expect(start.texts[0]?.text).toMatch(/^Twój warsztat\./);
  });

  it('plan pracowni jest ukryty, a garaż 341 i giełda nieznane na starcie', () => {
    const s = createInitialState(world);
    s.location = 'garaz_341';
    expect(buildScope(world, s).visible.map((o) => o.id)).not.toContain('plan_pracowni');
    s.location = 'aleja_przed_117';
    // Z alei widać miejsca w mieście, które zna każdy w Lubinie, ale nie te, o których gracz jeszcze nie wie.
    expect(buildScope(world, s).exits.map((e) => e.id)).toEqual(['wejdz', 'rynek', 'park_jesionowy', 'wzgorze_zamkowe']);
  });
});
