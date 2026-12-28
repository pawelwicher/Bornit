import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { loadOpening, loadUiTexts } from './app/ui-texts';

// #dzwieki: strona odsłuchu dźwięków zamiast gry (osobny plik, gracz go nie pobiera).
const fetchFn = globalThis.fetch.bind(globalThis);
const start = location.hash === '#dzwieki'
  ? import('./app/audio/sound-board').then((m) => bootstrapApplication(m.SoundBoard))
  : Promise.all([loadUiTexts(fetchFn), loadOpening(fetchFn)]).then(([ui, opening]) => bootstrapApplication(App, appConfig(ui, opening)));
start.catch((err: unknown) => console.error(err));
