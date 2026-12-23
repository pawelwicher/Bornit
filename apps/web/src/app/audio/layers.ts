// Przepisy na warstwy dźwięku tła, sama synteza bez nagrań. Każda warstwa gra w pętli do
// zatrzymania (Rack) i przy głośności 1 brzmi mniej więcej tak samo głośno jak inne; mieszankę dla
// lokacji ustala catalog.ts. Zdarzenia (krople, auta, sylaby, uderzenia dzwonka) planuje Rack.every.
import type { LayerId } from './catalog';
import {
  amp, beep, blip, bq, burst, clank, lfo, noise, noiseBuffer, panner, phoneBand, pick, rand, send, softClip, tone, type Rack, type Studio,
} from './dsp';

export type LayerRecipe = (s: Studio, out: AudioNode, rack: Rack) => void;

/**
 * Strojenie głośności warstw po pomiarze na stronie odsłuchu (#dzwieki): ciągłe warstwy przy
 * głośności 1 mają RMS około −30 dBFS (niskie dudnienia trochę więcej, bo ucho słabiej je słyszy),
 * a zdarzenia (tykanie, tony, dzwonek) szczyty około −15 dBFS.
 */
export const LAYER_TRIM: Readonly<Record<LayerId, number>> = {
  pad: 0.31, ruch: 0.21, gwar: 0.5, dron: 0.12, wiatr: 0.24, rzeka: 0.2, wnetrze: 0.13, zegar: 1.2, dudnienie: 0.28,
  wentylacja: 0.38, kapanie: 0.4, woda: 0.26, elektronika: 0.39, tony: 1.4, melodia: 1, serce: 0.42, dzwonek: 0.6,
  dzwonek_daleko: 0.2,
};

/** Akordy padu w dzień: d-moll, B-dur, F-dur, a-moll (po cztery głosy). */
const CHORDS: readonly (readonly [number, number, number, number])[] = [
  [146.83, 220, 329.63, 349.23],
  [116.54, 174.61, 293.66, 440],
  [130.81, 196, 261.63, 349.23],
  [110, 196, 261.63, 329.63],
];

/** Samogłoski (dwa pierwsze formanty w Hz) do gwaru: a, e, i, o, u, y. */
const VOWELS: readonly (readonly [number, number])[] = [[800, 1200], [500, 1800], [300, 2300], [500, 900], [350, 750], [450, 1500]];

/**
 * Tony modemu Bell 103 (1070, 1270, 2025, 2225 Hz): z nich BORNIT składa swoją melodię. Interwały
 * są obce każdej skali, więc brzmi to jak muzyka maszyny.
 */
export const FSK = [1070, 1270, 2025, 2225] as const;
export const MOTIF: readonly (readonly [number, number])[] = [
  [1070, 0.16], [1270, 0.16], [2025, 0.32], [1270, 0.16], [2225, 0.16], [2025, 0.48],
];

