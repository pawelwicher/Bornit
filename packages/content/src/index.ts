// Czyta katalog content/ z dysku i oddaje go silnikowi jako ContentBundle.
// To jedyne miejsce, które zna układ plików; silnik dostaje gotowe dane. Używają go narzędzia,
// testy i serwer gry.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  ContentBundle, EventDef, GameDef, ItemDef, LocationDef, NpcDef, RuleDef, SecretDef, VerbDef, World,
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

export function readContent(contentDir = CONTENT_DIR, lang = 'pl'): ContentBundle {
  const world = (name: string) => path.join(contentDir, 'world', name);
  const textsDir = path.join(contentDir, 'texts', lang);
  return {
    game: readJson<GameDef>(world('game.json')),
    verbs: readJson<VerbDef[]>(world('verbs.json')),
    locations: readJson<LocationDef[]>(world('locations.json')),
    items: readJson<ItemDef[]>(world('items.json')),
    npcs: readJson<NpcDef[]>(world('npcs.json')),
    rules: readJson<RuleDef[]>(world('rules.json')),
    events: existsSync(world('events.json')) ? readJson<EventDef[]>(world('events.json')) : [],
    secrets: readJson<SecretDef[]>(path.join(contentDir, 'secrets.json')),
    texts: readdirSync(textsDir)
      .filter((f) => f.endsWith('.md'))
      .sort()
      .map((f) => ({ name: `texts/${lang}/${f}`, content: readFileSync(path.join(textsDir, f), 'utf8') })),
  };
}

/** Prompty faz postaci: ścieżka z npcs.json (np. `prompts/henryk.md`) → treść pliku. */
export function readNpcPrompts(world: World, contentDir = CONTENT_DIR): Record<string, string> {
  const out: Record<string, string> = {};
  for (const npc of Object.values(world.npcs)) {
    for (const phase of npc.phases) {
      out[phase.prompt] = readFileSync(contentPath(phase.prompt, contentDir), 'utf8').replace(/\r\n?/g, '\n');
    }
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
