// Strona odsłuchu dźwięków (http://localhost:4200/#dzwieki): każde tło, warstwa i pojedynczy dźwięk
// pod jednym kliknięciem, bez przechodzenia gry, i pomiar poziomów (render offline). Narzędzie do
// akceptacji dźwięków, jak podglądy grafik w tools/graphics/out/; gracz tu nie trafia.
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { AMBIENTS, LAYER_IDS, SOUNDS, type AmbientId, type LayerId, type LayerMix, type SoundId } from './catalog';
import { CROSSFADE } from './director';
import { createDesk, playEffect, startLayer, WebAudioSound, type Desk } from './web-audio';

const RATE = 44100;
/** Tyle sekund tła mierzymy offline. */
const AMBIENT_SECONDS = 10;

interface Level {
  kind: string;
  id: string;
  peak: number;
  rms: number;
}

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>BORNIT: odsłuch dźwięków</h1>
    <p>Tło przechodzi w następne tak jak w grze (około {{ crossfade }} s). Dźwięki grają na tle.</p>
    <h2>Tła lokacji</h2>
    <div class="row">
      @for (id of ambients; track id) {
        <button [class.on]="ambient() === id" (click)="setAmbient(id)">{{ id }}</button>
      }
      <button [class.on]="ambient() === null" (click)="setAmbient(null)">cisza</button>
    </div>
    <h2>Bicie serca (upał)</h2>
    <div class="row">
      @for (bpm of rates; track bpm) {
        <button [class.on]="heart() === bpm" (click)="setHeart(bpm)">{{ bpm ? bpm + '/min' : 'bez' }}</button>
      }
    </div>
    <h2>Pojedyncze dźwięki</h2>
    <div class="row">
      @for (id of sounds; track id) {
        <button (click)="play(id)">{{ id }} ({{ duration(id) }} s)</button>
      }
    </div>
    <h2>Głośność</h2>
    <div class="row">
      @for (v of volumes; track v) {
        <button [class.on]="volume() === v" (click)="setVolume(v)">{{ v * 100 }}%</button>
      }
    </div>
    <h2>Poziomy (render offline, dBFS)</h2>
    <button (click)="measureAll()" [disabled]="measuring()">{{ measuring() ? 'mierzę…' : 'zmierz wszystko' }}</button>
    <table>
      <tr><th>rodzaj</th><th>id</th><th>szczyt</th><th>RMS</th></tr>
      @for (l of levels(); track l.kind + l.id) {
        <tr [class.loud]="l.peak > -1" [class.quiet]="l.rms < -45">
          <td>{{ l.kind }}</td><td>{{ l.id }}</td><td>{{ l.peak.toFixed(1) }}</td><td>{{ l.rms.toFixed(1) }}</td>
        </tr>
      }
    </table>
  `,
  styles: `
    :host { display: block; height: 100dvh; overflow: auto; padding: 16px 24px; box-sizing: border-box; color: var(--g5); font: 14px/1.5 monospace; }
    h1 { color: var(--cu5); font-size: 18px; }
    h2 { color: var(--och3); font-size: 15px; margin: 18px 0 6px; }
    .row { display: flex; flex-wrap: wrap; gap: 6px; }
    button { font: inherit; background: var(--ink); color: var(--g5); border: 1px solid var(--g3); padding: 4px 8px; cursor: pointer; }
    button.on { border-color: var(--cu5); color: var(--cu5); }
    table { border-collapse: collapse; margin-top: 8px; }
    td, th { padding: 2px 12px 2px 0; text-align: left; }
    tr.loud td { color: var(--red3); }
    tr.quiet td { color: var(--g3); }
  `,
})
export class SoundBoard {
  protected readonly crossfade = CROSSFADE;
  protected readonly ambients = Object.keys(AMBIENTS) as AmbientId[];
  protected readonly sounds = Object.keys(SOUNDS) as SoundId[];
  protected readonly rates = [0, 70, 100, 140];
  protected readonly volumes = [1, 0.35];
  protected readonly ambient = signal<AmbientId | null>(null);
  protected readonly heart = signal(0);
  protected readonly volume = signal(1);
  protected readonly measuring = signal(false);
  protected readonly levels = signal<Level[]>([]);
  private readonly sound = new WebAudioSound();

  protected duration(id: SoundId): number {
    return SOUNDS[id].duration;
  }

  protected setAmbient(id: AmbientId | null): void {
    this.ambient.set(id);
    this.apply();
  }

  protected setHeart(bpm: number): void {
    this.heart.set(bpm);
    if (bpm) this.sound.setHeartRate(bpm);
    this.apply();
  }

  protected setVolume(v: number): void {
    this.volume.set(v);
    this.sound.setVolume(v);
  }

  protected play(id: SoundId): void {
    this.sound.unlock();
    this.sound.play(id, 0);
  }

  private apply(): void {
    this.sound.unlock();
    const id = this.ambient();
    const mix: Partial<Record<LayerId, number>> = id ? { ...AMBIENTS[id] } : {};
    if (this.heart()) mix.serce = 1;
    this.sound.setLayers(mix, 0, CROSSFADE);
  }

  /** Każda warstwa, tło i dźwięk osobno, offline, szybciej niż w czasie rzeczywistym. */
  protected async measureAll(): Promise<void> {
    this.measuring.set(true);
    this.levels.set([]);
    const add = (l: Level) => this.levels.update((ls) => [...ls, l]);
    for (const id of LAYER_IDS) add({ kind: 'warstwa', id, ...(await render(AMBIENT_SECONDS, (d) => mixLayers(d, { [id]: 1 }))) });
    for (const id of this.ambients) add({ kind: 'tło', id, ...(await render(AMBIENT_SECONDS, (d) => mixLayers(d, AMBIENTS[id]))) });
    for (const id of this.sounds) {
      add({ kind: 'dźwięk', id, ...(await render(SOUNDS[id].duration + 1.5, (d) => playEffect(d, id, 0.05))) });
    }
    this.measuring.set(false);
  }
}

function mixLayers(desk: Desk, mix: LayerMix): void {
  for (const [id, gain] of Object.entries(mix) as [LayerId, number][]) {
    for (const f of startLayer(desk, id).faders) f.gain.value = gain;
  }
}

async function render(seconds: number, build: (desk: Desk) => void): Promise<{ peak: number; rms: number }> {
  const ctx = new OfflineAudioContext(2, Math.ceil(RATE * seconds), RATE);
  build(createDesk(ctx, { bpm: 100 }, 1));
  const buffer = await ctx.startRendering();
  let peak = 0;
  let sum = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    for (const x of buffer.getChannelData(c)) {
      peak = Math.max(peak, Math.abs(x));
      sum += x * x;
    }
  }
  const db = (v: number) => (v > 0 ? 20 * Math.log10(v) : -120);
  return { peak: db(peak), rms: db(Math.sqrt(sum / (buffer.length * buffer.numberOfChannels))) };
}
