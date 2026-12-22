import { describe, expect, it } from 'vitest';
import { CommandHistory } from '../src/app/history';

describe('historia poleceń', () => {
  it('strzałki chodzą po poleceniach, a za ostatnim wraca zaczęte', () => {
    const h = new CommandHistory();
    h.push('rozejrzyj się');
    h.push('wyjdź');
    expect(h.up('zapy')).toBe('wyjdź');
    expect(h.up('wyjdź')).toBe('rozejrzyj się');
    expect(h.up('rozejrzyj się')).toBeNull();
    expect(h.down()).toBe('wyjdź');
    expect(h.down()).toBe('zapy');
    expect(h.down()).toBeNull();
  });

  it('to samo polecenie dwa razy z rzędu zapisuje się raz i lista ma limit', () => {
    const h = new CommandHistory(['a', 'b', 'c'], 3);
    h.push('c');
    h.push('d');
    expect(h.entries).toEqual(['b', 'c', 'd']);
  });
});
