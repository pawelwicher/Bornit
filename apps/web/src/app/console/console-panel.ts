// Dolna część ekranu: nagłówek (lokacja i zegar) oraz dziennik tekstu, jak na makiecie
// (tools/graphics/screen_mock.py). Tekst gry pisze maszyna do pisania; reszta akapitu stoi już
// na miejscu, tylko niewidoczna, więc zawijanie wierszy nie skacze. Dziennik jedzie za tekstem,
// chyba że gracz przewinął go w górę (kółko myszy, PgUp, PgDn). Przed drugą planszą tej samej tury
// (dedykacja po zakończeniu) maszyna czeka, aż gracz naciśnie Enter. Po F2 w miejscu nazwy lokacji
// stoi chwilę napis z poziomem dźwięku.
import {
  afterRenderEffect, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked, viewChild,
  type Signal,
} from '@angular/core';
import { LEVEL_TEXT, SoundSettings } from '../audio/settings';
import { GameStore } from '../game.store';
import { cardStops, colorOf, logEnd } from '../log';
import { advance, reveal } from '../typewriter';
import { UI_TEXTS } from '../ui-texts';

/** Wysokość wiersza (px) i ile wierszy przewija PgUp/PgDn. */
const LINE = 12;
const PAGE = 6;
/** Tyle stoi w nagłówku napis po F2 (ms). */
const FLASH_MS = 2000;

