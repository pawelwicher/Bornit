// Synteza w przeglądarce (Web Audio). Kontekst powstaje dopiero po pierwszym klawiszu albo kliknięciu
// gracza, bo wcześniej przeglądarka nie pozwala grać. Do tego czasu zapamiętujemy tylko, jakie tło
// ma brzmieć. Warstwy tła przechodzą płynnie (glide), a cichnące zatrzymujemy po wyciszeniu.
import { LAYER_IDS, type LayerId, type LayerMix, type SoundId } from './catalog';
import type { SoundBackend } from './director';
import { amp, glide, Rack, reverb, type Studio } from './dsp';
import { EFFECT_TRIM, EFFECTS } from './effects';
import { LAYER_TRIM, LAYERS } from './layers';

/** Tło jest trochę ciszej niż pojedyncze dźwięki. */
const AMBIENCE_LEVEL = 0.8;

interface Layer {
  /** Głośność warstwy: suchej i obu wysyłek do pogłosu. */
  readonly faders: readonly GainNode[];
  readonly rack: Rack;
  timer: ReturnType<typeof setTimeout> | null;
}

export interface Desk extends Studio {
  readonly ctx: BaseAudioContext;
  readonly master: GainNode;
  readonly ambience: GainNode;
  readonly effects: GainNode;
}

/** Mikser z pogłosami i kompresorem, wspólny dla gry i strony odsłuchu (także offline). */
export function createDesk(ctx: BaseAudioContext, heart: { bpm: number }, volume: number): Desk {
  const master = amp(ctx, volume);
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.knee.value = 10;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.25;
  master.connect(compressor).connect(ctx.destination);
  const room = reverb(ctx, 0.9, 3, 0.3, 0.5);
  const cave = reverb(ctx, 3.2, 2.2, 0.6, 0.6);
  room.output.connect(master);
  cave.output.connect(master);
  const ambience = amp(ctx, AMBIENCE_LEVEL);
  const effects = amp(ctx, 1);
  ambience.connect(master);
  effects.connect(master);
  return { ctx, master, ambience, effects, room: room.input, cave: cave.input, heart };
}

/** Warstwa tła na mikserze: gra cicho, dopóki `faders` jej nie podniosą. */
export function startLayer(desk: Desk, id: LayerId): Layer {
  const { ctx } = desk;
  const dry = amp(ctx, 0);
  const room = amp(ctx, 0);
  const cave = amp(ctx, 0);
  dry.connect(desk.ambience);
  room.connect(desk.room);
  cave.connect(desk.cave);
  const trim = (fader: GainNode) => {
    const g = amp(ctx, LAYER_TRIM[id]);
    g.connect(fader);
    return g;
  };
  const rack = new Rack(ctx);
  LAYERS[id]({ ctx, room: trim(room), cave: trim(cave), heart: desk.heart }, trim(dry), rack);
  return { faders: [dry, room, cave], rack, timer: null };
}

/** Pojedynczy dźwięk na mikserze od chwili `t`, razem z pogłosem przyciszonym tak samo. */
export function playEffect(desk: Desk, id: SoundId, t: number): void {
  const { ctx } = desk;
  const trim = (to: AudioNode) => {
    const g = amp(ctx, EFFECT_TRIM[id]);
    g.connect(to);
    return g;
  };
  EFFECTS[id]({ ctx, room: trim(desk.room), cave: trim(desk.cave), heart: desk.heart }, trim(desk.effects), t);
}

export class WebAudioSound implements SoundBackend {
  private desk: (Desk & { ctx: AudioContext }) | null = null;
  private unlocked = false;
  private volume = 1;
  private wanted: LayerMix = {};
  private readonly heart = { bpm: 80 };
  private readonly layers = new Map<LayerId, Layer>();
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;

  /** Pierwszy klawisz albo kliknięcie gracza: od teraz wolno grać. */
  unlock(): void {
    this.unlocked = true;
    this.open();
    if (this.desk?.ctx.state === 'suspended' && this.volume > 0) void this.desk.ctx.resume();
  }

  /** Głośność całości (F2). Wyłączony dźwięk usypia kontekst. */
  setVolume(volume: number): void {
    this.volume = volume;
    this.open();
    const desk = this.desk;
    if (!desk) return;
    if (this.suspendTimer) clearTimeout(this.suspendTimer);
    this.suspendTimer = null;
    glide(desk.ctx, desk.master.gain, volume, desk.ctx.currentTime, 0.2);
    if (volume > 0) {
      if (desk.ctx.state === 'suspended' && this.unlocked) void desk.ctx.resume();
    } else {
      this.suspendTimer = setTimeout(() => void desk.ctx.suspend(), 300);
    }
  }

  setLayers(mix: LayerMix, delay: number, fade: number): void {
    this.wanted = mix;
    if (this.desk) this.mix(this.desk, delay, fade);
  }

  play(sound: SoundId, delay: number): void {
    const desk = this.desk;
    if (!desk || desk.ctx.state !== 'running' || this.volume === 0) return;
    playEffect(desk, sound, desk.ctx.currentTime + delay + 0.03);
  }

  setHeartRate(bpm: number): void {
    this.heart.bpm = bpm;
  }

  private open(): void {
    if (this.desk || !this.unlocked || this.volume === 0 || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext({ latencyHint: 'playback' });
    this.desk = { ...createDesk(ctx, this.heart, this.volume), ctx };
    this.mix(this.desk, 0, 1.5);
  }

  private mix(desk: Desk, delay: number, fade: number): void {
    const { ctx } = desk;
    const at = ctx.currentTime + delay;
    for (const id of LAYER_IDS) {
      const target = this.wanted[id] ?? 0;
      let layer = this.layers.get(id);
      if (target > 0) {
        if (!layer) {
          layer = startLayer(desk, id);
          this.layers.set(id, layer);
        }
        if (layer.timer) clearTimeout(layer.timer);
        layer.timer = null;
        for (const f of layer.faders) glide(ctx, f.gain, target, at, fade);
      } else if (layer && !layer.timer) {
        for (const f of layer.faders) glide(ctx, f.gain, 0, at, fade);
        const fading = layer;
        fading.timer = setTimeout(() => {
          fading.rack.stop();
          for (const f of fading.faders) f.disconnect();
          this.layers.delete(id);
        }, (delay + fade + 0.5) * 1000);
      }
    }
  }
}
