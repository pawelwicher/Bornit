// Zapis gier na dysk (docs/projekt.md, „Zakończenia i epilog”, decyzja 4). Po każdej turze serwer
// zapisuje grę do saves/<id>.json, a gdy przeglądarka zapyta o grę, której nie ma w pamięci (restart
// serwera, dawno nieużywana karta), wczytuje ją z dysku. Jedna gra na kartę, bez slotów i bez poleceń
// „zapisz” i „wczytaj”. Plik ma pełny stan gry, więc nigdy nie trafia do przeglądarki.
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { STATE_VERSION, type GameState, type World } from '@bornit/engine';

/** Wersja pliku zapisu. Wersję samego stanu gry pilnuje silnik (`GameState.version`). */
export const SAVE_FORMAT = 1;
/** Tyle najnowszych zapisów zostaje na dysku. Starsze serwer usuwa przy nowej grze. */
export const KEEP_SAVES = 100;

const ID = /^[0-9a-f-]{36}$/;

export interface SavedGame {
  format: typeof SAVE_FORMAT;
  id: string;
  /** Kiedy zapisano (ISO, czas rzeczywisty, nie zegar gry). */
  savedAt: string;
  state: GameState;
  /** Grafiki, które gracz już widział (serwer wydaje tylko je). */
  seenScenes: string[];
}

/** Miejsce na zapisy. Testy podstawiają własne. */
export interface SaveStore {
  /** Zapis gry albo null, gdy go nie ma albo nie da się go przeczytać. */
  load(id: string): Promise<SavedGame | null>;
  store(game: SavedGame): Promise<void>;
  /** Usuwa zapisy poza `keep` najnowszymi. */
  prune(keep: number): Promise<void>;
}

export class FileSaves implements SaveStore {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  async load(id: string): Promise<SavedGame | null> {
    // Id idzie do ścieżki pliku, więc tylko w postaci, jaką nadaje serwer.
    if (!ID.test(id)) return null;
    try {
      const saved = JSON.parse(await readFile(this.file(id), 'utf8')) as Partial<SavedGame>;
      if (saved.format !== SAVE_FORMAT || saved.id !== id || typeof saved.state !== 'object' || saved.state === null) return null;
      const seen = Array.isArray(saved.seenScenes) ? saved.seenScenes.filter((s): s is string => typeof s === 'string') : [];
      return { format: SAVE_FORMAT, id, savedAt: String(saved.savedAt ?? ''), state: saved.state, seenScenes: seen };
    } catch {
      return null;
    }
  }

  async store(game: SavedGame): Promise<void> {
    if (!ID.test(game.id)) throw new Error(`złe id gry: ${game.id}`);
    await mkdir(this.dir, { recursive: true });
    const file = this.file(game.id);
    const tmp = `${file}.tmp`;
    const data = `${JSON.stringify(game)}\n`;
    // Najpierw plik obok, potem podmiana: przerwany zapis nie psuje poprzedniego.
    await writeFile(tmp, data, 'utf8');
    try {
      await rename(tmp, file);
    } catch {
      // Windows nie podmieni pliku, który ktoś właśnie czyta (np. antywirus): wtedy zapis wprost.
      await writeFile(file, data, 'utf8');
      await rm(tmp, { force: true });
    }
  }

  async prune(keep: number): Promise<void> {
    let names: string[];
    try {
      names = (await readdir(this.dir)).filter((n) => ID.test(n.replace(/\.json$/, '')) && n.endsWith('.json'));
    } catch {
      return;
    }
    if (names.length <= keep) return;
    const files = await Promise.all(names.map(async (n) => ({ n, t: (await stat(path.join(this.dir, n))).mtimeMs })));
    files.sort((a, b) => b.t - a.t);
    await Promise.all(files.slice(keep).map((f) => rm(path.join(this.dir, f.n), { force: true })));
  }

  private file(id: string): string {
    return path.join(this.dir, `${id}.json`);
  }
}

/**
 * Czy zapis pasuje do tej wersji gry. Stan ze starszej wersji silnika albo z lokacją, której już
 * nie ma w danych, się nie wczyta: gracz zaczyna od nowa i dostaje o tym komunikat.
 */
export function usableSave(world: World, saved: SavedGame): boolean {
  const s = saved.state as Partial<GameState>;
  return s.version === STATE_VERSION && typeof s.location === 'string' && s.location in world.locations
    && typeof s.flags === 'object' && typeof s.items === 'object' && typeof s.time === 'string';
}
