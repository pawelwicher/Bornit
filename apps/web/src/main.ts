import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { loadUiTexts } from './app/ui-texts';

// #dzwieki: strona odsłuchu dźwięków zamiast gry (osobny plik, gracz go nie pobiera).
const start = location.hash === '#dzwieki'
  ? import('./app/audio/sound-board').then((m) => bootstrapApplication(m.SoundBoard))
  : loadUiTexts(globalThis.fetch.bind(globalThis)).then((ui) => bootstrapApplication(App, appConfig(ui)));
start.catch((err: unknown) => console.error(err));
