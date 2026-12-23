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
import { CardView } from './screen/card-view';
import { SceneView } from './screen/scene-view';
import { UI_TEXTS } from './ui-texts';

const SCREEN_WIDTH = 640;
const SCREEN_HEIGHT = 360;

@Component({
  selector: 'app-root',
  imports: [CardView, ConsolePanel, InputLine, SceneView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="screen" [style.zoom]="zoom()" (click)="focusInput()">
      <app-scene-view
        [src]="store.view()?.scene ?? null" [location]="store.view()?.location?.id ?? null" [missing]="missing()"
        [shake]="store.shakes()"
      />
      @if (card(); as c) {
        <app-card-view [lines]="c.lines" [more]="more()" />
      }
      <div class="rule"></div>
      <app-console-panel />
      <app-input-line [busy]="store.busy()" [history]="store.history" (submitted)="send($event)" (skip)="console().skip()" />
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
  protected readonly console = viewChild.required(ConsolePanel);
  /** To samo, ale bez błędu, zanim dziennik powstanie (plansza czyta je już przy pierwszym rysowaniu). */
  private readonly panel = viewChild(ConsolePanel);
  private readonly input = viewChild.required(InputLine);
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
    // Dźwięk idzie za widokiem po turze (tło lokacji, temperatura, koniec gry) i za dźwiękami tury.
    const director = new SoundDirector(this.sound);
    effect(() => director.apply(this.store.view(), this.store.cue()));
    effect(() => this.sound.setVolume(LEVEL_VOLUME[this.soundSettings.level()]));
    void this.store.start();
  }

  protected measure(): void {
    this.size.set({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio });
  }

  protected send(input: string): void {
    this.console().revealAll();
    void this.store.send(input);
  }

  /** F2 przełącza dźwięk: włączony, ciszej, wyłączony. Każdy klawisz pozwala przeglądarce grać. */
  protected onKey(e: KeyboardEvent): void {
    if (e.key === 'F2') {
      e.preventDefault();
      this.sound.setVolume(LEVEL_VOLUME[this.soundSettings.cycle()]);
    }
    this.unlockSound();
  }

  /** Przeglądarka pozwala włączyć dźwięk dopiero po pierwszym klawiszu albo kliknięciu gracza. */
  protected unlockSound(): void {
    this.sound.unlock();
  }

  /** Klik w ekran wraca do wiersza polecenia, chyba że gracz zaznacza tekst. */
  protected focusInput(): void {
    if (getSelection()?.isCollapsed ?? true) this.input().focus();
  }
}
