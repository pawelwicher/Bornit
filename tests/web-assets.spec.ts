// Pliki dla klienta w przeglądarce: teksty interfejsu z ui.md i font.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadWorld } from '@bornit/engine';
import { readContent } from '@bornit/content';
import { WEB_UI_KEYS } from '../apps/web/src/app/ui-keys.ts';
import { exportWebAssets } from '../tools/lib/web-assets.ts';

const world = loadWorld(readContent());
const out = mkdtempSync(path.join(os.tmpdir(), 'bornit-web-'));
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe('pliki dla przeglądarki', () => {
  it('wszystkie teksty klienta są w content/texts/pl/ui.md i nie mają zmiennych', () => {
    expect(WEB_UI_KEYS.filter((k) => world.texts[k] === undefined)).toEqual([]);
    expect(WEB_UI_KEYS.filter((k) => /\{\w+\}/.test(world.texts[k] ?? ''))).toEqual([]);
  });

  it('ui.json ma tylko teksty klienta, a obok leży font z licencją', () => {
    exportWebAssets(out, world);
    const ui = JSON.parse(readFileSync(path.join(out, 'ui.json'), 'utf8')) as Record<string, string>;
    expect(Object.keys(ui)).toEqual([...WEB_UI_KEYS]);
    expect(ui['t.ui.brak_grafiki']).toBe(world.texts['t.ui.brak_grafiki']);
    for (const f of ['PressStart2P-latin.ttf', 'PressStart2P-latin-ext.ttf', 'OFL.txt']) {
      expect(existsSync(path.join(out, 'fonts', f))).toBe(true);
    }
  });
});
