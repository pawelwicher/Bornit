// Kształt public/opening.json. Osobny plik bez importów, bo pisze go też tools/lib/web-assets.ts w Node.
/** Co się rusza na ekranie tytułowym, w pikselach 320×180 (tools/graphics/title.py). */
export interface TitleMotion {
  lift: { x: number; top: number; bottom: number };
  lamp: { x: number; y: number };
  windows: { x: number; y: number }[];
  /** Kolor zgaszonego okna. */
  dark: string;
}

export interface OpeningPage {
  scene: string;
  /** Lokacja z tą grafiką. */
  location: string;
  text: string;
  ambient: string | null;
}

export interface OpeningData {
  title: { image: string; lift: string; motion: TitleMotion; ambient: string | null };
  pages: OpeningPage[];
}
