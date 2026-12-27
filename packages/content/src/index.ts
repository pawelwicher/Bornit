// Czyta katalog content/ z dysku i oddaje go silnikowi jako ContentBundle.
// To jedyne miejsce, które zna układ plików; silnik dostaje gotowe dane. Używają go narzędzia,
// testy i serwer gry.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  ContentBundle, EventDef, GameDef, HintDef, ItemDef, LocationDef, NpcDef, RuleDef, SecretDef, VerbDef, World,
} from '@bornit/engine';

export const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
export const CONTENT_DIR = path.join(REPO_ROOT, 'content');

function readJson<T>(file: string): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch (e) {
    throw new Error(`Nie da się przeczytać ${path.relative(REPO_ROOT, file)}: ${(e as Error).message}`, { cause: e });
  }
}

/**
 * Lista z pliku w content/world i z plików o tej samej nazwie w jego podkatalogach (np. `akt2/rules.json`),
 * po kolei: najpierw główny plik, potem podkatalogi alfabetycznie. Kolejność ma znaczenie dla reguł
 * i zdarzeń, więc akt II stoi za aktem I.
 */
function readList<T>(worldDir: string, name: string, required = true): T[] {
  const main = path.join(worldDir, name);
  const parts = readdirSync(worldDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(worldDir, d.name, name))
    .filter((f) => existsSync(f))
    .sort();
  const files = existsSync(main) || required ? [main, ...parts] : parts;
  return files.flatMap((f) => readJson<T[]>(f));
}

export function readContent(contentDir = CONTENT_DIR, lang = 'pl'): ContentBundle {
  const worldDir = path.join(contentDir, 'world');
  const textsDir = path.join(contentDir, 'texts', lang);
  return {
    game: readJson<GameDef>(path.join(worldDir, 'game.json')),
    verbs: readList<VerbDef>(worldDir, 'verbs.json'),
    locations: readList<LocationDef>(worldDir, 'locations.json'),
    items: readList<ItemDef>(worldDir, 'items.json'),
    npcs: readList<NpcDef>(worldDir, 'npcs.json'),
    rules: readList<RuleDef>(worldDir, 'rules.json'),
    events: readList<EventDef>(worldDir, 'events.json', false),
    hints: readList<HintDef>(worldDir, 'hints.json', false),
    secrets: readJson<SecretDef[]>(path.join(contentDir, 'secrets.json')),
    texts: readdirSync(textsDir)
      .filter((f) => f.endsWith('.md'))
      .sort()
      .map((f) => ({ name: `texts/${lang}/${f}`, content: readFileSync(path.join(textsDir, f), 'utf8') })),
  };
}

/** Prompty faz postaci i oceny argumentów: ścieżka z npcs.json (np. `prompts/henryk.md`) → treść pliku. */
export function readNpcPrompts(world: World, contentDir = CONTENT_DIR): Record<string, string> {
  const out: Record<string, string> = {};
  for (const npc of Object.values(world.npcs)) {
    const prompts = [...npc.phases, ...(npc.arguments ? [npc.arguments] : [])].map((p) => p.prompt);
    for (const prompt of prompts) out[prompt] = readFileSync(contentPath(prompt, contentDir), 'utf8').replace(/\r\n?/g, '\n');
  }
  return out;
}

/** Prompt z content/prompts, np. `parser` → content/prompts/parser.md. */
export function readPrompt(name: string, contentDir = CONTENT_DIR): string {
  return readFileSync(path.join(contentDir, 'prompts', `${name}.md`), 'utf8').replace(/\r\n?/g, '\n');
}

/** Plik w content/ dla ścieżki z danych świata, np. `scenes/garaz_117.png`. */
export function contentPath(relative: string, contentDir = CONTENT_DIR): string {
  return path.join(contentDir, ...relative.split('/'));
}
