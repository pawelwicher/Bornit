// Teksty interfejsu w Angularze. Przychodzą z public/ui.json przed startem aplikacji (main.ts),
// więc komponenty dostają je od razu, także gdy serwer gry nie działa.
import { InjectionToken } from '@angular/core';
import { WEB_UI_KEYS, type UiTexts } from './ui-keys';

export const UI_TEXTS = new InjectionToken<UiTexts>('UI_TEXTS');

export async function loadUiTexts(fetchFn: typeof fetch, url = '/ui.json'): Promise<UiTexts> {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Brak ${url} (${res.status}). Teksty dla klienta zapisuje tools/export-web-assets.ts.`);
  const data = (await res.json()) as Record<string, unknown>;
  const missing = WEB_UI_KEYS.filter((k) => typeof data[k] !== 'string');
  if (missing.length) throw new Error(`W ${url} brakuje tekstów: ${missing.join(', ')}`);
  return data as UiTexts;
}
