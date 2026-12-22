// Pliki dla klienta w przeglądarce (apps/web/public), generowane z repozytorium:
// - ui.json: teksty interfejsu z content/texts/pl/ui.md (klucze z apps/web/src/app/ui-keys.ts),
// - fonts/: font Press Start 2P z licencją OFL (tools/graphics/fonts).
// Wynik nie trafia do repozytorium (.gitignore), robi go npm run dev przed startem klienta.
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readContent, REPO_ROOT } from '@bornit/content';
import { loadWorld, uiText, type World } from '@bornit/engine';
import { WEB_UI_KEYS } from '../../apps/web/src/app/ui-keys.ts';

export const WEB_PUBLIC = path.join(REPO_ROOT, 'apps', 'web', 'public');
const FONTS = path.join(REPO_ROOT, 'tools', 'graphics', 'fonts');

export function webUiTexts(world: World): Record<string, string> {
  return Object.fromEntries(WEB_UI_KEYS.map((key) => [key, uiText(world, key)]));
}

/** Zapisuje pliki i zwraca ich ścieżki. */
export function exportWebAssets(outDir = WEB_PUBLIC, world: World = loadWorld(readContent())): string[] {
  const written: string[] = [];
  mkdirSync(path.join(outDir, 'fonts'), { recursive: true });
  const ui = path.join(outDir, 'ui.json');
  writeFileSync(ui, `${JSON.stringify(webUiTexts(world), null, 2)}\n`, 'utf8');
  written.push(ui);
  for (const file of readdirSync(FONTS).filter((f) => f.endsWith('.ttf') || f === 'OFL.txt')) {
    const target = path.join(outDir, 'fonts', file);
    copyFileSync(path.join(FONTS, file), target);
    written.push(target);
  }
  return written;
}
