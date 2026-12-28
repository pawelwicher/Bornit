// Najpierw ekran tytułowy i intro (opening.ts), potem gra.
// Ekran gry 640×360: grafika lokacji (640×240), kreska, nagłówek, dziennik i wiersz polecenia.
// Cały ekran rośnie o całkowitą krotność pikseli urządzenia, więc piksele grafiki i fontu
// zostają ostre także przy skalowaniu Windows 125% czy 150%.
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { SoundDirector } from './audio/director';
import { LEVEL_VOLUME, SoundSettings } from './audio/settings';
import { WebAudioSound } from './audio/web-audio';
import { ConsolePanel } from './console/console-panel';
import { GameStore } from './game.store';
import { activeCard } from './log';
import { InputLine } from './input-line/input-line';
import { Opening } from './opening';
import { CardView } from './screen/card-view';
import { IntroText } from './screen/intro-text';
import { SceneView } from './screen/scene-view';
import { TitleView } from './screen/title-view';
import { OPENING_DATA, UI_TEXTS } from './ui-texts';

const SCREEN_WIDTH = 640;
const SCREEN_HEIGHT = 360;

@Component({
  selector: 'app-root',
  imports: [CardView, ConsolePanel, InputLine, IntroText, SceneView, TitleView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="screen" [style.zoom]="zoom()" (click)="onClick()">
      <app-scene-view
        [src]="scene().src" [location]="scene().location" [missing]="missing()"
        [shake]="store.shakes()"
      />
      @if (card(); as c) {
        <app-card-view [lines]="c.lines" [more]="more()" />
      }
      <div class="rule"></div>
      @switch (opening.phase()) {
        @case ('game') {
          <app-console-panel />
          <app-input-line [busy]="store.busy()" [history]="store.history" (submitted)="send($event)" (skip)="panel()?.skip()" />
        }
        @case ('intro') {
          <app-intro-text [opening]="opening" />
        }
        @default {
          <app-title-view [data]="openingData" [opening]="opening" />
        }
      }
    </div>
  `,
  styles: `
    :host { display: grid; place-items: center; height: 100dvh; }
    .screen { position: relative; width: 640px; height: 360px; overflow: hidden; background: var(--ink); }
    .rule { position: absolute; left: 0; top: 240px; width: 640px; height: 1px; background: var(--cu2); }
  `,
  host: { '(window:resize)': 'measure()', '(window:keydown)': 'onKey($event)', '(window:pointerdown)': 'unlockSound()' },
})
export class App {
  protected readonly store = inject(GameStore);
  private readonly soundSettings = inject(SoundSettings);
  private readonly sound = inject(WebAudioSound);
  protected readonly openingData = inject(OPENING_DATA);
  protected readonly opening = new Opening({
    data: this.openingData,
    hasSave: this.store.hasSave,
    start: (kind) => void (kind === 'new' ? this.store.startNew() : this.store.start()),
  });
  /** Dziennik i wiersz polecenia: są dopiero w grze, po ekranie tytułowym. */
  protected readonly panel = viewChild(ConsolePanel);
  private readonly input = viewChild(InputLine);
  private readonly size = signal({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio });

  /**
   * Plansza zakrywa scenę, gdy maszyna do pisania dojdzie do niej w dzienniku, i stoi do następnego
   * polecenia. Kilka plansz w jednej turze (zakończenie i dedykacja) przychodzi po kolei.
   */
  protected readonly card = computed(() => {
    const at = this.panel()?.position();
    return at === undefined ? null : activeCard(this.store.log(), at);
  });
  /** Maszyna czeka przed następną planszą: na planszy miga „Enter: dalej”. */
  protected readonly more = computed(() => this.panel()?.waiting() ?? false);
  /** Grafika z gry, a zanim serwer ją poda, obraz z intra. */
  protected readonly scene = computed(() => {
    const view = this.store.view();
    if (view && this.opening.phase() === 'game') return { src: view.scene, location: view.location.id };
    const page = this.opening.page();
    return { src: page?.scene ?? null, location: page?.location ?? null };
  });
  /** Lokacja bez grafiki: napis zamiast obrazu. Zanim serwer odpowie, ekran jest po prostu czarny. */
  protected readonly missing = computed(() => this.store.view()?.scene === null);
  /** Powiększenie w pikselach CSS tak, żeby w pikselach urządzenia była to całkowita krotność. */
  protected readonly zoom = computed(() => {
    const { width, height, dpr } = this.size();
    const factor = Math.max(1, Math.floor(Math.min((width * dpr) / SCREEN_WIDTH, (height * dpr) / SCREEN_HEIGHT)));
    return factor / dpr;
  });

  constructor() {
    document.title = inject(UI_TEXTS)['t.ui.tytul'];
    // Dźwięk idzie za ekranem tytułowym i intrem, a potem za widokiem po turze (tło lokacji, temperatura, koniec gry) i za dźwiękami tury.
    const director = new SoundDirector(this.sound);
    effect(() => director.apply(this.opening.sound() ?? this.store.view(), this.store.cue()));
    effect(() => this.sound.setVolume(LEVEL_VOLUME[this.soundSettings.level()]));
  }

  protected measure(): void {
    this.size.set({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio });
  }

  protected send(input: string): void {
    this.panel()?.revealAll();
    void this.store.send(input);
  }

  /** F2 przełącza dźwięk: włączony, ciszej, wyłączony. Każdy klawisz pozwala przeglądarce grać. */
  protected onKey(e: KeyboardEvent): void {
    if (e.key === 'F2') {
      e.preventDefault();
      this.sound.setVolume(LEVEL_VOLUME[this.soundSettings.cycle()]);
    }
    this.unlockSound();
    // Przytrzymany Enter nie może przelecieć przez całe intro.
    if (e.repeat && this.opening.phase() !== 'game') e.preventDefault();
    else if (!e.ctrlKey && !e.altKey && !e.metaKey && this.opening.key(e.key)) e.preventDefault();
  }

  /** Przeglądarka pozwala włączyć dźwięk dopiero po pierwszym klawiszu albo kliknięciu gracza. */
  protected unlockSound(): void {
    this.sound.unlock();
  }

  /** Klik w intrze prowadzi dalej, a w grze wraca do wiersza polecenia, chyba że gracz zaznacza tekst. */
  protected onClick(): void {
    if (this.opening.phase() === 'intro') this.opening.next();
    else if (getSelection()?.isCollapsed ?? true) this.input()?.focus();
  }
}
