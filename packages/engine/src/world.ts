// Typy świata gry: dane z content/world/*.json (…Def) i świat po wczytaniu (World).
// Pliki JSON mają pola opcjonalne, a load.ts uzupełnia je wartościami domyślnymi,
// więc reszta silnika pracuje na pełnych obiektach.

export type Id = string;
/** Klucz tekstu autorskiego z content/texts/pl/*.md, np. `t.garaz_117.opis`. */
export type TextKey = string;
/**
 * Warunek (napis):
 * - `flag:x`, `has:przedmiot`, `here:obiekt`, `at:lokacja`, każdy także z `!` na początku,
 * - `money>=500`, `money<500`: pieniądze gracza w złotych,
 * - `time>=16:00`, `time<16:00`: godzina dnia gry; `time>=1987-12-04T22:47`: pełny czas,
 * - `value=hasło`: to, co gracz podał w poleceniu (kwota, numer, hasło), bez wielkości liter,
 *   spacji i znaków przestankowych. Kilka wartości oddziela kreska: `value=20031963|20 marca 1963`.
 *   Tylko w regułach, bo tylko tam jest polecenie,
 * - `since:tapniecie>=30`, `since:tapniecie<30`: ile tur minęło od znacznika (efekt `mark`).
 *   Bez znacznika oba są fałszywe,
 * - `temp>=40`, `temp<40`: temperatura w °C (akt II). Bez temperatury oba są fałszywe,
 * - `count:aparat>=1`, `count:aparat<1`: licznik (efekt `counter`), nieustawiony ma wartość 0.
 */
export type Condition = string;

/** Wariant tekstu: pierwszy z listy, którego warunki są spełnione, wygrywa. */
export interface TextVariant {
  when?: Condition[];
  text: TextKey;
}
export type TextRef = TextKey | TextVariant[];

/**
 * Wariant grafiki lokacji, np. rynek o zmierzchu albo giełda bez tajniaka. Jak przy tekstach wygrywa
 * pierwszy wariant ze spełnionymi warunkami, więc ten bez warunków stoi na końcu. Ścieżka ma postać
 * `scenes/<nazwa>.png`, a nazwa jest wspólna dla całego świata (serwer podaje grafikę po nazwie).
 */
export interface SceneVariant {
  when?: Condition[];
  scene: string;
}
export type SceneRef = string | SceneVariant[];

/**
 * Wariant dźwięku tła lokacji, np. szum wentylacji, który po tąpnięciu cichnie. Wybór jak przy
 * grafikach: pierwszy wariant ze spełnionymi warunkami. Id z listy `audio.ambients` w game.json.
 */
export interface AmbientVariant {
  when?: Condition[];
  ambient: Id;
}
export type AmbientRef = Id | AmbientVariant[];

/** Specjalne „miejsce” przedmiotu: ekwipunek gracza. */
export const INVENTORY = 'inventory';

// ---------- Dane z plików JSON ----------

export interface GameDef {
  start: { location: Id; time: string };
  minutesPerTurn: number;
  flags?: string[];
  /** Pieniądze gracza na starcie, w złotych. */
  money?: number;
  /**
   * Progi temperatury dla HUD-u w °C: od `warm` liczba na ekranie zmienia kolor na ostrzegawczy,
   * od `hot` na alarmowy. Same progi nic nie robią w świecie, od tego są zdarzenia z `temp>=`.
   */
  heatLevels?: { warm: number; hot: number };
  /**
   * Dźwięki, które umie zagrać przeglądarka: tła lokacji (`ambient`) i pojedyncze efekty (efekt `sound`).
   * Dane mogą używać tylko tych id, więc literówka wychodzi w walidacji, a nie w ciszy na ekranie.
   */
  audio?: { ambients: Id[]; sounds: Id[] };
  /** Ekran tytułowy i intro przed nową grą. Silnik tylko sprawdza te dane, pokazuje je klient. */
  opening?: OpeningDef;
}

export interface OpeningDef {
  /** Dźwięk tła ekranu tytułowego (id z `audio.ambients`) albo null: cisza. */
  ambient: Id | null;
  /** Obrazy intra po kolei: grafika `scenes/<nazwa>.png`, tekst i dźwięk tła. */
  pages: { scene: string; text: TextKey; ambient: Id | null }[];
}

