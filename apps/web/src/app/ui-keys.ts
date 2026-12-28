// Teksty interfejsu, których używa przeglądarka. Teksty gry przychodzą z serwera, a te są potrzebne
// także wtedy, gdy serwer nie działa. tools/export-web-assets.ts zapisuje je z content/texts/pl/ui.md
// do public/ui.json, a test treści (tests/content.spec.ts) sprawdza, że wszystkie istnieją.
// Plik bez importów: czyta go też Node w narzędziach.

export const WEB_UI_KEYS = [
  't.ui.tytul',
  't.ui.wskazowka_ekran',
  't.ui.polecenie',
  't.ui.podtytul',
  't.ui.menu_dalej',
  't.ui.menu_nowa',
  't.ui.menu_pytanie',
  't.ui.menu_tak',
  't.ui.menu_nie',
  't.ui.intro_klawisze',
  't.ui.serwer_nie_odpowiada',
  't.ui.gra_od_nowa',
  't.ui.brak_grafiki',
  't.ui.blad_serwera',
  't.ui.dalej',
  't.ui.nowa_gra',
  't.ui.slowa_nowej_gry',
  't.ui.dzwiek_wlaczony',
  't.ui.dzwiek_ciszej',
  't.ui.dzwiek_wylaczony',
] as const;

export type UiKey = (typeof WEB_UI_KEYS)[number];
export type UiTexts = Readonly<Record<UiKey, string>>;
