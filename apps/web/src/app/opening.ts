// Ekran tytułowy i intro, zanim zacznie się gra. Zwykła klasa na sygnałach (bez dekoratorów): menu,
// pytanie przed skasowaniem zapisu, kolejne obrazy intra i maszyna do pisania. Dane przychodzą
// z public/opening.json, więc tytuł i intro działają także bez serwera gry.
import { computed, signal, type Signal } from '@angular/core';
import type { SoundScene } from './audio/director';
import type { OpeningData, OpeningPage } from './opening-data';
import type { UiKey } from './ui-keys';

export type OpeningPhase = 'title' | 'confirm' | 'intro' | 'game';
export type MenuAction = 'continue' | 'new' | 'confirm' | 'back';

export interface MenuItem {
  action: MenuAction;
  key: UiKey;
}

/** Tekst intra płynie wolniej niż tekst gry: jest do przeczytania, a nie do przejrzenia. */
export const INTRO_CHARS_PER_SECOND = 45;

const CONTINUE: MenuItem = { action: 'continue', key: 't.ui.menu_dalej' };
const NEW: MenuItem = { action: 'new', key: 't.ui.menu_nowa' };
const CONFIRM: readonly MenuItem[] = [
  { action: 'back', key: 't.ui.menu_nie' },
  { action: 'confirm', key: 't.ui.menu_tak' },
];

export interface OpeningDeps {
  data: OpeningData;
  /** Jest zapisana gra. */
  hasSave: boolean;
  /** Powrót do zapisanej gry albo nowa. */
  start(kind: 'continue' | 'new'): void;
}

export class Opening {
  private readonly deps: OpeningDeps;
  private readonly phaseSignal = signal<OpeningPhase>('title');
  private readonly selectedSignal = signal(0);
  private readonly pageIndex = signal(0);
  private readonly typed = signal(0);

  readonly phase: Signal<OpeningPhase> = this.phaseSignal.asReadonly();
  /** Zaznaczona pozycja menu. */
  readonly selected: Signal<number> = this.selectedSignal.asReadonly();
  readonly menu: Signal<readonly MenuItem[]> = computed(() => {
    if (this.phaseSignal() === 'confirm') return CONFIRM;
    return this.deps.hasSave ? [CONTINUE, NEW] : [NEW];
  });
  /** Obraz intra. Po intrze zostaje ostatni, dopóki serwer nie poda grafiki z gry. */
  readonly page: Signal<OpeningPage | null> = computed(() => {
    const phase = this.phaseSignal();
    return phase === 'intro' || phase === 'game' ? this.deps.data.pages[this.pageIndex()] ?? null : null;
  });
  /** Ile znaków tekstu intra już widać. */
  readonly shown: Signal<number> = computed(() => Math.floor(this.typed()));
  /** Dźwięk tytułu i intra. Null: gra już trwa i dźwięk wynika z jej widoku. */
  readonly sound: Signal<SoundScene | null> = computed(() => {
    const phase = this.phaseSignal();
    if (phase === 'game') return null;
    return { ambient: phase === 'intro' ? this.page()?.ambient ?? null : this.deps.data.title.ambient, heat: null, ended: false };
  });

  constructor(deps: OpeningDeps) {
    this.deps = deps;
    // Zapisana gra wraca bez obrazu z intra.
    this.pageIndex.set(-1);
  }

  /** Klawisz gracza. True, gdy ekran tytułowy albo intro go użyły. */
  key(key: string): boolean {
    const phase = this.phaseSignal();
    if (phase === 'game') return false;
    if (phase === 'intro') {
      if (key === 'Escape') this.finish();
      else if (key === 'Enter' || key === ' ') this.next();
      else return false;
      return true;
    }
    const step = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : key === 'ArrowDown' || key === 'ArrowRight' ? 1 : 0;
    if (step !== 0) {
      const n = this.menu().length;
      this.selectedSignal.update((i) => (i + step + n) % n);
      return true;
    }
    if (key === 'Enter' || key === ' ') this.choose(this.selectedSignal());
    else if (key === 'Escape' && phase === 'confirm') this.go('title');
    else return false;
    return true;
  }

  /** Mysz nad pozycją menu. */
  hover(index: number): void {
    this.selectedSignal.set(index);
  }

  /** Enter albo kliknięcie w pozycję menu. */
  choose(index: number): void {
    switch (this.menu()[index]?.action) {
      case 'continue':
        this.go('game');
        this.deps.start('continue');
        return;
      case 'new':
        if (this.deps.hasSave) this.go('confirm');
        else this.intro();
        return;
      case 'confirm':
        return this.intro();
      case 'back':
        return this.go('title');
    }
  }

  /** Enter albo kliknięcie w intrze: najpierw cały tekst, potem następny obraz. */
  next(): void {
    const length = this.page()?.text.length ?? 0;
    if (this.typed() < length) this.typed.set(length);
    else if (this.pageIndex() < this.deps.data.pages.length - 1) this.open(this.pageIndex() + 1);
    else this.finish();
  }

  /** Maszyna do pisania po `dtMs` milisekundach. False, gdy cały tekst już widać. */
  type(dtMs: number): boolean {
    const length = this.page()?.text.length ?? 0;
    this.typed.update((n) => Math.min(length, n + (dtMs * INTRO_CHARS_PER_SECOND) / 1000));
    return this.typed() < length;
  }

  private go(phase: OpeningPhase): void {
    this.selectedSignal.set(0);
    this.phaseSignal.set(phase);
  }

  private intro(): void {
    if (this.deps.data.pages.length === 0) return this.finish();
    this.open(0);
    this.go('intro');
  }

  private open(index: number): void {
    this.typed.set(0);
    this.pageIndex.set(index);
  }

  private finish(): void {
    this.go('game');
    this.deps.start('new');
  }
}
