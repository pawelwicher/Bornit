// Grafika lokacji: obraz 320×120 na płótnie, pokazany jako 640×240 bez wygładzania (piksel 2×2).
// Grafika nowej lokacji wczytuje się od góry z kolorowymi pasami, jak gra z taśmy magnetofonowej.
// Inny wariant tego samego miejsca (np. tajniak odszedł) pojawia się od razu.
import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { UI_TEXTS } from '../ui-texts';
import { sceneChange, type SceneShot } from './scene-change';

const WIDTH = 320;
const HEIGHT = 120;
/** Czas wczytywania grafiki (ms). */
const LOADING_MS = 900;
/** Pasy pod wczytywanym wierszem: kolory z palety. */
const STRIPES = ['#f0d264', '#3e9a96', '#c4453a', '#a9c6ea', '#e8a965', '#141c3a'];
const STRIPE_ROWS = 6;
const INK = '#0d0b14';

@Component({
  selector: 'app-scene-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas [attr.width]="width" [attr.height]="height"></canvas>
    @if (missing() || failed()) {
      <p class="missing">{{ ui['t.ui.brak_grafiki'] }}</p>
    }
  `,
  styles: `
    :host { position: absolute; left: 0; top: 0; width: 640px; height: 240px; }
    canvas { display: block; width: 640px; height: 240px; image-rendering: pixelated; }
    .missing {
      position: absolute; inset: 0; margin: 0;
      display: flex; align-items: center; justify-content: center; color: var(--g3);
    }
  `,
})
export class SceneView {
  /** Adres grafiki. Null: lokacja bez grafiki albo jeszcze nie wiadomo, gdzie jesteśmy. */
  readonly src = input<string | null>(null);
  /** Id lokacji: po nim widać, czy nowa grafika to inne miejsce, czy wariant tego samego. */
  readonly location = input<string | null>(null);
  /** Lokacja nie ma jeszcze grafiki: zamiast niej napis. */
  readonly missing = input(false);

  protected readonly ui = inject(UI_TEXTS);
  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly failed = signal(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  /** Grafika, którą płótno pokazuje albo właśnie wczytuje. */
  private shown: SceneShot | null = null;

  constructor() {
    effect((onCleanup) => {
      const src = this.src();
      const location = this.location() ?? '';
      const ctx = this.canvas().nativeElement.getContext('2d');
      if (!ctx) return;
      this.failed.set(false);
      const next = src ? { location, src } : null;
      const change = next ? sceneChange(this.shown, next) : 'tape';
      this.shown = next;
      // Przy podmianie stary obraz stoi, dopóki nowy się nie zdekoduje: bez mignięcia czerni.
      if (change === 'tape') {
        ctx.fillStyle = INK;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }
      if (!src) return;

      let frame = 0;
      let cancelled = false;
      const img = new Image();
      img.src = src;
      img.decode().then(
        () => {
          if (cancelled) return;
          if (change === 'swap' || matchMedia('(prefers-reduced-motion: reduce)').matches) ctx.drawImage(img, 0, 0, WIDTH, HEIGHT);
          else frame = requestAnimationFrame((t) => this.load(ctx, img, t, t, (f) => (frame = f)));
        },
        () => {
          if (!cancelled) this.failed.set(true);
        },
      );
      onCleanup(() => {
        cancelled = true;
        cancelAnimationFrame(frame);
      });
    });
  }

  /** Jedna klatka wczytywania: wiersze grafiki do bieżącego, pod nimi pasy, niżej czerń. */
  private load(ctx: CanvasRenderingContext2D, img: HTMLImageElement, t0: number, now: number, next: (f: number) => void): void {
    const k = Math.min(1, (now - t0) / LOADING_MS);
    const rows = Math.round(k * HEIGHT);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (rows > 0) ctx.drawImage(img, 0, 0, WIDTH, rows, 0, 0, WIDTH, rows);
    if (k >= 1) return;
    const phase = Math.floor(now / 50);
    for (let y = rows; y < Math.min(HEIGHT, rows + STRIPE_ROWS); y++) {
      ctx.fillStyle = STRIPES[(y + phase) % STRIPES.length] ?? INK;
      ctx.fillRect(0, y, WIDTH, 1);
    }
    next(requestAnimationFrame((t) => this.load(ctx, img, t0, t, next)));
  }
}