export interface VerbDef {
  id: Id;
  /** Opis dla promptu parsera LLM. */
  description: string;
  /** Formy dla obu parserów: szybki zna tylko je, a dla Bielika to przykłady w prompcie. */
  forms: string[];
  /**
   * Czego czasownik potrzebuje w najprostszym poleceniu: niczego („rozejrzyj się”), jednej rzeczy
   * („weź latarkę”), wyjścia („idź na rynek”) albo trwającej rozmowy („do widzenia”). Takie polecenia
   * rozumie szybki parser. Bez tego pola czasownik wymaga narzędzia, celu, kwoty albo słów
   * do rozmówcy i zawsze idzie do Bielika.
   */
  simple?: VerbNeeds;
}

export const VERB_NEEDS = ['none', 'object', 'exit', 'partner'] as const;
export type VerbNeeds = (typeof VERB_NEEDS)[number];

export interface ExitDef {
  to: Id;
  /** Dopóki niespełnione, gracz nie wie o wyjściu (nie trafia ono nawet do promptu). */
  visibleWhen?: Condition[];
  /** Wyjście znane, ale zablokowane, dopóki warunek nie jest spełniony. */
  when?: Condition[];
  /** Tekst, gdy `when` jest niespełnione. */
  else?: TextKey;
  /** Ile minut zajmuje przejście (zamiast zwykłej minuty tury). */
  minutes?: number;
  /**
   * Przedmioty, przez które prowadzi to wyjście: „wspinaj się po drabinie” to dla parsera `idz`
   * z obiektem drabina i bez kierunku, a silnik bierze wtedy wyjście z tym przedmiotem w `via`.
   */
  via?: Id[];
  /** Ustawia silnik: wyjście dorobione z `travel` lokacji docelowej, nie pisze się go w danych. */
  travel?: true;
}

/**
 * Miejsce w mieście, do którego gracz dojdzie z każdego innego miejsca w mieście („idź na giełdę”).
 * Silnik dopisuje takie wyjścia sam (load.ts), więc nie trzeba ich wymieniać w każdej lokacji.
 */
export interface TravelDef {
  /** Ile minut trwa droga. */
  minutes: number;
  /** Dopóki niespełnione, gracz nie zna tego miejsca. */
  knownWhen?: Condition[];
  /** Miejsce znane, ale gracz jeszcze nie może tam pójść. */
  when?: Condition[];
  /** Tekst, gdy `when` jest niespełnione. */
  else?: TextKey;
  /**
   * Do miejsca da się dojść z miasta, ale z niego już nie ma drogi po mieście, np. stacja:
   * stąd dalej tylko do kopalni. Zwykłe wyjścia lokacji działają jak zawsze.
   */
  oneWay?: true;
}

/** Efekty przy wejściu do lokacji, przed jej opisem, np. skok zegara do 16:00. */
export interface EnterDef {
  when?: Condition[];
  effects: Effect[];
}

export interface LocationDef {
  id: Id;
  name: string;
  aliases?: string[];
  scene?: SceneRef;
  text: TextRef;
  exits?: Record<Id, Id | ExitDef>;
  objects?: Id[];
  npcs?: Id[];
  /** Bielik tu milczy: gracz widzi tylko teksty autorskie (Wzgórze Zamkowe, wydruki). */
  scriptOnly?: boolean;
  /** Odpowiedź na akcje bez reguły i bez własnego zachowania czasownika, np. „Stoisz chwilę w milczeniu”. */
  defaultText?: TextKey;
  /** Miejsce w mieście, dostępne z innych miejsc w mieście. */
  travel?: TravelDef;
  /**
   * Gracz wie o tym miejscu, choć tu nie był i nie widzi do niego wyjścia (np. Pracownia nr 7,
   * gdy głos w słuchawce każe tam iść). Bez tego pola o miejscu mówi tylko odwiedziny i wyjścia.
   */
  knownWhen?: Condition[];
  /** Każdy blok ze spełnionym `when` działa przy wejściu, w kolejności. Bez `goto`. */
  onEnter?: EnterDef[];
  /** Dźwięk tła (obszar gry, np. `miasto_noc`), jeden albo warianty. */
  ambient?: AmbientRef;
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
  /** Cena w złotych: przedmiot można kupić od `seller`. */
  price?: number;
  /** Cena, poniżej której sprzedawca nie zejdzie. Jest tylko w silniku: bez niej cena jest stała. */
  minPrice?: number;
  /** Kto sprzedaje: postać albo przedmiot (np. stragan), który musi być w zasięgu. */
  seller?: Id;
  /** Komu i za ile gracz może ten przedmiot sprzedać. */
  sellTo?: { buyer: Id; price: number };
  /** Efekty po zakupie, w tej samej turze, np. sprzedawca dokłada gazetę. */
  onBuy?: Effect[];
  /** Efekty po sprzedaży, np. ktoś odchodzi od stoiska. */
  onSell?: Effect[];
}