export const LAYERS: Readonly<Record<LayerId, LayerRecipe>> = {
  /** Spokojny syntezatorowy pad: cztery głosy, po dwa rozstrojone piły, akordy zmieniają się co kilkanaście sekund. */
  pad(s, out, rack) {
    const { ctx } = s;
    const lp = bq(ctx, 'lowpass', 900, 0.5);
    const level = amp(ctx, 0.07);
    lp.connect(level).connect(out);
    send(ctx, level, s.room, 0.6);
    lfo(ctx, rack, 0.05, 350, lp.frequency);
    const first = CHORDS[0]!;
    const voices = first.map((f, i) => {
      const v = amp(ctx, 0.6);
      v.connect(lp);
      lfo(ctx, rack, 0.07 + i * 0.013, 0.25, v.gain);
      return [-6, 6].map((cents) => {
        const o = tone(ctx, rack, 'sawtooth', f, cents);
        o.connect(v);
        return o;
      });
    });
    let chord = 0;
    rack.every(ctx.currentTime + rand(10, 16), (t) => {
      chord = (chord + 1) % CHORDS.length;
      const notes = CHORDS[chord]!;
      voices.forEach((oscs, i) => oscs.forEach((o) => o.frequency.setTargetAtTime(notes[i]!, t, 1.2)));
      return t + rand(12, 20);
    });
  },

  /** Daleki ruch uliczny: stały szum miasta i co kilka sekund auto, które narasta i cichnie. */
  ruch(s, out, rack) {
    const { ctx } = s;
    const bed = amp(ctx, 0.9);
    noise(ctx, rack).connect(bq(ctx, 'lowpass', 260, 0.5)).connect(bq(ctx, 'lowpass', 500, 0.5)).connect(bed).connect(out);
    lfo(ctx, rack, 0.031, 0.25, bed.gain);
    rack.every(ctx.currentTime + rand(0.5, 3), (t) => {
      car(s, out, t);
      return t + rand(3, 11);
    });
  },

  /** Gwar: siedem głosów mówiących sylabami (piła przez dwa formanty), z przerwami między zdaniami. */
  gwar(s, out, rack) {
    const { ctx } = s;
    const bus = amp(ctx, 0.5);
    const band = bq(ctx, 'lowpass', 2600, 0.7);
    bus.connect(bq(ctx, 'highpass', 180, 0.7)).connect(band).connect(out);
    send(ctx, band, s.room, 0.25);
    noise(ctx, rack).connect(bq(ctx, 'bandpass', 700, 0.6)).connect(amp(ctx, 0.18)).connect(bus);
    for (let i = 0; i < 7; i++) speaker(s, bus, rack);
  },

  /** Niski dron wieczorem i nocą: 55 Hz z kwintą i oktawą, które wolno dudnią. */
  dron(s, out, rack) {
    const { ctx } = s;
    const lp = bq(ctx, 'lowpass', 380, 0.7);
    const level = amp(ctx, 0.2);
    lp.connect(level).connect(out);
    send(ctx, level, s.cave, 0.25);
    lfo(ctx, rack, 0.029, 0.06, level.gain);
    lfo(ctx, rack, 0.017, 120, lp.frequency);
    for (const [f, type, gain] of [[55, 'sine', 1], [55.4, 'triangle', 0.5], [82.4, 'sine', 0.5], [110.3, 'triangle', 0.4], [164.8, 'sine', 0.15]] as const) {
      tone(ctx, rack, type, f).connect(amp(ctx, gain)).connect(lp);
    }
  },

  /** Wiatr: szum przez wędrujący filtr pasmowy, w porywach, i cichy gwizd. */
  wiatr(s, out, rack) {
    const { ctx } = s;
    const bp = bq(ctx, 'bandpass', 500, 1.2);
    const level = amp(ctx, 0.5);
    noise(ctx, rack).connect(bp).connect(level).connect(out);
    const whistle = bq(ctx, 'bandpass', 1100, 18);
    const whistleLevel = amp(ctx, 0.5);
    noise(ctx, rack).connect(whistle).connect(whistleLevel).connect(out);
    rack.every(ctx.currentTime, (t) => {
      level.gain.setTargetAtTime(rand(0.35, 1.1), t, 1.2);
      bp.frequency.setTargetAtTime(rand(300, 900), t, 1.5);
      whistle.frequency.setTargetAtTime(rand(800, 1500), t, 2);
      whistleLevel.gain.setTargetAtTime(rand(0, 0.9), t, 1.5);
      return t + rand(2, 6);
    });
  },

  /** Rzeka: szum w środku pasma i bąbelki (krótkie tony, które szybko idą w górę). */
  rzeka(s, out, rack) {
    const { ctx } = s;
    const level = amp(ctx, 0.5);
    noise(ctx, rack).connect(bq(ctx, 'highpass', 350, 0.5)).connect(bq(ctx, 'lowpass', 2800, 0.5)).connect(level).connect(out);
    lfo(ctx, rack, 0.3, 0.08, level.gain);
    const bubbles = amp(ctx, 1);
    bubbles.connect(out);
    rack.every(ctx.currentTime, (t) => {
      const f = rand(500, 1400);
      blip(ctx, bubbles, t, { f0: f, f1: f * 1.6, glide: 0.03, peak: rand(0.03, 0.09), decay: rand(0.02, 0.05), pan: rand(-0.8, 0.8) });
      return t + rand(0.005, 0.06);
    });
  },

  /** Cisza wnętrza: bardzo niski szum pomieszczenia i trochę powietrza. */
  wnetrze(s, out, rack) {
    const { ctx } = s;
    noise(ctx, rack).connect(bq(ctx, 'lowpass', 180, 0.5)).connect(bq(ctx, 'lowpass', 180, 0.5)).connect(amp(ctx, 1.4)).connect(out);
    noise(ctx, rack).connect(bq(ctx, 'highpass', 3000, 0.5)).connect(amp(ctx, 0.006)).connect(out);
  },

  /** Zegar ścienny w biurze: tik i tak co sekundę. */
  zegar(s, out, rack) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.room, 0.5);
    let tock = false;
    rack.every(ctx.currentTime + 0.3, (t) => {
      const f = tock ? 1700 : 2300;
      burst(ctx, bus, t, { freq: f, q: 8, peak: 0.5, decay: 0.025 });
      blip(ctx, bus, t, { f0: f * 1.5, peak: 0.06, decay: 0.015 });
      tock = !tock;
      return t + 1;
    });
  },

  /** Dudnienie maszyn i pogłos metalu (stacja, brama, winda), co jakiś czas brzęk wagonów. */
  dudnienie(s, out, rack) {
    const { ctx } = s;
    const low = amp(ctx, 1.6);
    noise(ctx, rack).connect(bq(ctx, 'lowpass', 110, 0.6)).connect(bq(ctx, 'lowpass', 110, 0.6)).connect(low).connect(out);
    lfo(ctx, rack, 0.11, 0.4, low.gain);
    const metal = amp(ctx, 1);
    metal.connect(out);
    send(ctx, metal, s.cave, 0.8);
    const src = noise(ctx, rack);
    for (const f of [173, 241, 389, 617, 911]) src.connect(bq(ctx, 'bandpass', f, 40)).connect(amp(ctx, 0.5)).connect(metal);
    rack.every(ctx.currentTime + rand(3, 8), (t) => {
      clank(s, out, t, rand(0.08, 0.2), rand(220, 420));
      return t + rand(6, 18);
    });
  },

  /** Wentylacja w kopalni: szeroki szum, niski pomruk i buczenie wentylatora. */
  wentylacja(s, out, rack) {
    const { ctx } = s;
    const level = amp(ctx, 0.3);
    level.connect(out);
    send(ctx, level, s.cave, 0.2);
    noise(ctx, rack).connect(bq(ctx, 'lowpass', 900, 0.6)).connect(bq(ctx, 'highpass', 90, 0.6)).connect(level);
    noise(ctx, rack).connect(bq(ctx, 'lowpass', 150, 0.6)).connect(amp(ctx, 1.5)).connect(level);
    tone(ctx, rack, 'sawtooth', 46).connect(bq(ctx, 'lowpass', 220, 1)).connect(amp(ctx, 0.25)).connect(level);
    lfo(ctx, rack, 7.3, 0.02, level.gain);
  },

  /** Kapanie w ciszy: krople w długim pogłosie i ledwie słyszalny pomruk skały. */
  kapanie(s, out, rack) {
    const { ctx } = s;
    noise(ctx, rack).connect(bq(ctx, 'lowpass', 70, 0.6)).connect(bq(ctx, 'lowpass', 70, 0.6)).connect(amp(ctx, 1.2)).connect(out);
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 1);
    rack.every(ctx.currentTime + rand(0.2, 1), (t) => {
      const f = rand(900, 2400);
      blip(ctx, bus, t, { f0: f, f1: f * 1.9, glide: 0.035, peak: rand(0.08, 0.26), decay: 0.07, pan: rand(-0.8, 0.8) });
      return t + 0.3 + Math.random() * Math.random() * 2.8;
    });
  },

  /** Woda w kopalni: huczący szum, który faluje, i niskie bulgotanie. */
  woda(s, out, rack) {
    const { ctx } = s;
    const level = amp(ctx, 0.7);
    level.connect(out);
    send(ctx, level, s.cave, 0.5);
    noise(ctx, rack).connect(bq(ctx, 'lowpass', 650, 0.6)).connect(level);
    noise(ctx, rack).connect(bq(ctx, 'bandpass', 1500, 0.7)).connect(amp(ctx, 0.25)).connect(level);
    rack.every(ctx.currentTime, (t) => {
      level.gain.setTargetAtTime(rand(0.5, 0.9), t, 0.8);
      return t + rand(1.5, 4);
    });
    rack.every(ctx.currentTime, (t) => {
      const f = rand(150, 450);
      blip(ctx, level, t, { f0: f, f1: f * 1.5, glide: 0.06, peak: rand(0.1, 0.3), decay: rand(0.05, 0.12), pan: rand(-0.6, 0.6) });
      return t + rand(0.02, 0.15);
    });
  },

  /** Brzęczenie elektroniki: 100 Hz z sieci, wentylatory komputerów i pojedyncze kliknięcia przekaźników. */
  elektronika(s, out, rack) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.room, 0.3);
    tone(ctx, rack, 'sawtooth', 100).connect(bq(ctx, 'bandpass', 200, 1.5)).connect(amp(ctx, 0.05)).connect(bus);
    tone(ctx, rack, 'sine', 50).connect(amp(ctx, 0.06)).connect(bus);
    noise(ctx, rack).connect(bq(ctx, 'highpass', 400, 0.6)).connect(bq(ctx, 'lowpass', 3500, 0.6)).connect(amp(ctx, 0.05)).connect(bus);
    rack.every(ctx.currentTime + rand(1, 4), (t) => {
      relay(ctx, bus, t);
      if (Math.random() < 0.4) relay(ctx, bus, t + rand(0.06, 0.18));
      return t + rand(2, 9);
    });
  },

  /** Tony modemu: co kilka sekund krótka fraza z tonów BORNIT-a, jakby maszyna mruczała do siebie. */
  tony(s, out, rack) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(phoneBand(ctx, out));
    send(ctx, bus, s.room, 0.4);
    rack.every(ctx.currentTime + rand(2, 5), (t) => {
      let at = t;
      const n = 2 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) {
        const d = pick([0.07, 0.12, 0.2]);
        beep(ctx, bus, at, pick(FSK), d, 0.05);
        at += d + 0.02;
      }
      return at + rand(4, 11);
    });
  },

  /** Melodia BORNIT-a na wolności: motyw z tonów modemu, raz wyżej, raz oktawę niżej. */
  melodia(s, out, rack) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(phoneBand(ctx, out));
    send(ctx, bus, s.cave, 0.5);
    rack.every(ctx.currentTime + rand(1, 3), (t) => {
      const octave = Math.random() < 0.35 ? 0.5 : 1;
      let at = t;
      for (const [f, d] of MOTIF) {
        beep(ctx, bus, at, f * octave, d - 0.02, 0.06);
        at += d;
      }
      return at + rand(6, 11);
    });
  },

  /** Bicie serca: „lub-dub”, tętno z temperatury (Studio.heart). */
  serce(s, out, rack) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    rack.every(ctx.currentTime + 0.2, (t) => {
      heartbeat(ctx, bus, t, 1);
      heartbeat(ctx, bus, t + 0.24, 0.7);
      return t + 60 / s.heart.bpm;
    });
  },

  /** Telefon dzwoni obok: dzwonek elektromechaniczny, sekunda dzwonienia i cztery przerwy. */
  dzwonek(s, out, rack) {
    ringing(s, out, rack, false);
  },

  /** Telefon dzwoni dalej (na rynku, w kopalni): ciszej, ciemniej, w pogłosie. */
  dzwonek_daleko(s, out, rack) {
    ringing(s, out, rack, true);
  },
};

