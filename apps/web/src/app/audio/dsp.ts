// Klocki syntezy w Web Audio: szum, filtry, obwiednie, pogłos i harmonogram zdarzeń. Działają też
// w OfflineAudioContext, więc strona odsłuchu (#dzwieki) może zmierzyć poziom każdego dźwięku.

/** Wspólne miejsce dla przepisów: kontekst, dwa pogłosy i tętno serca. */
export interface Studio {
  readonly ctx: BaseAudioContext;
  /** Krótki pogłos: wnętrza, budka, biuro. */
  readonly room: AudioNode;
  /** Długi pogłos: kopalnia, stacja, hala. */
  readonly cave: AudioNode;
  /** Tętno warstwy `serce` (na minutę), czytane przy każdym uderzeniu. */
  readonly heart: { bpm: number };
}

/** Zdarzenia warstwy planujemy z takim wyprzedzeniem (s), żeby przeżyły przyduszone zegary w tle. */
const LOOKAHEAD = 2;
const TICK_MS = 250;

/**
 * Źródła i zegary jednej warstwy, żeby dało się ją zatrzymać naraz. W OfflineAudioContext
 * `every` planuje od razu wszystko do końca nagrania.
 */
export class Rack {
  private readonly ctx: BaseAudioContext;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly timers: ReturnType<typeof setInterval>[] = [];

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
  }

  /** Źródło grające aż do zatrzymania warstwy. */
  keep<T extends AudioScheduledSourceNode>(node: T): T {
    this.sources.push(node);
    return node;
  }

  /** Zdarzenie powtarzane: `fire(t)` planuje dźwięk na czas t i zwraca czas następnego. */
  every(first: number, fire: (t: number) => number): void {
    let next = first;
    const pump = (until: number) => {
      while (next < until) next = Math.max(next + 0.005, fire(next));
    };
    if (isOffline(this.ctx)) {
      pump(this.ctx.length / this.ctx.sampleRate);
      return;
    }
    pump(this.ctx.currentTime + LOOKAHEAD);
    this.timers.push(setInterval(() => pump(this.ctx.currentTime + LOOKAHEAD), TICK_MS));
  }

  stop(): void {
    for (const t of this.timers) clearInterval(t);
    this.timers.length = 0;
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        // Już zatrzymane.
      }
    }
    this.sources.length = 0;
  }
}

function isOffline(ctx: BaseAudioContext): ctx is OfflineAudioContext {
  return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
}

export const rand = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T;
}

/** Szum biały: 4 s w dwóch niezależnych kanałach, wspólny dla całego kontekstu. */
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

/** Szum w pętli do końca warstwy. */
export function noise(ctx: BaseAudioContext, rack: Rack, when = ctx.currentTime): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  src.start(when, Math.random() * 3.5);
  return rack.keep(src);
}

export function bq(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

export function amp(ctx: BaseAudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

export function panner(ctx: BaseAudioContext, value: number): StereoPannerNode {
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, value));
  return p;
}

/** Oscylator grający do końca warstwy. */
export function tone(ctx: BaseAudioContext, rack: Rack, type: OscillatorType, frequency: number, detune = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = frequency;
  o.detune.value = detune;
  o.start(ctx.currentTime);
  return rack.keep(o);
}

/** Wolna modulacja parametru: `param` waha się o ±depth wokół swojej wartości. */
export function lfo(ctx: BaseAudioContext, rack: Rack, rate: number, depth: number, param: AudioParam): void {
  const o = tone(ctx, rack, 'sine', rate);
  const g = amp(ctx, depth);
  o.connect(g).connect(param);
}

/** Wysyłka do pogłosu (albo innego wejścia) z własną głośnością. */
export function send(ctx: BaseAudioContext, from: AudioNode, to: AudioNode, level: number): void {
  from.connect(amp(ctx, level)).connect(to);
}

/**
 * Pasmo telefonu (300–3400 Hz) z lekkim przesterowaniem słuchawki. Przester podbija ciche sygnały
 * około 2,5 raza, więc na wyjściu jest go tyle samo mniej.
 */
export function phoneBand(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const hp = bq(ctx, 'highpass', 320, 0.8);
  const lp = bq(ctx, 'lowpass', 3300, 0.9);
  const shaper = ctx.createWaveShaper();
  shaper.curve = softClip(2.5);
  hp.connect(lp).connect(shaper).connect(amp(ctx, 0.4)).connect(out);
  return hp;
}