/** Faza osobowości postaci. Obowiązuje pierwsza faza, której `until` jest jeszcze niespełnione. */
export interface NpcPhaseDef {
  id: Id;
  /** Faza się kończy, gdy warunek jest spełniony. Ostatnia faza zwykle go nie ma. */
  until?: Condition;
  /** Prompt postaci w tej fazie: ścieżka w content/, np. `prompts/henryk.md`. */
  prompt: string;
}

/** Fakt, który postać zna i może powiedzieć, gdy warunek jest spełniony. */
export interface NpcFactDef {
  id: Id;
  /** Tekst autorski faktu (wiedza postaci, nie wypowiedź). */
  text: TextKey;
  /** Bez warunku postać zna fakt od początku. */
  revealWhen?: Condition[];
}

/** Temat rozmowy, który postać rozpoznaje. Parser wskazuje go z zamkniętej listy, a reguły reagują. */
export interface NpcTopicDef {
  id: Id;
  name: string;
  aliases?: string[];
  /** Temat trafia do promptu parsera dopiero, gdy gracz o nim wie (zasada: w prompcie tylko wiedza gracza). */
  when?: Condition[];
}

/** Argument przeciw kłamstwu postaci, który gracz może podać w rozmowie własnymi słowami. */
export interface NpcArgumentDef {
  id: Id;
  /** Co gracz musi powiedzieć: jedno zdanie do pytania tak/nie dla modelu, nie tekst dla gracza. */
  claim: string;
  /** Gracz ma podstawy, żeby to powiedzieć (np. sam pukał w ścianę). Wcześniej argument się nie liczy. */
  when?: Condition[];
  /** Odpowiedź na ten argument, dopóki jest ich mniej niż `needed`. */
  effects: Effect[];
}

export interface NpcArgumentsDef {
  /** Prompt oceny: ścieżka w content/. `{{argument}}` to `claim`. */
  prompt: string;
  /** Kiedy argumenty w ogóle się liczą, np. dopóki maska nie opadła. */
  when?: Condition[];
  /** Ile różnych argumentów potrzeba. */
  needed: number;
  /** Co się dzieje przy ostatnim potrzebnym argumencie, zamiast jego własnych efektów. */
  effects: Effect[];
  /** Kolejność to kolejność pytań do modelu: liczy się pierwszy rozpoznany. */
  list: NpcArgumentDef[];
}

export interface NpcDef {
  id: Id;
  name: string;
  acc?: string;
  aliases?: string[];
  text: TextRef;
  hereText?: TextRef;
  /** Fazy osobowości. Postać bez faz nie mówi głosem Bielika: jej wypowiedzi idą dosłownie. */
  phases?: NpcPhaseDef[];
  facts?: NpcFactDef[];
  /**
   * Wypowiedź, gdy postać nie może odpowiedzieć sama (Bielik zawiódł, strażnik odrzucił, brak Ollamy).
   * Może mieć warianty, np. inną, gdy gracz już zna fakt z rozmowy.
   */
  fallbackText?: TextRef;
  /** Tekst na pożegnanie: „Pan Henryk macha ręką…”. Bez niego gra mówi ogólnie, że rozmowa skończona. */
  farewell?: TextKey;
  memory?: { lastExchanges: number };
  topics?: NpcTopicDef[];
  arguments?: NpcArgumentsDef;
  /**
   * Postać przez telefon (dyspozytor): nie stoi w żadnej lokacji, a pojawia się przy graczu,
   * gdy zaczyna się rozmowa z nią, i znika, gdy rozmowa się kończy (odłożona słuchawka, wyjście).
   */
  phone?: boolean;
  /**
   * Postać pisze na ekranie (BORNIT przy terminalu): gra pokazuje jej wypowiedzi wielkimi literami,
   * i te od Bielika, i teksty autorskie. Teksty, prompty i pamięć rozmowy zostają zwykłe.
   */
  uppercase?: boolean;
}

