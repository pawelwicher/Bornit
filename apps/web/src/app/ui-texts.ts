// Teksty interfejsu oraz ekran tytułowy z intrem w Angularze. Przychodzą z public/ui.json
// i public/opening.json przed startem aplikacji (main.ts), więc komponenty dostają je od razu, także gdy serwer gry nie działa.
import { InjectionToken } from '@angular/core';
import type { OpeningData } from './opening-data';
import { WEB_UI_KEYS, type UiTexts } from './ui-keys';

export const UI_TEXTS = new InjectionToken<UiTexts>('UI_TEXTS');
export const OPENING_DATA = new InjectionToken<OpeningData>('OPENING_DATA');

async function loadJson(fetchFn: typeof fetch, url: string): Promise<unknown> {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Brak ${url} (${res.status}). Pliki dla klienta zapisuje tools/export-web-assets.ts.`);
  return res.json();
}

export async function loadOpening(fetchFn: typeof fetch, url = '/opening.json'): Promise<OpeningData> {
  return (await loadJson(fetchFn, url)) as OpeningData;
}

export async function loadUiTexts(fetchFn: typeof fetch, url = '/ui.json'): Promise<UiTexts> {
  const data = (await loadJson(fetchFn, url)) as Record<string, unknown>;
  const missing = WEB_UI_KEYS.filter((k) => typeof data[k] !== 'string');
  if (missing.length) throw new Error(`W ${url} brakuje tekstów: ${missing.join(', ')}`);
  return data as UiTexts;
}
