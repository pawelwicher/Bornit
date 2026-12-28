// Pliki dla klienta w przeglądarce (apps/web/public), generowane z repozytorium:
// - ui.json: teksty interfejsu z content/texts/pl/ui.md (klucze z apps/web/src/app/ui-keys.ts),
// - opening.json i opening/: ekran tytułowy (content/title) i intro (`opening` w game.json) z grafikami,
// - fonts/: font Press Start 2P z licencją OFL (tools/graphics/fonts).
// Wynik nie trafia do repozytorium (.gitignore), robi go npm run dev przed startem klienta.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { contentPath, readContent, REPO_ROOT } from '@bornit/content';
import { loadWorld, sceneRefPaths, uiText, type World } from '@bornit/engine';
import type { OpeningData, TitleMotion } from '../../apps/web/src/app/opening-data.ts';
import { WEB_UI_KEYS } from '../../apps/web/src/app/ui-keys.ts';

const WEB_PUBLIC = path.join(REPO_ROOT, 'apps', 'web', 'public');
const FONTS = path.join(REPO_ROOT, 'tools', 'graphics', 'fonts');

/** Pliki ekranu tytułowego w content/ (robi je tools/graphics/title.py). */
const TITLE_IMAGES = ['title/tytul.png', 'title/winda.png'] as const;
const TITLE_MOTION = 'title/tytul.json';
export const TITLE_FILES: readonly string[] = [...TITLE_IMAGES, TITLE_MOTION];

function openingData(world: World): OpeningData {
  const { ambient, pages } = world.game.opening;
  const [image, lift] = TITLE_IMAGES.map((f) => `/opening/${path.posix.basename(f)}`) as [string, string];
  return {
    title: { image, lift, motion: JSON.parse(readFileSync(contentPath(TITLE_MOTION), 'utf8')) as TitleMotion, ambient },
    pages: pages.map((p) => ({
      scene: `/opening/${path.posix.basename(p.scene)}`,
      // Po lokacji scena poznaje, że gra zaczyna się na tym samym obrazie, i nie wczytuje go drugi raz.
      location: Object.values(world.locations).find((l) => sceneRefPaths(l.scene).includes(p.scene))?.id ?? '',
      text: world.texts[p.text] ?? '',
      ambient: p.ambient,
    })),
  };
}

function webUiTexts(world: World): Record<string, string> {
  return Object.fromEntries(WEB_UI_KEYS.map((key) => [key, uiText(world, key)]));
}

/** Zapisuje pliki i zwraca ich ścieżki. */
export function exportWebAssets(outDir = WEB_PUBLIC, world: World = loadWorld(readContent())): string[] {
  const written: string[] = [];
  mkdirSync(path.join(outDir, 'fonts'), { recursive: true });
  const ui = path.join(outDir, 'ui.json');
  writeFileSync(ui, `${JSON.stringify(webUiTexts(world), null, 2)}\n`, 'utf8');
  written.push(ui);
  const opening = path.join(outDir, 'opening.json');
  writeFileSync(opening, `${JSON.stringify(openingData(world), null, 2)}\n`, 'utf8');
  written.push(opening);
  mkdirSync(path.join(outDir, 'opening'), { recursive: true });
  for (const file of new Set([...TITLE_IMAGES, ...world.game.opening.pages.map((p) => p.scene)])) {
    const target = path.join(outDir, 'opening', path.posix.basename(file));
    copyFileSync(contentPath(file), target);
    written.push(target);
  }
  for (const file of readdirSync(FONTS).filter((f) => f.endsWith('.ttf') || f === 'OFL.txt')) {
    const target = path.join(outDir, 'fonts', file);
    copyFileSync(path.join(FONTS, file), target);
    written.push(target);
  }
  return written;
}