export type Effect =
  | { text: TextKey }
  /** Tekst do pokazania dosłownie, jak treść kartki przy „przeczytaj”. */
  | { quote: TextKey }
  /** Wypowiedź postaci, zawsze dosłownie. Od siebie postać mówi tylko w wolnej rozmowie (`improvise`). */
  | { say: { npc: Id; text: TextKey } }
  /** Zaczyna rozmowę: następne polecenia bez obiektu trafiają do tej postaci (np. tajniak zaczepia gracza). */
  | { startTalk: Id }
  /** Kończy rozmowę: następne polecenia nie trafiają już domyślnie do rozmówcy. */
  | { endTalk: true }
  | { setFlag: string }
  | { clearFlag: string }
  | { take: Id }
  | { drop: Id }
  | { moveItem: { item: Id; to: Id | null } }
  | { goto: Id }
  /** Pełny czas (`1987-12-04T08:00`) albo godzina dnia (`16:00`). Zegar nigdy nie cofa się. */
  | { setTime: string }
  /** Przenosi postać do lokacji albo usuwa ją z gry (null). */
  | { moveNpc: { npc: Id; to: Id | null } }
  /** Dodaje pieniądze (ujemne: zabiera, najwyżej do zera). */
  | { money: number }
  /** Plansza na całym ekranie, np. „Piątek, 4 grudnia 1987”. Zawsze dosłownie. */
  | { card: TextKey }
  /** Postać odpowiada od siebie (Bielik), np. po regule, która tylko ustawiła flagę. */
  | { improvise: Id }
  | { overlay: { scene: string; layer: string } }
  /** Pojedynczy dźwięk w przeglądarce, np. dzwonek telefonu. Id z listy `audio.sounds` w game.json. */
  | { sound: Id }
  /** Wstrząs: obraz w przeglądarce drga i na chwilę ciemnieje. */
  | { shake: true }
  /**
   * Koniec gry: zakończenie o tym id. Reszta efektów tej tury jeszcze działa (plansza, dedykacja),
   * a każde następne polecenie dostaje już tylko komunikat o końcu gry.
   */
  | { end: Id }
  /** Znacznik tury, np. tąpnięcie: od niego liczą się warunki `since:tapniecie>=30`. */
  | { mark: Id }
  /**
   * Temperatura (akt II): `set` ustawia ją od razu, `perTurn` mówi, o ile rośnie po każdej zrozumianej
   * turze (ujemne: spada). Pole pominięte zostaje bez zmian, np. wentylacja zmienia samo tempo.
   * `set: null` wyłącza temperaturę (wyjście na powierzchnię): znika z HUD-u i przestaje rosnąć.
   */
  | { heat: { set?: number | null; perTurn?: number } }
  /** Licznik, np. powietrze w aparacie: `set` ustawia wartość, `add` dodaje (ujemne: odejmuje). */
  | { counter: { id: Id; set?: number; add?: number } }
  /** Punkt zapisu: stan po tej turze. Omdlenie (`restore`) wraca do ostatniego. */
  | { checkpoint: Id }
  /** Powrót do ostatniego punktu zapisu, np. po omdleniu z upału. Kolejne efekty i zdarzenia tej tury przepadają. */
  | { restore: true }
  /** Postać idzie z graczem: przechodzi z nim do każdej lokacji, aż do `unfollow` albo `moveNpc`. */
  | { follow: Id }
  | { unfollow: Id };

export interface RuleDef {
  id: Id;
  verb: Id | Id[];
  object?: Id;
  tool?: Id;
  target?: Id;
  /** Reguła działa tylko w tej lokacji. */
  at?: Id;
  /** Temat rozmowy z `topics` postaci. */
  topic?: Id;
  when?: Condition[];
  effects: Effect[];
  else?: Effect[];
}