@Component({
  selector: 'app-console-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <span class="place" [class.flash]="flash()">{{ flash() ?? place() }}</span>
      <span class="clock">{{ store.view()?.clock }}@if (heat(); as h) {<span class="temp" [class]="h.level">{{ h.celsius }}°C</span>}</span>
    </header>
    <div #log class="log" role="log" (scroll)="onScroll()">
      @for (line of lines(); track line.id) {
        <p [class]="line.color" [class.speech]="line.speech">{{ line.shown }}@if (line.caret) {<span #caret class="caret"></span>}<span class="rest">{{ line.rest }}</span></p>
      }
    </div>
  `,
  styles: `
    :host { position: absolute; left: 8px; top: 244px; width: 624px; height: 100px; }
    header { display: flex; justify-content: space-between; height: 12px; white-space: nowrap; overflow: hidden; }
    .place { color: var(--cu5); }
    .place.flash { color: var(--och3); }
    .clock { color: var(--g4); }
    /* Dwa znaki odstępu od zegara (font 8 px). */
    .temp { margin-left: 16px; }
    .normal { color: var(--g5); }
    .warm { color: var(--och3); }
    .hot { color: var(--red3); }
    .log {
      position: relative; margin-top: 4px; height: 84px;
      overflow-y: auto; scrollbar-width: none; overflow-wrap: anywhere;
      /* Przewija tylko gra i gracz: poprawki przeglądarki po zmianie fontu wyglądałyby jak ruch gracza. */
      overflow-anchor: none;
    }
    p { margin: 0; }
    .speech { padding-left: 16px; text-indent: -16px; }
    .rest { visibility: hidden; }
    .caret { display: inline-block; width: 0; height: 12px; vertical-align: top; }
    .g4 { color: var(--g4); }
    .g5 { color: var(--g5); }
    .white { color: var(--white); }
    .och3 { color: var(--och3); }
    .sky { color: var(--sky); }
    .red3 { color: var(--red3); }
  `,
  host: { '(window:keydown)': 'onKey($event)' },
})
export class ConsolePanel {
  protected readonly store = inject(GameStore);
  private readonly sound = inject(SoundSettings);
  private readonly ui = inject(UI_TEXTS);
  /** Napis po F2, np. „DŹWIĘK: CISZEJ”, albo null. */
  protected readonly flash = signal<string | null>(null);
  /** Pozycja maszyny do pisania w całym dzienniku. Zapisany dziennik widać od razu w całości. */
  private readonly revealed = signal(logEnd(this.store.log().paragraphs));
  /** Do tego miejsca gracz już puścił maszynę dalej (Enter na planszy). */
  private readonly released = signal(logEnd(this.store.log().paragraphs));
  /** Dokąd doszła maszyna do pisania (np. plansza wchodzi na scenę, gdy maszyna do niej dojdzie). */
  readonly position: Signal<number> = this.revealed.asReadonly();
  /** Najbliższe miejsce, w którym maszyna poczeka na gracza (albo nieskończoność). */
  private readonly stop = computed(() => {
    const released = this.released();
    return cardStops(this.store.log()).find((s) => s > released) ?? Number.POSITIVE_INFINITY;
  });
  /** Maszyna czeka na Enter przed następną planszą. */
  readonly waiting: Signal<boolean> = computed(() => this.revealed() >= this.stop());
  private readonly logBox = viewChild.required<ElementRef<HTMLElement>>('log');
  private readonly caret = viewChild<ElementRef<HTMLElement>>('caret');
  private follow = true;
  /** Dokąd dziennik przewinął się sam. */
  private autoTop = -1;
  private frame = 0;

  protected readonly place = computed(() => this.store.view()?.location.name.toLocaleUpperCase('pl-PL') ?? '');
  /** Temperatura w akcie II: kolor zależy od poziomu (progi w game.json). */
  protected readonly heat = computed(() => this.store.view()?.heat ?? null);
  protected readonly lines = computed(() => {
    const paragraphs = this.store.log().paragraphs;
    const at = this.revealed();
    return paragraphs.map((p, i) => ({
      id: p.id, color: colorOf(p), speech: p.tone === 'speech', ...reveal(p, at, i === paragraphs.length - 1),
    }));
  });

  constructor() {
    // Nowy tekst w dzienniku albo Enter na planszy: maszyna rusza.
    effect(() => {
      const end = Math.min(logEnd(this.store.log().paragraphs), this.stop());
      if (untracked(this.revealed) < end) this.type();
    });
    afterRenderEffect(() => {
      this.lines();
      if (this.follow) this.scrollToCaret();
    });
    // Font wczytuje się czasem już po przewinięciu, a wiersze łamią się wtedy inaczej i koniec tekstu ucieka
    // za dolny brzeg.
    const refit = () => {
      if (this.follow) this.scrollToCaret();
    };
    document.fonts.addEventListener('loadingdone', refit);
    inject(DestroyRef).onDestroy(() => document.fonts.removeEventListener('loadingdone', refit));
    effect((onCleanup) => {
      if (this.sound.changes() === 0) return;
      this.flash.set(this.ui[LEVEL_TEXT[untracked(this.sound.level)]].toLocaleUpperCase('pl-PL'));
      const timer = setTimeout(() => this.flash.set(null), FLASH_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** Cały tekst od razu, także za planszami (nowe polecenie). */
  revealAll(): void {
    const end = logEnd(this.store.log().paragraphs);
    this.released.set(end);
    this.revealed.set(end);
    this.follow = true;
  }

  /**
   * Enter albo Escape: tekst do najbliższej planszy od razu, a gdy maszyna czeka przed planszą,
   * pisze dalej.
   */
  skip(): void {
    this.follow = true;
    if (this.waiting()) {
      this.released.set(this.stop());
      return;
    }
    this.revealed.set(Math.min(logEnd(this.store.log().paragraphs), this.stop()));
  }

  private type(): void {
    if (this.frame) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.revealed.set(Math.min(logEnd(this.store.log().paragraphs), this.stop()));
      return;
    }
    let last = performance.now();
    const step = (now: number) => {
      const paragraphs = this.store.log().paragraphs;
      const stop = this.stop();
      // Po powrocie do karty nie nadrabiamy kilku minut naraz.
      const next = advance(paragraphs, this.revealed(), Math.min(100, now - last), stop);
      last = now;
      this.revealed.set(next);
      this.frame = next < Math.min(logEnd(paragraphs), stop) ? requestAnimationFrame(step) : 0;
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Wiersz z maszyną na dole okna dziennika. */
  private scrollToCaret(): void {
    const box = this.logBox().nativeElement;
    const caret = this.caret()?.nativeElement;
    if (!caret) return;
    box.scrollTop = Math.max(0, caret.offsetTop + caret.offsetHeight - box.clientHeight);
    this.autoTop = box.scrollTop;
  }

  /** Gracz przewinął: dziennik jedzie za tekstem tylko wtedy, gdy wiersz z maszyną jest widoczny. */
  protected onScroll(): void {
    const box = this.logBox().nativeElement;
    // Zdarzenie po własnym przewinięciu przychodzi później, gdy układ wierszy mógł się już zmienić (font).
    if (this.follow && box.scrollTop === this.autoTop) return;
    const caret = this.caret()?.nativeElement;
    this.follow = !caret || box.scrollTop + box.clientHeight >= caret.offsetTop + caret.offsetHeight - 1;
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
    e.preventDefault();
    this.logBox().nativeElement.scrollTop += (e.key === 'PageUp' ? -1 : 1) * PAGE * LINE;
  }
}
