// Kontrakt między serwerem gry (apps/server) a przeglądarką (apps/web).
// Do przeglądarki trafia tylko to, co gracz widzi na ekranie: nigdy stan gry, dane świata,
// odpowiedź parsera ani decyzje strażnika. Tura płynie jako NDJSON: jedno zdarzenie w wierszu.

/** Najdłuższe polecenie gracza (znaki). */
export const MAX_INPUT = 120;

/** Rodzaj tekstu, jak TurnText.kind w silniku. `card`: plansza, np. „Piątek, 4 grudnia 1987”. */
export type TextKind = 'description' | 'narration' | 'quote' | 'speech' | 'system' | 'card';

/** Poziom temperatury w HUD-zie: od niego zależy kolor liczby (progi w game.json). */
export type HeatLevel = 'normal' | 'warm' | 'hot';

/** To, co widać na ekranie poza tekstem: lokacja, czas, temperatura i grafika. */
export interface View {
  location: { id: string; name: string };
  /** Czas gry, np. `1987-11-28T08:15`. */
  time: string;
  /** Czas do nagłówka, np. `SOBOTA 28.11.1987  8:15`. */
  clock: string;
  /** Temperatura w pełnych °C (akt II), wcześniej null. */
  heat: { celsius: number; level: HeatLevel } | null;
  /** Adres grafiki lokacji albo null, gdy jej jeszcze nie ma. */
  scene: string | null;
  /** Dźwięk tła lokacji (id z game.json, np. `miasto_noc`) albo null: cisza. */
  ambient: string | null;
  /** Gra się skończyła: zostaje ekran końca i można zacząć nową. */
  ended: boolean;
}

export type ServerEvent =
  /** Nowa gra: id sesji, które klient podaje w kolejnych turach. */
  | { type: 'start'; session: string }
  /**
   * Początek tury: widok po decyzji silnika. `moved`: gracz wszedł do nowej lokacji (nagłówek, grafika).
   * `sounds`: pojedyncze dźwięki tej tury (id z game.json), `shake`: obraz ma drgnąć (wstrząs).
   */
  | { type: 'turn'; view: View; moved: boolean; sounds: string[]; shake: boolean }
  /**
   * Zdanie albo cały tekst autorski. `block` rośnie z każdym fragmentem tury: nowy blok to nowy akapit.
   * `speaker`: id postaci przy wypowiedziach.
   */
  | { type: 'text'; block: number; kind: TextKind; text: string; speaker?: string }
  /** Komunikat pod tekstem tury, np. że Bielik nie zdążył. */
  | { type: 'notice'; text: string }
  /** Koniec tury: można wysłać następne polecenie. */
  | { type: 'end' }
  /** Błąd serwera w trakcie tury (komunikat dla gracza). */
  | { type: 'error'; text: string };

/** POST /api/games/:id/turns */
export interface TurnRequest {
  input: string;
}

/** GET /api/games/:id: bieżący widok, np. po odświeżeniu strony. */
export interface GameSnapshot {
  session: string;
  view: View;
}

/** Odpowiedź z błędem (4xx, 5xx). */
export interface ErrorResponse {
  error: string;
}