function car(s: Studio, out: AudioNode, t: number): void {
  const { ctx } = s;
  const up = rand(1.5, 4);
  const down = rand(2, 5);
  const end = t + up + down;
  const peak = rand(0.25, 0.6);
  const side = Math.random() < 0.5 ? -1 : 1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + up);
  g.gain.linearRampToValueAtTime(0, end);
  const pan = panner(ctx, side * 0.7);
  pan.pan.setValueAtTime(side * 0.7, t);
  pan.pan.linearRampToValueAtTime(-side * 0.7, end);
  g.connect(pan).connect(out);
  const f = rand(300, 550);
  const bp = bq(ctx, 'bandpass', f, 0.8);
  bp.frequency.setValueAtTime(f * 1.15, t);
  bp.frequency.linearRampToValueAtTime(f * 0.8, end);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  src.connect(bp).connect(g);
  src.start(t, Math.random() * 3);
  src.stop(end + 0.1);
  const engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  const ef = rand(45, 75);
  engine.frequency.setValueAtTime(ef * 1.05, t);
  engine.frequency.linearRampToValueAtTime(ef * 0.92, end);
  engine.connect(bq(ctx, 'lowpass', 180, 1)).connect(amp(ctx, 0.12)).connect(g);
  engine.start(t);
  engine.stop(end + 0.1);
}

