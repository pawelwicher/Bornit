import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { loadUiTexts } from './app/ui-texts';

loadUiTexts(globalThis.fetch.bind(globalThis))
  .then((ui) => bootstrapApplication(App, appConfig(ui)))
  .catch((err: unknown) => console.error(err));