/** Krzywa łagodnego przesterowania (tanh). */
export function softClip(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

/**
 * Odpowiedź impulsowa pogłosu: szum gasnący wykładniczo, przyciemniony filtrem jednobiegunowym
 * (`dark` od 0 do 1), osobny w każdym kanale, żeby pogłos był szeroki.
 */
export function impulse(ctx: BaseAudioContext, seconds: number, decay: number, dark: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lp = lp * dark + white * (1 - dark);
      data[i] = lp * Math.pow(1 - i / length, decay);
    }
  }
  return buffer;
}

export function reverb(ctx: BaseAudioContext, seconds: number, decay: number, dark: number, level: number): { input: AudioNode; output: AudioNode } {
  const conv = ctx.createConvolver();
  conv.buffer = impulse(ctx, seconds, decay, dark);
  const out = amp(ctx, level);
  conv.connect(out);
  return { input: conv, output: out };
}

/**
 * Płynne przejście parametru do wartości: od chwili `at` (nie wcześniej niż teraz), w czasie około
 * `fade` s. Bieżąca wartość zostaje do chwili `at`.
 */
export function glide(ctx: BaseAudioContext, param: AudioParam, value: number, at: number, fade: number): void {
  const now = ctx.currentTime;
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(now);
  } else {
    const current = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
  }
  param.setTargetAtTime(value, Math.max(at, now), Math.max(0.01, fade / 4));
}

// Pojedyncze dźwięki zbudowane z węzłów, które same się zatrzymują.

export interface BlipOptions {
  type?: OscillatorType;
  /** Częstotliwość na początku i na końcu (wykładniczo w czasie `glide`). */
  f0: number;
  f1?: number;
  glide?: number;
  peak: number;
  attack?: number;
  decay: number;
  pan?: number;
}

/** Krótki ton z obwiednią: kropla, stuknięcie, uderzenie serca, dzwonek sygnałowy. */
export function blip(ctx: BaseAudioContext, out: AudioNode, t: number, o: BlipOptions): void {
  const attack = o.attack ?? 0.003;
  const end = t + attack + o.decay;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0, t);
  if (o.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glide ?? o.decay));
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(g);
  if (o.pan) g.connect(panner(ctx, o.pan)).connect(out);
  else g.connect(out);
  osc.start(t);
  osc.stop(end + 0.02);
}

export interface BurstOptions {
  filter?: BiquadFilterType;
  freq: number;
  q?: number;
  /** Częstotliwość filtra na końcu (wykładniczo). */
  freqEnd?: number;
  peak: number;
  attack?: number;
  /** Czas utrzymania przed wygasaniem. */
  hold?: number;
  decay: number;
  pan?: number;
}

