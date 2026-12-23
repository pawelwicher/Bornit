// Głośność gry: włączony, ciszej, wyłączony. Klawisz F2 przełącza po kolei, a wybór zostaje
// w localStorage. Zwykła klasa na sygnałach, testowana w Vitest.
import { signal, type Signal, type WritableSignal } from '@angular/core';
import type { KeyValueStorage } from '../game.store';
import type { UiKey } from '../ui-keys';

export type SoundLevel = 'on' | 'quiet' | 'off';

export const SOUND_STORAGE_KEY = 'bornit.dzwiek';

const ORDER: readonly SoundLevel[] = ['on', 'quiet', 'off'];

/** Głośność całości dla każdego poziomu. „Ciszej” to około −9 dB. */
export const LEVEL_VOLUME: Readonly<Record<SoundLevel, number>> = { on: 1, quiet: 0.35, off: 0 };

/** Napis w nagłówku po naciśnięciu F2. */
export const LEVEL_TEXT: Readonly<Record<SoundLevel, UiKey>> = {
  on: 't.ui.dzwiek_wlaczony', quiet: 't.ui.dzwiek_ciszej', off: 't.ui.dzwiek_wylaczony',
};

export class SoundSettings {
  private readonly storage: KeyValueStorage | null;
  private readonly levelSignal: WritableSignal<SoundLevel>;
  private readonly changesSignal = signal(0);

  readonly level: Signal<SoundLevel>;
  /** Ile razy gracz przełączył dźwięk: nagłówek pokazuje wtedy na chwilę napis. */
  readonly changes: Signal<number> = this.changesSignal.asReadonly();

  constructor(storage: KeyValueStorage | null) {
    this.storage = storage;
    this.levelSignal = signal(this.load());
    this.level = this.levelSignal.asReadonly();
  }

  /** Następny poziom (F2). */
  cycle(): SoundLevel {
    const next = ORDER[(ORDER.indexOf(this.levelSignal()) + 1) % ORDER.length] ?? 'on';
    this.levelSignal.set(next);
    this.changesSignal.update((n) => n + 1);
    try {
      this.storage?.setItem(SOUND_STORAGE_KEY, next);
    } catch {
      // Bez zapisu: po odświeżeniu dźwięk wróci do domyślnego.
    }
    return next;
  }

  private load(): SoundLevel {
    try {
      const saved = this.storage?.getItem(SOUND_STORAGE_KEY);
      return ORDER.find((l) => l === saved) ?? 'on';
    } catch {
      return 'on';
    }
  }
}
