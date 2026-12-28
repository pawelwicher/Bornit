// Ekran tytułowy na cały ekran gry: grafika 320×180 (tools/graphics/title.py), winda jadąca po szybie,
// mrugająca lampka na wieży, gasnące okna i menu. Przy „ogranicz ruch” obraz stoi.
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { Opening } from '../opening';
import type { OpeningData } from '../opening-data';
import { UI_TEXTS } from '../ui-texts';

/** Piksel grafiki to 2×2 piksele ekranu gry. */
const SCALE = 2;

@Component({
  selector: 'app-title-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <img class="art" [src]="data().title.image" alt="BORNIT" />
    @for (w of windows(); track $index) {
      <span class="window" [style.left.px]="w.left" [style.top.px]="w.top" [style.background]="motion().dark"
        [style.animation-duration.s]="w.duration" [style.animation-delay.s]="w.delay"></span>
    }
    <span class="lamp" [style.left.px]="motion().lamp.x * 2" [style.top.px]="motion().lamp.y * 2"></span>
    <img class="lift" [src]="data().title.lift" alt="" [style.left.px]="motion().lift.x * 2" [style.top.px]="motion().lift.top * 2"
      [style.--way.px]="way() * 2" [style.--steps]="way()" />
    <p class="subtitle">{{ ui['t.ui.podtytul'] }}</p>
    @if (opening().phase() === 'confirm') {
      <p class="question">{{ ui['t.ui.menu_pytanie'] }}</p>
    }
    <nav>
      @for (item of opening().menu(); track item.action; let i = $index) {
        <button type="button" [class.selected]="i === opening().selected()" (mouseenter)="opening().hover(i)"
          (click)="$event.stopPropagation(); opening().choose(i)">{{ ui[item.key] }}</button>
      }
    </nav>
  `,
  styles: `
    :host { position: absolute; inset: 0; overflow: hidden; background: var(--ink); }
    img { position: absolute; image-rendering: pixelated; }
    .art { left: 0; top: 0; width: 640px; height: 360px; }
    .lift { width: 18px; height: 20px; animation: ride 24s steps(var(--steps), end) infinite; }
    .lamp { position: absolute; width: 2px; height: 2px; background: #ff4020; animation: lamp 2s steps(1) infinite; }
    .window { position: absolute; width: 6px; height: 6px; animation: window steps(1) infinite; }
    p { position: absolute; left: 0; width: 640px; margin: 0; text-align: center; }
    .subtitle { top: 308px; color: var(--cu5); }
    .question { top: 322px; color: var(--g5); }
    nav { position: absolute; left: 0; top: 338px; width: 640px; display: flex; justify-content: center; gap: 40px; }
    button {
      position: relative; margin: 0; padding: 0; border: 0; outline: 0; background: none; cursor: pointer;
      font: inherit; line-height: 12px; color: var(--g4);
    }
    .selected { color: var(--och3); }
    .selected::before { content: '>'; position: absolute; left: -16px; animation: blink 1s steps(1) infinite; }
    @keyframes blink { 50% { visibility: hidden; } }
    @keyframes lamp { 50% { background: #5a1a1e; } }
    /* Okno zapala się i gaśnie: zakrywa je kawałek ciemnej szyby. */
    @keyframes window { 0% { opacity: 0; } 55% { opacity: 1; } }
    /* Winda: chwila na górze, zjazd po jednym pikselu grafiki, postój przy napisie i powrót. */
    @keyframes ride {
      0%, 12% { transform: translateY(0); }
      42%, 62% { transform: translateY(var(--way)); }
      92%, 100% { transform: translateY(0); }
    }
    @media (prefers-reduced-motion: reduce) {
      .lift, .lamp, .window, .selected::before { animation: none; }
      .window { display: none; }
    }
  `,
})
export class TitleView {
  readonly data = input.required<OpeningData>();
  readonly opening = input.required<Opening>();

  protected readonly ui = inject(UI_TEXTS);
  protected readonly motion = computed(() => this.data().title.motion);
  /** Droga windy w pikselach grafiki. */
  protected readonly way = computed(() => this.motion().lift.bottom - this.motion().lift.top);
  /** Każde okno mruga we własnym rytmie. */
  protected readonly windows = computed(() => this.motion().windows.map((w, i) => ({
    left: w.x * SCALE, top: w.y * SCALE, duration: 17 + ((i * 7) % 13), delay: -((i * 5) % 17),
  })));
}
