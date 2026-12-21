// Typy świata gry: dane z content/world/*.json (…Def) i świat po wczytaniu (World).
// Pliki JSON mają pola opcjonalne, a load.ts uzupełnia je wartościami domyślnymi,
// więc reszta silnika pracuje na pełnych obiektach.

export type Id = string;
/** Klucz tekstu autorskiego z content/texts/pl/*.md, np. `t.garaz_117.opis`. */
export type TextKey = string;
/** Warunek: `flag:x`, `!flag:x`, `has:przedmiot`, `here:obiekt`, `at:lokacja` (także z `!`). */
export type Condition = string;

/** Wariant tekstu: pierwszy z listy, którego warunki są spełnione, wygrywa. */
export interface TextVariant {
  when?: Condition[];
  text: TextKey;
}
export type TextRef = TextKey | TextVariant[];

/** Specjalne „miejsce” przedmiotu: ekwipunek gracza. */
export const INVENTORY = 'inventory';

// ---------- Dane z plików JSON ----------

export interface GameDef {
  start: { location: Id; time: string };
  minutesPerTurn: number;
  flags?: string[];
}

export interface VerbDef {
  id: Id;
  /** Opis dla promptu parsera LLM. */
  description: string;
  /** Przykładowe formy dla promptu parsera LLM. */
  forms: string[];
}

export interface ExitDef {
  to: Id;
  /** Dopóki niespełnione, gracz nie wie o wyjściu (nie trafia ono nawet do promptu). */
  visibleWhen?: Condition[];
  /** Wyjście znane, ale zablokowane, dopóki warunek nie jest spełniony. */
  when?: Condition[];
  /** Tekst, gdy `when` jest niespełnione. */
  else?: TextKey;
}

export interface LocationDef {
  id: Id;
  name: string;
  aliases?: string[];
  scene?: string;
  text: TextRef;
  exits?: Record<Id, Id | ExitDef>;
  objects?: Id[];
  npcs?: Id[];
  /** Narrator i postacie tu milczą: gracz widzi tylko teksty autorskie (Wzgórze Zamkowe, wydruki). */
  scriptOnly?: boolean;
  /** Odpowiedź na akcje bez reguły i bez własnego zachowania czasownika, np. „Stoisz chwilę w milczeniu”. */
  defaultText?: TextKey;
}

export interface ItemDef {
  id: Id;
  name: string;
  /** Biernik do szablonów („Bierzesz {acc}.”). Domyślnie równy `name`. */
  acc?: string;
  aliases?: string[];
  text: TextRef;
  /** Zdanie dopisywane do opisu lokacji, dopóki przedmiot tam jest. */
  hereText?: TextRef;
  /** Co widać przy czytaniu. Pokazywane dosłownie. */
  readText?: TextRef;
  portable?: boolean;
  visibleWhen?: Condition[];
}

export interface NpcDef {
  id: Id;
  name: string;
  acc?: string;
  aliases?: string[];
  text: TextRef;
  hereText?: TextRef;
}

export type Effect =
  | { text: TextKey }
  | { say: { npc: Id; text: TextKey } }
  | { setFlag: string }
  | { clearFlag: string }
  | { take: Id }
  | { drop: Id }
  | { moveItem: { item: Id; to: Id | null } }
  | { goto: Id }
  | { setTime: string }
  | { overlay: { scene: string; layer: string } }
  | { sound: string };

export interface RuleDef {
  id: Id;
  verb: Id | Id[];
  object?: Id;
  tool?: Id;
  target?: Id;
  /** Reguła działa tylko w tej lokacji. */
  at?: Id;
  when?: Condition[];
  effects: Effect[];
  else?: Effect[];
}

/**
 * Sekret dla strażnika (content/secrets.json): wzorce, których wygenerowany tekst nie może
 * zawierać, dopóki gracz sam do nich nie dojdzie. Nigdy nie trafia do promptu.
 */
export interface SecretDef {
  id: Id;
  /** Wyrażenia regularne, bez rozróżniania wielkości liter. */
  patterns: string[];
  /** Sekret przestaje obowiązywać, gdy warunek jest spełniony. Bez warunku obowiązuje zawsze. */
  activeUntil?: Condition;
}

/** Treść katalogu content/ przekazana silnikowi. Silnik sam nie czyta plików. */
export interface ContentBundle {
  game: GameDef;
  verbs: VerbDef[];
  locations: LocationDef[];
  items: ItemDef[];
  npcs: NpcDef[];
  rules: RuleDef[];
  secrets: SecretDef[];
  /** Pliki tekstów autorskich: nazwa (do komunikatów o błędach) i treść Markdown. */
  texts: { name: string; content: string }[];
}

// ---------- Świat po wczytaniu ----------

export interface Location {
  id: Id;
  name: string;
  aliases: string[];
  scene: string | null;
  text: TextRef;
  exits: Record<Id, ExitDef>;
  objects: Id[];
  npcs: Id[];
  scriptOnly: boolean;
  defaultText: TextKey | null;
}

export interface Item {
  id: Id;
  name: string;
  acc: string;
  aliases: string[];
  text: TextRef;
  hereText: TextRef | null;
  readText: TextRef | null;
  portable: boolean;
  visibleWhen: Condition[];
}

export interface Npc {
  id: Id;
  name: string;
  acc: string;
  aliases: string[];
  text: TextRef;
  hereText: TextRef | null;
}

export interface Rule {
  id: Id;
  verbs: Id[];
  object: Id | null;
  tool: Id | null;
  target: Id | null;
  at: Id | null;
  when: Condition[];
  effects: Effect[];
  else: Effect[] | null;
  /** Ile pól dopasowania podano (object, tool, target, at). Bardziej szczegółowe reguły wygrywają. */
  specificity: number;
  /** Pozycja w rules.json, rozstrzyga remisy. */
  order: number;
}

export interface Secret {
  id: Id;
  patterns: RegExp[];
  activeUntil: Condition | null;
}

export interface World {
  game: Required<GameDef>;
  verbs: Record<Id, VerbDef>;
  locations: Record<Id, Location>;
  items: Record<Id, Item>;
  npcs: Record<Id, Npc>;
  rules: Rule[];
  secrets: Secret[];
  texts: Record<TextKey, string>;
}
