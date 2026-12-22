// Plansza na miejscu sceny (640×240), np. „Piątek, 4 grudnia 1987 / Barbórka” albo koniec aktu.
// Pierwszy wiersz to tytuł (font 16 px, żółty), reszta jasnoszara jak tekst gry. Plansza zakrywa
// grafikę w trzech skokach jasności, a przy „ogranicz ruch” od razu. Ten sam tekst stoi
// w dzienniku, więc czytnik ekranu dostaje go stamtąd (tu aria-hidden).
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-card-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (line of lines(); track $index) {
      <p [class.title]="$first">{{ line }}</p>
    }
  `,
  styles: `
    :host {
      position: absolute; left: 0; top: 0; width: 640px; height: 240px; background: var(--ink);
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px;
      animation: enter 0.36s steps(3, jump-start) both;
    }
    p { margin: 0; max-width: 576px; text-align: center; color: var(--g5); line-height: 12px; }
    .title { font-size: 16px; line-height: 24px; color: var(--och3); }
    @keyframes enter { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { :host { animation: none; } }
  `,
  host: { 'aria-hidden': 'true' },
})
export class CardView {
  /** Wiersze planszy, pierwszy to tytuł. */
  readonly lines = input.required<readonly string[]>();
}