function speaker(s: Studio, out: AudioNode, rack: Rack): void {
  const { ctx } = s;
  const f0 = rand(95, 235);
  const voice = tone(ctx, rack, 'sawtooth', f0);
  lfo(ctx, rack, rand(4, 6), f0 * 0.02, voice.frequency);
  const f1 = bq(ctx, 'bandpass', 500, 6);
  const f2 = bq(ctx, 'bandpass', 1500, 8);
  const level = amp(ctx, 0);
  voice.connect(f1).connect(level);
  voice.connect(f2).connect(amp(ctx, 0.6)).connect(level);
  level.connect(panner(ctx, rand(-0.8, 0.8))).connect(out);
  const loudness = rand(0.3, 1);
  let talking = Math.random() < 0.5;
  let phraseEnd = ctx.currentTime + rand(0, 2);
  rack.every(ctx.currentTime + rand(0, 1), (t) => {
    if (t >= phraseEnd) {
      talking = !talking;
      phraseEnd = t + (talking ? rand(1, 4) : rand(0.4, 2.8));
    }
    const syllable = rand(0.09, 0.29);
    if (!talking) {
      level.gain.setTargetAtTime(0, t, 0.05);
      return t + syllable;
    }
    const [a, b] = pick(VOWELS);
    f1.frequency.setTargetAtTime(a, t, 0.03);
    f2.frequency.setTargetAtTime(b, t, 0.03);
    voice.frequency.setTargetAtTime(f0 * rand(0.9, 1.15), t, 0.08);
    level.gain.setTargetAtTime(loudness * rand(0.5, 1), t, 0.02);
    level.gain.setTargetAtTime(loudness * 0.1, t + syllable * 0.7, 0.03);
    return t + syllable;
  });
}