/** Krótki szum przez filtr: trzask, szuranie, syk, łoskot. */
export function burst(ctx: BaseAudioContext, out: AudioNode, t: number, o: BurstOptions): void {
  const attack = o.attack ?? 0.002;
  const hold = o.hold ?? 0;
  const end = t + attack + hold + o.decay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = bq(ctx, o.filter ?? 'bandpass', o.freq, o.q ?? 1);
  if (o.freqEnd !== undefined) {
    f.frequency.setValueAtTime(o.freq, t);
    f.frequency.exponentialRampToValueAtTime(o.freqEnd, end);
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.peak, t + attack);
  if (hold > 0) g.gain.setValueAtTime(o.peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  src.connect(f).connect(g);
  if (o.pan) g.connect(panner(ctx, o.pan)).connect(out);
  else g.connect(out);
  src.start(t, Math.random() * 3.5);
  src.stop(end + 0.02);
}

/** Trzaski (iskry, sypiące się kamienie) od `t` przez `seconds`, coraz rzadsze, gdy `fall`. */
export function crackle(
  ctx: BaseAudioContext, out: AudioNode, t: number, seconds: number,
  o: { rate: number; peak: number; freq: [number, number]; fall?: boolean; decay?: [number, number] },
): void {
  let at = t;
  while (at < t + seconds) {
    const progress = (at - t) / seconds;
    const level = o.fall ? 1 - progress * 0.85 : 1;
    burst(ctx, out, at, {
      freq: rand(o.freq[0], o.freq[1]), q: rand(0.8, 3), peak: o.peak * level * rand(0.25, 1),
      decay: rand(...(o.decay ?? [0.008, 0.04])), pan: rand(-0.7, 0.7),
    });
    at += -Math.log(1 - Math.random()) / (o.rate * level);
  }
}

/** Uderzenie w metal: krótki trzask i kilka niewspółmiernych tonów, które długo wybrzmiewają. */
export function clank(s: Studio, out: AudioNode, t: number, peak: number, base = 311): void {
  const { ctx } = s;
  const bus = amp(ctx, 1);
  bus.connect(out);
  send(ctx, bus, s.cave, 0.7);
  burst(ctx, bus, t, { freq: 1400, q: 1.5, peak: peak * 0.8, decay: 0.05 });
  for (const [ratio, level, decay] of [[1, 1, 0.9], [1.51, 0.7, 0.7], [2.39, 0.5, 0.5], [3.32, 0.35, 0.35], [5.03, 0.2, 0.25]] as const) {
    blip(ctx, bus, t, { f0: base * ratio, peak: peak * level * 0.25, decay, attack: 0.002 });
  }
  blip(ctx, bus, t, { f0: 90, f1: 55, peak: peak * 0.6, decay: 0.18 });
}

/** Głuche uderzenie: niski ton opadający i szum (słychać je także w głośnikach laptopa). */
export function thump(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, f = 90, decay = 0.2): void {
  blip(ctx, out, t, { f0: f, f1: f * 0.6, peak, decay });
  blip(ctx, out, t, { f0: f * 2, f1: f * 1.2, peak: peak * 0.4, decay: decay * 0.6 });
  burst(ctx, out, t, { filter: 'lowpass', freq: f * 4, q: 0.7, peak: peak * 0.5, decay: decay * 0.5 });
}

/** Szuranie i zgrzyt: szum z poszarpaną głośnością i skrzypiący ton (drzwi, dźwignia). */
export function grind(ctx: BaseAudioContext, out: AudioNode, t: number, seconds: number, o: { freq: number; peak: number; creak?: number }): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = bq(ctx, 'bandpass', o.freq, 1.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  for (let at = t; at < t + seconds; at += rand(0.012, 0.03)) g.gain.setValueAtTime(o.peak * rand(0.2, 1), at);
  g.gain.setTargetAtTime(0.0001, t + seconds, 0.03);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 3);
  src.stop(t + seconds + 0.3);
  if (o.creak) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const cf = bq(ctx, 'bandpass', o.creak * 8, 4);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t);
    for (let at = t; at < t + seconds; at += rand(0.03, 0.08)) {
      osc.frequency.setValueAtTime(o.creak * rand(0.8, 1.3), at);
      cg.gain.setValueAtTime(o.peak * rand(0, 0.6), at);
    }
    cg.gain.setTargetAtTime(0.0001, t + seconds, 0.03);
    osc.connect(cf).connect(cg).connect(out);
    osc.start(t);
    osc.stop(t + seconds + 0.3);
  }
}

/** Ton o stałej wysokości z łagodnym początkiem i końcem (sygnał w słuchawce, tony modemu). */
export function beep(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, seconds: number, peak: number, type: OscillatorType = 'sine'): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = f;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.006);
  g.gain.setValueAtTime(peak, t + seconds - 0.008);
  g.gain.linearRampToValueAtTime(0, t + seconds);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

/** Szum przez filtr z obwiednią: narastanie, utrzymanie, wygasanie (woda, wiatr w szybie, wentylatory). */
export function swell(
  ctx: BaseAudioContext, out: AudioNode, t: number,
  o: { filter?: BiquadFilterType; freq: number; freqEnd?: number; q?: number; peak: number; rise: number; hold: number; fall: number },
): void {
  const end = t + o.rise + o.hold + o.fall;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const f = bq(ctx, o.filter ?? 'lowpass', o.freq, o.q ?? 0.7);
  if (o.freqEnd !== undefined) {
    f.frequency.setValueAtTime(o.freq, t);
    f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.rise + o.hold);
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.peak, t + o.rise);
  g.gain.setValueAtTime(o.peak, t + o.rise + o.hold);
  g.gain.linearRampToValueAtTime(0, end);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 3);
  src.stop(end + 0.05);
}
