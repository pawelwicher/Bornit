import { describe, expect, it } from 'vitest';
import type { HeatLevel, View } from '@bornit/protocol';
import { AMBIENTS, SOUNDS, type LayerMix, type SoundId } from '../src/app/audio/catalog';
import {
  CROSSFADE, END_FADE, heartRate, mixFor, NO_CUE, OVERLAP, SoundDirector, type SoundBackend, type SoundCue,
} from '../src/app/audio/director';

/** Synteza na niby: zapisuje, co reżyser kazał zrobić. */
class FakeBackend implements SoundBackend {
  readonly calls: string[] = [];
  readonly mixes: { mix: LayerMix; delay: number; fade: number }[] = [];

  setLayers(mix: LayerMix, delay: number, fade: number): void {
    this.mixes.push({ mix, delay, fade });
    this.calls.push(`tło ${Object.keys(mix).join('+') || 'cisza'} za ${delay.toFixed(1)} s w ${fade} s`);
  }

  play(sound: SoundId, delay: number): void {
    this.calls.push(`${sound} za ${delay.toFixed(1)} s`);
  }

  setHeartRate(bpm: number): void {
    this.calls.push(`serce ${bpm}`);
  }
}

const view = (ambient: string | null, extra: Partial<View> = {}): View => ({
  location: { id: 'x', name: 'X' }, time: '1987-12-04T23:00', clock: '', heat: null, scene: null, ambient, ended: false, ...extra,
});
const heat = (celsius: number, level: HeatLevel) => ({ heat: { celsius, level } });
const cue = (seq: number, sounds: string[], moved = false): SoundCue => ({ seq, sounds, moved });

describe('reżyser dźwięku', () => {
  it('tło lokacji przechodzi w następne, a to samo tło nie zaczyna się od nowa', () => {
    const backend = new FakeBackend();
    const director = new SoundDirector(backend);
    director.apply(null, NO_CUE);
    director.apply(view('garaz'), NO_CUE);
    director.apply(view('garaz'), NO_CUE);
    director.apply(view('miasto_dzien'), NO_CUE);
    expect(backend.calls).toEqual([
      `tło wnetrze+ruch za 0.0 s w ${CROSSFADE} s`,
      `tło pad+ruch za 0.0 s w ${CROSSFADE} s`,
    ]);
    expect(backend.mixes[1]?.mix).toEqual(AMBIENTS.miasto_dzien);
  });

  it('dźwięki tury grają po kolei, a nowe tło w tym samym miejscu czeka, aż przebrzmią', () => {
    const backend = new FakeBackend();
    const director = new SoundDirector(backend);
    director.apply(view('budka'), NO_CUE);
    director.apply(view('budka_dzwoni'), cue(1, ['wybieranie', 'modem']));
    const after = SOUNDS.wybieranie.duration + SOUNDS.modem.duration - OVERLAP;
    expect(backend.calls.slice(1)).toEqual([
      'wybieranie za 0.0 s',
      `modem za ${SOUNDS.wybieranie.duration.toFixed(1)} s`,
      `tło wnetrze+ruch+dzwonek za ${after.toFixed(1)} s w ${CROSSFADE} s`,
    ]);
  });

  it('po przejściu w nowe miejsce tło zmienia się od razu, także z dźwiękiem (winda, tąpnięcie)', () => {
    const backend = new FakeBackend();
    const director = new SoundDirector(backend);
    director.apply(view('kopalnia'), NO_CUE);
    director.apply(view('kopalnia_cisza'), cue(1, ['wstrzas'], true));
    expect(backend.calls.slice(1)).toEqual(['wstrzas za 0.0 s', `tło kapanie za 0.0 s w ${CROSSFADE} s`]);
  });

  it('ten sam zestaw dźwięków nie gra drugi raz, a po odświeżeniu (seq 0) nic nie gra', () => {
    const backend = new FakeBackend();
    const director = new SoundDirector(backend);
    director.apply(view('rynek_dzwoni'), NO_CUE);
    const ring = cue(3, ['wybieranie']);
    director.apply(view('rynek_dzwoni'), ring);
    director.apply(view('rynek_dzwoni'), ring);
    expect(backend.calls.filter((c) => c.startsWith('wybieranie'))).toHaveLength(1);
    expect(backend.calls[0]).toMatch(/^tło /);
  });

  it('nieznane id (np. z nowszych danych) po prostu milczą', () => {
    const backend = new FakeBackend();
    const director = new SoundDirector(backend);
    director.apply(view('nie_ma_takiego'), cue(1, ['nie_ma_takiego', 'modem']));
    expect(backend.calls).toEqual(['modem za 0.0 s']);
  });

  it('bicie serca: ciche przy „ciepło”, głośne przy „gorąco”, tętno rośnie z temperaturą', () => {
    expect(mixFor(view('kopalnia_cisza', heat(30, 'normal')))).toEqual({ kapanie: 1 });
    expect(mixFor(view('kopalnia_cisza', heat(39, 'warm')))).toEqual({ kapanie: 1, serce: 0.45 });
    expect(mixFor(view('kopalnia_cisza', heat(44, 'hot')))).toEqual({ kapanie: 1, serce: 1 });
    expect([heartRate(28), heartRate(38), heartRate(43), heartRate(46), heartRate(60)]).toEqual([70, 70, 99, 116, 140]);
    const backend = new FakeBackend();
    const director = new SoundDirector(backend);
    director.apply(view('kopalnia_cisza', heat(43, 'hot')), NO_CUE);
    director.apply(view('kopalnia_cisza', heat(43, 'hot')), NO_CUE);
    expect(backend.calls.filter((c) => c.startsWith('serce'))).toEqual(['serce 99']);
  });

  it('po końcu gry tło wolno cichnie, a nowa gra zaczyna od ciszy', () => {
    const backend = new FakeBackend();
    const director = new SoundDirector(backend);
    director.apply(view('swit_dzwoni'), NO_CUE);
    director.apply(view('swit_dzwoni', { ended: true }), cue(1, ['modem']));
    director.apply(null, cue(1, ['modem']));
    director.apply(view('garaz'), cue(1, ['modem']));
    expect(backend.calls.slice(1)).toEqual([
      'modem za 0.0 s',
      `tło cisza za 0.0 s w ${END_FADE} s`,
      `tło wnetrze+ruch za 0.0 s w ${CROSSFADE} s`,
    ]);
  });
});
