// Reżyser dźwięku: z widoku po turze (dźwięk tła lokacji, temperatura, koniec gry) i z dźwięków
// tury robi polecenia dla syntezy. Sam nie gra: mówi tylko, jakie warstwy mają brzmieć, kiedy
// i co zagrać raz. Dzięki temu da się go testować bez przeglądarki.
import type { HeatLevel, View } from '@bornit/protocol';
import { AMBIENTS, isAmbientId, isSoundId, SOUNDS, type LayerMix, type SoundId } from './catalog';

/** Przejście z tła w tło (s). */
export const CROSSFADE = 2;
/** Po końcu gry tło cichnie wolniej (s). */
export const END_FADE = 6;
/** Nowe tło wchodzi tyle sekund przed końcem dźwięków tury. */
export const OVERLAP = 0.5;

/** Bicie serca w akcie II: ciche przy „ciepło”, głośne i szybsze przy „gorąco”. */
const HEART_GAIN: Readonly<Record<HeatLevel, number>> = { normal: 0, warm: 0.45, hot: 1 };

/** Tętno dla temperatury: 70 na minutę przy 38°C, do 140 przy 50°C. */
export function heartRate(celsius: number): number {
  return Math.round(Math.min(140, Math.max(70, 70 + (celsius - 38) * 5.8)));
}

/** Dźwięki jednej tury. `seq` rośnie z każdą turą, która je ma, więc po odświeżeniu nic nie gra drugi raz. */
export interface SoundCue {
  seq: number;
  sounds: readonly string[];
  /** Gracz w tej turze zmienił miejsce: nowe tło wchodzi od razu. */
  moved: boolean;
}

export const NO_CUE: SoundCue = { seq: 0, sounds: [], moved: false };

/** To, co umie synteza (Web Audio w przeglądarce, w testach zapis wywołań). */
export interface SoundBackend {
  /** Warstwy tła z głośnościami; pozostałe cichną. Przejście zaczyna się za `delay` s i trwa `fade` s. */
  setLayers(mix: LayerMix, delay: number, fade: number): void;
  /** Pojedynczy dźwięk za `delay` s. */
  play(sound: SoundId, delay: number): void;
  /** Tętno warstwy `serce` (na minutę). */
  setHeartRate(bpm: number): void;
}

/** Z czego wynika dźwięk tła: widok gry albo ekran tytułowy i intro. */
export type SoundScene = Pick<View, 'ambient' | 'heat' | 'ended'>;

export class SoundDirector {
  private readonly backend: SoundBackend;
  private seq = NO_CUE.seq;
  private mix: LayerMix = {};
  private bpm = 0;

  constructor(backend: SoundBackend) {
    this.backend = backend;
  }

  /** Stan po turze: widok (null przed odpowiedzią serwera) i dźwięki ostatniej tury. */
  apply(view: SoundScene | null, cue: SoundCue): void {
    let delay = 0;
    if (cue.seq !== this.seq) {
      this.seq = cue.seq;
      let at = 0;
      for (const id of cue.sounds) {
        if (!isSoundId(id)) continue;
        this.backend.play(id, at);
        at += SOUNDS[id].duration;
      }
      if (!cue.moved) delay = Math.max(0, at - OVERLAP);
    }

    if (view?.heat) {
      const bpm = heartRate(view.heat.celsius);
      if (bpm !== this.bpm) this.backend.setHeartRate((this.bpm = bpm));
    }

    const ended = view?.ended ?? false;
    const mix = ended ? {} : mixFor(view);
    if (sameMix(mix, this.mix)) return;
    this.mix = mix;
    if (ended) this.backend.setLayers(mix, 0, END_FADE);
    else this.backend.setLayers(mix, delay, CROSSFADE);
  }
}

/** Warstwy dla widoku: tło lokacji i bicie serca przy wysokiej temperaturze. */
export function mixFor(view: SoundScene | null): LayerMix {
  const ambient = view?.ambient;
  const mix: Partial<Record<keyof LayerMix, number>> = ambient && isAmbientId(ambient) ? { ...AMBIENTS[ambient] } : {};
  const heart = view?.heat ? HEART_GAIN[view.heat.level] : 0;
  if (heart > 0) mix.serce = heart;
  return mix;
}

function sameMix(a: LayerMix, b: LayerMix): boolean {
  const keys = Object.keys(a) as (keyof LayerMix)[];
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}
