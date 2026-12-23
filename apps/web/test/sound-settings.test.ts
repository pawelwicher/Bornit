import { describe, expect, it } from 'vitest';
import { LEVEL_TEXT, LEVEL_VOLUME, SOUND_STORAGE_KEY, SoundSettings } from '../src/app/audio/settings';
import type { KeyValueStorage } from '../src/app/game.store';

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('ustawienia dźwięku (F2)', () => {
  it('domyślnie włączony; F2 przełącza: ciszej, wyłączony, znowu włączony, i zapisuje wybór', () => {
    const storage = memoryStorage();
    const settings = new SoundSettings(storage);
    expect(settings.level()).toBe('on');
    expect([settings.cycle(), settings.cycle(), settings.cycle()]).toEqual(['quiet', 'off', 'on']);
    expect(settings.changes()).toBe(3);
    settings.cycle();
    expect(storage.data.get(SOUND_STORAGE_KEY)).toBe('quiet');
    expect(new SoundSettings(storage).level()).toBe('quiet');
  });

  it('zły albo niedostępny zapis: dźwięk włączony, a gra działa dalej', () => {
    expect(new SoundSettings(memoryStorage({ [SOUND_STORAGE_KEY]: 'głośno' })).level()).toBe('on');
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error('zablokowane');
      },
      setItem: () => {
        throw new Error('zablokowane');
      },
    };
    const settings = new SoundSettings(broken);
    expect(settings.level()).toBe('on');
    expect(settings.cycle()).toBe('quiet');
    expect(new SoundSettings(null).level()).toBe('on');
  });

  it('każdy poziom ma głośność i napis do nagłówka', () => {
    expect(LEVEL_VOLUME).toEqual({ on: 1, quiet: 0.35, off: 0 });
    expect(Object.values(LEVEL_TEXT)).toEqual(['t.ui.dzwiek_wlaczony', 't.ui.dzwiek_ciszej', 't.ui.dzwiek_wylaczony']);
  });
});
