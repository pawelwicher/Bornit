// Jak pokazać nową grafikę. Nowa lokacja wczytuje się z taśmy, a inny wariant tego samego miejsca
// (tajniak odszedł, kartka podniesiona) pojawia się od razu, bo gracz nigdzie nie poszedł.

/** Grafika na ekranie: lokacja i adres obrazu. */
export interface SceneShot {
  readonly location: string;
  readonly src: string;
}

/** `tape`: wczytywanie od góry z pasami. `swap`: nowy obraz od razu w miejsce starego. */
export type SceneChange = 'tape' | 'swap';

export function sceneChange(shown: SceneShot | null, next: SceneShot): SceneChange {
  return shown !== null && shown.location === next.location ? 'swap' : 'tape';
}
