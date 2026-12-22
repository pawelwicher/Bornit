import { inject, provideBrowserGlobalErrorListeners, type ApplicationConfig } from '@angular/core';
import { GameApi } from './game.api';
import { GameStore } from './game.store';
import type { UiTexts } from './ui-keys';
import { UI_TEXTS } from './ui-texts';

/** Bez dekoratorów w logice: usługi powstają tu, z fabryk. */
export function appConfig(ui: UiTexts): ApplicationConfig {
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      { provide: UI_TEXTS, useValue: ui },
      { provide: GameApi, useFactory: () => new GameApi(globalThis.fetch.bind(globalThis)) },
      {
        provide: GameStore,
        useFactory: () => new GameStore({ server: inject(GameApi), ui: inject(UI_TEXTS), storage: sessionStorageOrNull() }),
      },
    ],
  };
}

function sessionStorageOrNull(): Storage | null {
  try {
    return globalThis.sessionStorage;
  } catch {
    // Przeglądarka z zablokowanym zapisem rzuca już przy odczycie sessionStorage.
    return null;
  }
}