function relay(ctx: BaseAudioContext, out: AudioNode, t: number): void {
  burst(ctx, out, t, { freq: 3000, q: 3, peak: 0.5, decay: 0.008 });
  blip(ctx, out, t, { f0: 1800, peak: 0.1, decay: 0.01 });
}

function heartbeat(ctx: BaseAudioContext, out: AudioNode, t: number, level: number): void {
  blip(ctx, out, t, { f0: 62, f1: 42, glide: 0.1, peak: 0.8 * level, attack: 0.004, decay: 0.16 });
  blip(ctx, out, t, { f0: 124, f1: 84, glide: 0.08, peak: 0.3 * level, attack: 0.004, decay: 0.08 });
  burst(ctx, out, t, { filter: 'lowpass', freq: 250, q: 0.7, peak: 0.2 * level, decay: 0.04 });
}

// Dzwonek telefonu: dwie miseczki, w które na przemian bije młoteczek 25 razy na sekundę.

/** Wysokości miseczek i ich niewspółmierne alikwoty. */
const GONGS = [1180, 1330] as const;
const PARTIALS = [[1, 1], [2.32, 0.5], [4.25, 0.25]] as const;

export interface Bell {
  /** Obwiednie obu miseczek. */
  readonly strikes: readonly [GainNode, GainNode];
  readonly oscillators: readonly OscillatorNode[];
}

/** Dzwonek z oscylatorów: obie miseczki ciche, dopóki `ring` nie uderzy. `far`: dalej, ciemniej, w pogłosie. */
export function bell(s: Studio, out: AudioNode, far: boolean): Bell {
  const { ctx } = s;
  const level = amp(ctx, far ? 0.12 : 0.1);
  const shaper = ctx.createWaveShaper();
  shaper.curve = softClip(1.8);
  const color = far ? bq(ctx, 'lowpass', 1500, 0.7) : bq(ctx, 'highpass', 300, 0.7);
  shaper.connect(color).connect(level).connect(out);
  send(ctx, level, far ? s.cave : s.room, far ? 0.9 : 0.35);
  const oscillators: OscillatorNode[] = [];
  const strikes = GONGS.map((g) => {
    const env = amp(ctx, 0);
    env.connect(shaper);
    for (const [ratio, gain] of PARTIALS) {
      const o = ctx.createOscillator();
      o.frequency.value = g * ratio;
      o.connect(amp(ctx, gain)).connect(env);
      oscillators.push(o);
    }
    return env;
  }) as [GainNode, GainNode];
  return { strikes, oscillators };
}

/** Jedno dzwonienie: `seconds` sekund uderzeń młoteczka od `t`. */
export function ring(b: Bell, t: number, seconds = 1): void {
  const strokes = Math.round(seconds * 25);
  for (let k = 0; k < strokes; k++) {
    const env = b.strikes[k % 2]!.gain;
    const at = t + k * 0.04;
    env.setValueAtTime(1, at);
    env.exponentialRampToValueAtTime(0.3, at + 0.079);
  }
  for (const env of b.strikes) env.gain.setTargetAtTime(0, t + strokes * 0.04, 0.12);
}

function ringing(s: Studio, out: AudioNode, rack: Rack, far: boolean): void {
  const { ctx } = s;
  const b = bell(s, out, far);
  for (const o of b.oscillators) {
    o.start(ctx.currentTime);
    rack.keep(o);
  }
  rack.every(ctx.currentTime + 0.4, (t) => {
    ring(b, t);
    return t + 5;
  });
}
