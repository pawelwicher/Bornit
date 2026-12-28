// Katalog dźwięków przeglądarki. Silnik podaje tylko id dźwięku tła lokacji (`ambient`) i id
// pojedynczych dźwięków tury (efekt `sound`), a tu jest, z czego się składają. Dźwięk tła to zestaw
// warstw z głośnościami: przy zmianie lokacji wspólne warstwy grają dalej, a reszta przechodzi
// płynnie. Id muszą się zgadzać z listami `audio` w content/world/game.json (pilnuje tego
// tests/content.spec.ts). Plik bez importów: czyta go też test treści w Node.

/** Warstwy dźwięku tła. Każda gra w pętli; przepisy są w layers.ts. */
export const LAYER_IDS = [
  'pad', 'ruch', 'gwar', 'dron', 'wiatr', 'rzeka', 'wnetrze', 'zegar', 'dudnienie', 'wentylacja', 'kapanie', 'woda',
  'elektronika', 'tony', 'melodia', 'serce', 'dzwonek', 'dzwonek_daleko',
] as const;

export type LayerId = (typeof LAYER_IDS)[number];
/** Warstwy i ich głośność (1: pełna). */
export type LayerMix = Readonly<Partial<Record<LayerId, number>>>;

/** Dźwięki tła z game.json (`audio.ambients`). */
export const AMBIENTS = {
  // Ekran tytułowy: noc nad miastem i pomruk spod ziemi.
  tytul: { dron: 0.8, wiatr: 0.6, dudnienie: 0.6 },
  // Akt I: Lubin.
  garaz: { wnetrze: 1, ruch: 0.35 },
  miasto_dzien: { pad: 0.8, ruch: 1 },
  gielda: { pad: 0.5, ruch: 0.8, gwar: 1 },
  miasto_wieczor: { dron: 1, wiatr: 0.7, ruch: 0.35 },
  rzeka: { pad: 0.6, rzeka: 1, ruch: 0.3 },
  rzeka_wieczor: { dron: 0.8, wiatr: 0.6, rzeka: 1 },
  wzgorze: { wiatr: 0.8, dron: 0.3 },
  budka: { wnetrze: 0.6, ruch: 0.5 },
  budka_dzwoni: { wnetrze: 0.6, ruch: 0.5, dzwonek: 1 },
  rynek_dzwoni: { pad: 0.8, ruch: 1, dzwonek_daleko: 1 },
  rynek_dzwoni_wieczor: { dron: 1, wiatr: 0.7, ruch: 0.35, dzwonek_daleko: 1 },
  biuro: { wnetrze: 0.7, zegar: 1, ruch: 0.2 },
  stacja: { dron: 0.7, wiatr: 0.5, dudnienie: 0.8 },
  // Akt II: kopalnia.
  winda: { dudnienie: 1, wentylacja: 0.6 },
  kopalnia: { wentylacja: 1, dudnienie: 0.4 },
  kopalnia_cisza: { kapanie: 1 },
  kopalnia_telefon: { kapanie: 1, dzwonek_daleko: 0.8 },
  kopalnia_woda: { kapanie: 0.7, woda: 1 },
  pracownia_za_drzwiami: { kapanie: 0.8, elektronika: 0.35 },
  pracownia: { elektronika: 1, tony: 1, kapanie: 0.3 },
  pracownia_wolny: { elektronika: 1, wentylacja: 0.5, melodia: 1 },
  pracownia_zalana: { woda: 0.8, elektronika: 0.5, kapanie: 0.6 },
  szyb: { wiatr: 0.6, kapanie: 0.8 },
  // Epilog: rynek o świcie.
  swit_dzwoni: { wiatr: 0.5, dron: 0.4, ruch: 0.2, dzwonek_daleko: 1 },
  swit_snieg: { wiatr: 0.6, dron: 0.3 },
  swit_kolejka: { wiatr: 0.4, dron: 0.4, ruch: 0.3, gwar: 0.35 },
} as const satisfies Record<string, LayerMix>;

export type AmbientId = keyof typeof AMBIENTS;

/**
 * Pojedyncze dźwięki z game.json (`audio.sounds`) i ich długość w sekundach. Dźwięki jednej tury
 * grają po kolei, a nowe tło w tym samym miejscu czeka, aż przebrzmią (telefon w budce dzwoni
 * dopiero po pisku modemu).
 */
export const SOUNDS = {
  wybieranie: { duration: 4.6 },
  modem: { duration: 3.4 },
  drzwi_garazu: { duration: 1.6 },
  winda: { duration: 8 },
  wstrzas: { duration: 5 },
  telefon_daleko: { duration: 6.5 },
  silnik: { duration: 6.5 },
  zamek: { duration: 2.4 },
  pukanie: { duration: 5 },
  dzwignia: { duration: 3.2 },
  dzwignia_iskry: { duration: 3.4 },
  wylacznik: { duration: 3 },
  bornit: { duration: 5.5 },
  woda: { duration: 5.5 },
  bulgot: { duration: 3 },
} as const satisfies Record<string, { duration: number }>;

export type SoundId = keyof typeof SOUNDS;

export function isAmbientId(id: string): id is AmbientId {
  return Object.hasOwn(AMBIENTS, id);
}

export function isSoundId(id: string): id is SoundId {
  return Object.hasOwn(SOUNDS, id);
}