/**
 * Zdarzenie (content/world/events.json): silnik sprawdza je po każdej zrozumianej turze
 * i wykonuje, gdy warunki są spełnione. Bez `repeat` zdarza się raz na grę.
 */
export interface EventDef {
  id: Id;
  when: Condition[];
  effects: Effect[];
  repeat?: boolean;
}

/**
 * Podpowiedź do jednej zagadki (content/world/hints.json). Na pytanie o grę silnik bierze pierwszą
 * zagadkę z listy, do której gracz już doszedł (`when`), a której jeszcze nie rozwiązał (`done`),
 * i pokazuje jej kolejny stopień: od kierunku, przez konkret, do rozwiązania. Bielik ich nie widzi.
 */
export interface HintDef {
  id: Id;
  /** Gracz doszedł do zagadki. Bez warunku od początku gry. */
  when?: Condition[];
  /** Zagadka rozwiązana, gdy wszystkie warunki są spełnione: podpowiedź już nie pada. */
  done: Condition[];
  /** Stopnie od najogólniejszego do rozwiązania (zwykle trzy). */
  texts: TextKey[];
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
  events?: EventDef[];
  hints?: HintDef[];
  secrets: SecretDef[];
  /** Pliki tekstów autorskich: nazwa (do komunikatów o błędach) i treść Markdown. */
  texts: { name: string; content: string }[];
}

// ---------- Świat po wczytaniu ----------

export interface Location {
  id: Id;
  name: string;
  aliases: string[];
  scene: SceneRef | null;
  text: TextRef;
  exits: Record<Id, ExitDef>;
  objects: Id[];
  npcs: Id[];
  scriptOnly: boolean;
  defaultText: TextKey | null;
  travel: TravelDef | null;
  knownWhen: Condition[];
  onEnter: EnterDef[];
  ambient: AmbientRef | null;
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
  price: number | null;
  minPrice: number | null;
  seller: Id | null;
  sellTo: { buyer: Id; price: number } | null;
  onBuy: Effect[];
  onSell: Effect[];
}

export interface NpcPhase {
  id: Id;
  until: Condition | null;
  prompt: string;
}

export interface NpcFact {
  id: Id;
  text: TextKey;
  revealWhen: Condition[];
}

export interface NpcArgument {
  id: Id;
  claim: string;
  when: Condition[];
  effects: Effect[];
}

export interface Npc {
  id: Id;
  name: string;
  acc: string;
  aliases: string[];
  text: TextRef;
  hereText: TextRef | null;
  phases: NpcPhase[];
  facts: NpcFact[];
  fallbackText: TextRef | null;
  farewell: TextKey | null;
  /** Ile ostatnich wymian postać pamięta. */
  memory: number;
  topics: { id: Id; name: string; aliases: string[]; when: Condition[] }[];
  arguments: { prompt: string; when: Condition[]; needed: number; effects: Effect[]; list: NpcArgument[] } | null;
  /** Postać przez telefon: jest przy graczu tylko w trakcie rozmowy. */
  phone: boolean;
  /** Wypowiedzi wielkimi literami (BORNIT na ekranie terminala). */
  uppercase: boolean;
}

export interface Rule {
  id: Id;
  verbs: Id[];
  object: Id | null;
  tool: Id | null;
  target: Id | null;
  at: Id | null;
  topic: Id | null;
  when: Condition[];
  effects: Effect[];
  else: Effect[] | null;
  /** Ile pól dopasowania podano (object, tool, target, at, topic). Bardziej szczegółowe reguły wygrywają. */
  specificity: number;
  /** Pozycja w rules.json, rozstrzyga remisy. */
  order: number;
}

export interface Secret {
  id: Id;
  patterns: RegExp[];
  activeUntil: Condition | null;
}

export interface GameEvent {
  id: Id;
  when: Condition[];
  effects: Effect[];
  repeat: boolean;
}

export interface Hint {
  id: Id;
  when: Condition[];
  done: Condition[];
  texts: TextKey[];
}

export interface World {
  game: Required<GameDef>;
  verbs: Record<Id, VerbDef>;
  locations: Record<Id, Location>;
  items: Record<Id, Item>;
  npcs: Record<Id, Npc>;
  rules: Rule[];
  events: GameEvent[];
  hints: Hint[];
  secrets: Secret[];
  texts: Record<TextKey, string>;
}
