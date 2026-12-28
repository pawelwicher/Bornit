// Tekst intra pod obrazem, tam gdzie w grze stoi dziennik. Pisze go maszyna do pisania, a czytnik
// ekranu dostaje od razu całość.
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import type { Opening } from '../opening';
import { UI_TEXTS } from '../ui-texts';

@Component({
  selector: 'app-intro-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="all" role="status">{{ text() }}</p>
    <p class="text" aria-hidden="true">{{ text().slice(0, opening().shown()) }}<span class="rest">{{ text().slice(opening().shown()) }}</span></p>
    <p class="keys" [class.ready]="opening().shown() >= text().length">{{ ui['t.ui.intro_klawisze'] }}</p>
  `,
  styles: `
    :host { position: absolute; left: 0; top: 241px; width: 640px; height: 119px; }
    p { position: absolute; margin: 0; }
    .text { left: 48px; top: 24px; width: 544px; line-height: 16px; color: var(--g5); }
    .rest { visibility: hidden; }
    .keys { right: 8px; bottom: 4px; color: var(--g3); }
    .ready { color: var(--g4); }
    .all { width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  `,
})
export class IntroText {
  readonly opening = input.required<Opening>();
  protected readonly ui = inject(UI_TEXTS);
  protected readonly text = computed(() => this.opening().page()?.text ?? '');

  constructor() {
    effect((onCleanup) => {
      const opening = this.opening();
      if (opening.page() === null) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return untracked(() => void opening.type(Number.POSITIVE_INFINITY));
      let last = performance.now();
      let frame = requestAnimationFrame(function step(now: number) {
        // Po powrocie do karty maszyna nie nadrabia kilku minut naraz.
        const more = opening.type(Math.min(100, Math.max(0, now - last)));
        last = now;
        if (more) frame = requestAnimationFrame(step);
      });
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }
}
