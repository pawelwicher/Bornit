// Pliki dla klienta w przeglądarce: teksty interfejsu z ui.md, font i katalog dźwięków zgodny z game.json.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadWorld } from '@bornit/engine';
import { readContent } from '@bornit/content';
import { AMBIENTS, LAYER_IDS, SOUNDS } from '../apps/web/src/app/audio/catalog.ts';
import type { OpeningData } from '../apps/web/src/app/opening-data.ts';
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

  it('każdy dźwięk z game.json ma przepis w kliencie, a klient nie ma dźwięków spoza gry', () => {
    expect(Object.keys(AMBIENTS).sort()).toEqual([...world.game.audio.ambients].sort());
    expect(Object.keys(SOUNDS).sort()).toEqual([...world.game.audio.sounds].sort());
    // Każda warstwa gra w jakimś tle, poza biciem serca, które dokłada upał.
    const used = new Set(Object.values(AMBIENTS).flatMap((mix) => Object.keys(mix)));
    expect(LAYER_IDS.filter((l) => !used.has(l))).toEqual(['serce']);
  });

  it('opening.json: tytuł i intro z tekstami, a wszystkie grafiki leżą obok', () => {
    exportWebAssets(out, world);
    const opening = JSON.parse(readFileSync(path.join(out, 'opening.json'), 'utf8')) as OpeningData;
    expect(opening.pages.map((p) => p.text)).toEqual(['t.intro.miasto', 't.intro.garaz', 't.intro.kartka'].map((k) => world.texts[k]));
    // Ostatni obraz intra to pierwszy obraz gry, więc scena nie wczytuje go drugi raz.
    expect(opening.pages.at(-1)).toMatchObject({ location: world.game.start.location, scene: '/opening/garaz_117_kartka.png' });
    for (const url of [opening.title.image, opening.title.lift, ...opening.pages.map((p) => p.scene)]) {
      expect(existsSync(path.join(out, ...url.split('/'))), url).toBe(true);
    }
    const { lift } = opening.title.motion;
    expect(lift.bottom).toBeGreaterThan(lift.top);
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
