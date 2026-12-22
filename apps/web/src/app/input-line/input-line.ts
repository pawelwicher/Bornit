// Wiersz polecenia: „> ” i migający kursor „_” jak na makiecie. Strzałki przywołują poprzednie
// polecenia. W trakcie tury można pisać dalej, ale Enter tylko pokazuje resztę tekstu, a „>” miga.
import {
  afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild,
} from '@angular/core';
import { MAX_INPUT } from '@bornit/protocol';
import type { CommandHistory } from '../history';
import { UI_TEXTS } from '../ui-texts';

/** Szerokość znaku fontu (px) i miejsce na „> ” przed polem. */
const CHAR = 8;
const PROMPT = 16;

@Component({
  selector: 'app-input-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="prompt" [class.busy]="busy()">&gt;</span>
    <input
      #field type="text" [attr.maxlength]="max" [attr.aria-label]="ui['t.ui.polecenie']"
      autocomplete="off" autocapitalize="off" spellcheck="false"
      (keydown)="onKey($event)" (input)="sync()" (keyup)="sync()" (click)="sync()" (select)="sync()"
      (focus)="focused.set(true); sync()" (blur)="focused.set(false)" (scroll)="sync()"
    />
    @if (focused()) {
      <span class="cursor" [style.left.px]="cursorLeft()">_</span>
    }
  `,
  styles: `
    :host { position: absolute; left: 8px; top: 344px; width: 624px; height: 12px; color: var(--och3); }
    .prompt { position: absolute; left: 0; top: 0; }
    .busy { animation: blink 0.6s steps(1) infinite; }
    input {
      position: absolute; left: 16px; top: 0; width: 608px; height: 12px;
      margin: 0; padding: 0; border: 0; outline: 0; background: transparent;
      font: inherit; line-height: 12px; color: inherit; caret-color: transparent;
    }
    .cursor { position: absolute; top: 0; pointer-events: none; animation: blink 1s steps(1) infinite; }
    @keyframes blink { 50% { visibility: hidden; } }
  `,
})
export class InputLine {
  readonly busy = input(false);
  readonly history = input.required<CommandHistory>();
  /** Polecenie do wysłania. */
  readonly submitted = output<string>();
  /** Gracz chce zobaczyć cały tekst tury od razu. */
  readonly skip = output();

  protected readonly ui = inject(UI_TEXTS);
  protected readonly max = MAX_INPUT;
  protected readonly focused = signal(false);
  protected readonly cursorLeft = signal(PROMPT);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  constructor() {
    afterNextRender(() => this.focus());
  }

  focus(): void {
    this.field().nativeElement.focus();
  }

  protected onKey(e: KeyboardEvent): void {
    const field = this.field().nativeElement;
    const history = this.history();
    if (e.key === 'Enter') {
      e.preventDefault();
      this.skip.emit();
      if (this.busy() || !field.value.trim()) return;
      this.submitted.emit(field.value);
      this.set('');
    } else if (e.key === 'Escape') {
      this.skip.emit();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const value = e.key === 'ArrowUp' ? history.up(field.value) : history.down();
      if (value !== null) this.set(value);
    }
  }

  private set(value: string): void {
    const field = this.field().nativeElement;
    field.value = value;
    field.setSelectionRange(value.length, value.length);
    this.sync();
  }

  /** Kursor „_” tam, gdzie kursor pola (pole przewija się przy długim poleceniu). */
  protected sync(): void {
    const field = this.field().nativeElement;
    const at = field.selectionStart ?? field.value.length;
    this.cursorLeft.set(PROMPT + CHAR * at - field.scrollLeft);
  }
}
