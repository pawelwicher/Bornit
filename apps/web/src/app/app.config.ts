import { inject, provideBrowserGlobalErrorListeners, type ApplicationConfig } from '@angular/core';
import { SoundSettings } from './audio/settings';
import { WebAudioSound } from './audio/web-audio';
import { GameApi } from './game.api';
import { GameStore } from './game.store';
import type { OpeningData } from './opening-data';
import type { UiTexts } from './ui-keys';
import { OPENING_DATA, UI_TEXTS } from './ui-texts';

/** Bez dekoratorów w logice: usługi powstają tu, z fabryk. */
export function appConfig(ui: UiTexts, opening: OpeningData): ApplicationConfig {
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      { provide: UI_TEXTS, useValue: ui },
      { provide: OPENING_DATA, useValue: opening },
      { provide: GameApi, useFactory: () => new GameApi(globalThis.fetch.bind(globalThis)) },
      {
        provide: GameStore,
        useFactory: () => new GameStore({ server: inject(GameApi), ui: inject(UI_TEXTS), storage: localStorageOrNull() }),
      },
      { provide: SoundSettings, useFactory: () => new SoundSettings(localStorageOrNull()) },
      { provide: WebAudioSound, useFactory: () => new WebAudioSound() },
    ],
  };
}

function localStorageOrNull(): Storage | null {
  try {
    return globalThis.localStorage;
  } catch {
    // Przeglądarka z zablokowanym zapisem rzuca już przy odczycie localStorage.
    return null;
  }
}
