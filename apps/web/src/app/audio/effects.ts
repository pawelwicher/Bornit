// Przepisy na pojedyncze dźwięki (efekt `sound` w danych). Każdy planuje wszystko od chwili `t`
// i mieści się w długości z catalog.ts. Opisane w tekstach autorskich, więc dźwięk idzie za tekstem:
// np. drzwi garażu zgrzytają po betonie, a zamek pracowni ma pokrętła, nie klawiaturę.
import type { SoundId } from './catalog';
import {
  amp, beep, blip, bq, burst, clank, crackle, grind, noiseBuffer, phoneBand, rand, send, softClip, swell, thump, type Studio,
} from './dsp';
import { bell, FSK, MOTIF, ring } from './layers';

export type EffectRecipe = (s: Studio, out: AudioNode, t: number) => void;

/** Strojenie głośności po pomiarze (#dzwieki): szczyty około −6 dBFS, wstrząs najgłośniejszy. */
export const EFFECT_TRIM: Readonly<Record<SoundId, number>> = {
  wybieranie: 0.6, modem: 0.6, drzwi_garazu: 0.6, winda: 0.7, wstrzas: 0.8, telefon_daleko: 0.4, silnik: 0.25, zamek: 0.7,
  pukanie: 0.6, dzwignia: 0.7, dzwignia_iskry: 0.7, wylacznik: 0.7, bornit: 0.6, woda: 0.5, bulgot: 0.6,
};

export const EFFECTS: Readonly<Record<SoundId, EffectRecipe>> = {
  /** Żeton wpada do automatu, tarcza wybiera numer, dwa sygnały w słuchawce i trzask (budka na rynku). */
  wybieranie(s, out, t) {
    const { ctx } = s;
    const room = amp(ctx, 1);
    room.connect(out);
    send(ctx, room, s.room, 0.4);
    blip(ctx, room, t, { f0: 2800, peak: 0.12, decay: 0.12 });
    blip(ctx, room, t, { f0: 4150, peak: 0.06, decay: 0.09 });
    blip(ctx, room, t + 0.13, { f0: 2800, peak: 0.06, decay: 0.08 });
    thump(ctx, room, t + 0.32, 0.25, 160, 0.06);
    // Dwie cyfry na tarczy: nakręcenie (grzechotka) i impulsy w słuchawce.
    let at = t + 0.6;
    for (const digit of [3, 5]) {
      for (let k = 0; k < 6; k++) burst(ctx, room, at + k * 0.04, { freq: 3500, q: 4, peak: 0.08, decay: 0.006 });
      at += 0.35;
      for (let k = 0; k < digit; k++) burst(ctx, room, at + k * 0.1, { freq: 1500, q: 2, peak: 0.3, decay: 0.008 });
      at += digit * 0.1 + 0.15;
    }
    const line = amp(ctx, 1);
    line.connect(phoneBand(ctx, room));
    beep(ctx, line, t + 2.4, 425, 0.6, 0.25);
    beep(ctx, line, t + 3.4, 425, 0.6, 0.25);
    crackle(ctx, line, t + 4.2, 0.25, { rate: 120, peak: 0.4, freq: [600, 2500] });
  },

  /** Pisk modemu w słuchawce: ton odpowiedzi 2100 Hz, potem świergot danych i trzask. */
  modem(s, out, t) {
    const { ctx } = s;
    const line = amp(ctx, 1);
    line.connect(phoneBand(ctx, out));
    const answer = ctx.createOscillator();
    answer.frequency.value = 2100;
    const ag = ctx.createGain();
    ag.gain.setValueAtTime(0, t);
    ag.gain.linearRampToValueAtTime(0.16, t + 0.02);
    // Odwrócenie fazy co 450 ms słychać jako krótkie kliknięcie.
    for (const at of [t + 0.45, t + 0.9]) {
      ag.gain.setValueAtTime(0.16, at - 0.004);
      ag.gain.linearRampToValueAtTime(0.02, at);
      ag.gain.linearRampToValueAtTime(0.16, at + 0.004);
    }
    ag.gain.setValueAtTime(0.16, t + 1.1);
    ag.gain.linearRampToValueAtTime(0, t + 1.12);
    answer.connect(ag).connect(line);
    answer.start(t);
    answer.stop(t + 1.2);
    // Dane: kwadrat skacze między 1200 i 2400 Hz co kilka milisekund, do tego szum.
    const data = ctx.createOscillator();
    data.type = 'square';
    const dg = ctx.createGain();
    dg.gain.setValueAtTime(0, t + 1.15);
    dg.gain.linearRampToValueAtTime(0.06, t + 1.2);
    for (let at = t + 1.15; at < t + 3; at += rand(0.002, 0.005)) data.frequency.setValueAtTime(Math.random() < 0.5 ? 1200 : 2400, at);
    for (let at = t + 1.2; at < t + 3; at += 0.09) dg.gain.setValueAtTime(rand(0.035, 0.07), at);
    dg.gain.setValueAtTime(0.06, t + 3);
    dg.gain.linearRampToValueAtTime(0, t + 3.02);
    data.connect(bq(ctx, 'lowpass', 3000, 0.7)).connect(dg).connect(line);
    data.start(t + 1.15);
    data.stop(t + 3.05);
    swell(ctx, line, t + 1.2, { filter: 'bandpass', freq: 1800, q: 0.8, peak: 0.12, rise: 0.05, hold: 1.7, fall: 0.03 });
    crackle(ctx, line, t + 3.05, 0.2, { rate: 150, peak: 0.45, freq: [500, 2500] });
  },

  /** Drzwi garażu 117 zgrzytają po betonie i opierają się o ścianę. */
  drzwi_garazu(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.room, 0.3);
    grind(ctx, bus, t, 1.1, { freq: 900, peak: 0.35, creak: 70 });
    grind(ctx, bus, t, 1.1, { freq: 2600, peak: 0.08 });
    thump(ctx, bus, t + 1.2, 0.45, 85, 0.25);
    burst(ctx, bus, t + 1.2, { freq: 600, q: 1, peak: 0.15, decay: 0.12 });
  },

  /** Zjazd windą: dwa dzwonki sygnałowe, szarpnięcie, klatka leci w dół, zwalnia i staje. */
  winda(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 0.5);
    for (const at of [t, t + 0.6]) {
      blip(ctx, bus, at, { f0: 820, peak: 0.25, decay: 1.2 });
      blip(ctx, bus, at, { f0: 1903, peak: 0.1, decay: 0.8 });
      blip(ctx, bus, at, { f0: 3121, peak: 0.05, decay: 0.5 });
    }
    clank(s, bus, t + 1.5, 0.5, 260);
    // Jazda: pomruk i świst rosną, klatka grzechocze coraz gęściej, silnik wyje.
    swell(ctx, bus, t + 1.6, { freq: 300, peak: 0.7, rise: 2.5, hold: 2.3, fall: 1.4 });
    swell(ctx, bus, t + 1.6, { filter: 'bandpass', freq: 700, freqEnd: 1300, q: 1, peak: 0.18, rise: 2.5, hold: 2, fall: 1.6 });
    crackle(ctx, bus, t + 1.8, 5, { rate: 18, peak: 0.12, freq: [1500, 4000], decay: [0.01, 0.03] });
    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(80, t + 1.6);
    motor.frequency.linearRampToValueAtTime(140, t + 4.2);
    motor.frequency.setValueAtTime(140, t + 5.8);
    motor.frequency.linearRampToValueAtTime(70, t + 7.2);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0, t + 1.6);
    mg.gain.linearRampToValueAtTime(0.08, t + 3);
    mg.gain.setValueAtTime(0.08, t + 6);
    mg.gain.linearRampToValueAtTime(0, t + 7.3);
    motor.connect(bq(ctx, 'lowpass', 400, 1)).connect(mg).connect(bus);
    motor.start(t + 1.6);
    motor.stop(t + 7.4);
    clank(s, bus, t + 7.3, 0.45, 230);
  },

  /** Tąpnięcie i drugi wstrząs: potężne, niskie uderzenie, potem sypiące się kamienie i trzeszczenie stropu. */
  wstrzas(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 0.6);
    blip(ctx, bus, t, { f0: 48, f1: 26, glide: 1.5, peak: 0.9, attack: 0.01, decay: 2.5 });
    blip(ctx, bus, t, { f0: 96, f1: 50, glide: 1, peak: 0.45, attack: 0.01, decay: 1.2 });
    swell(ctx, bus, t, { freq: 180, peak: 0.9, rise: 0.05, hold: 0.6, fall: 3 });
    swell(ctx, bus, t + 0.05, { filter: 'bandpass', freq: 400, q: 0.8, peak: 0.35, rise: 0.05, hold: 0.4, fall: 2 });
    crackle(ctx, bus, t + 0.25, 3.8, { rate: 40, peak: 0.3, freq: [700, 3200], fall: true, decay: [0.01, 0.07] });
    for (let k = 0; k < 7; k++) thump(ctx, bus, t + rand(0.3, 3.5), rand(0.1, 0.3), rand(90, 160), rand(0.1, 0.2));
  },

  /** Telefon dzwoni gdzieś daleko w kopalni: dwa dzwonienia w pogłosie. */
  telefon_daleko(s, out, t) {
    const { ctx } = s;
    const b = bell(s, out, true);
    for (const o of b.oscillators) {
      o.start(t);
      o.stop(t + 6.5);
    }
    ring(b, t + 0.1);
    ring(b, t + 5.1);
  },

  /** Ładowarka: rozrusznik kręci i gaśnie, za drugim razem silnik łapie i ryczy, aż hala dudni. */
  silnik(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 0.7);
    const crank = (from: number, seconds: number) => {
      for (let at = from; at < from + seconds; at += 0.11) {
        thump(ctx, bus, at, 0.22, 85, 0.06);
        burst(ctx, bus, at, { freq: 900, q: 1, peak: 0.08, decay: 0.05 });
      }
      swell(ctx, bus, from, { filter: 'bandpass', freq: 260, q: 4, peak: 0.12, rise: 0.05, hold: seconds - 0.1, fall: 0.05 });
    };
    crank(t, 0.9);
    crank(t + 1.4, 0.7);
    // Silnik: piła o częstotliwości zapłonów przez przester i filtr, obroty skaczą i opadają do wolnych.
    const engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const start = t + 2.1;
    engine.frequency.setValueAtTime(12, start);
    engine.frequency.linearRampToValueAtTime(30, start + 0.6);
    engine.frequency.linearRampToValueAtTime(19, start + 1.6);
    engine.frequency.setValueAtTime(19, start + 3);
    engine.frequency.linearRampToValueAtTime(24, start + 3.6);
    const shaper = ctx.createWaveShaper();
    shaper.curve = softClip(4);
    const eg = ctx.createGain();
    eg.gain.setValueAtTime(0, start);
    eg.gain.linearRampToValueAtTime(0.5, start + 0.15);
    eg.gain.setValueAtTime(0.5, start + 3.3);
    eg.gain.linearRampToValueAtTime(0, start + 4.3);
    engine.connect(shaper).connect(bq(ctx, 'lowpass', 420, 1.2)).connect(eg).connect(bus);
    engine.start(start);
    engine.stop(start + 4.4);
    const rough = ctx.createBufferSource();
    rough.buffer = noiseBuffer(ctx);
    rough.loop = true;
    const rg = ctx.createGain();
    rg.gain.value = 0;
    const ram = ctx.createGain();
    ram.gain.value = 0.5;
    engine.connect(ram.gain);
    rough.connect(bq(ctx, 'bandpass', 700, 0.8)).connect(ram).connect(rg).connect(bus);
    rg.gain.setValueAtTime(0, start);
    rg.gain.linearRampToValueAtTime(0.25, start + 0.15);
    rg.gain.setValueAtTime(0.25, start + 3.3);
    rg.gain.linearRampToValueAtTime(0, start + 4.3);
    rough.start(start, Math.random() * 3);
    rough.stop(start + 4.4);
  },

  /** Zamek szyfrowy pracowni: pokrętła terkoczą, ostatnie wskakuje, zamek szczęka, drzwi odskakują. */
  zamek(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 0.35);
    let at = t;
    for (let k = 0; k < 8; k++) {
      burst(ctx, bus, at, { freq: 3500, q: 4, peak: 0.25, decay: 0.006 });
      blip(ctx, bus, at, { f0: 2400, peak: 0.05, decay: 0.008 });
      at += rand(0.08, 0.12);
    }
    burst(ctx, bus, t + 1, { freq: 2500, q: 2, peak: 0.45, decay: 0.012 });
    clank(s, bus, t + 1.3, 0.35, 410);
    burst(ctx, bus, t + 1.3, { freq: 900, q: 1.2, peak: 0.5, decay: 0.08 });
    thump(ctx, bus, t + 1.7, 0.55, 70, 0.25);
    swell(ctx, bus, t + 1.7, { filter: 'bandpass', freq: 400, q: 0.8, peak: 0.15, rise: 0.05, hold: 0.1, fall: 0.5 });
  },

  /** Trzy stuknięcia w ścianę komory, cisza, a potem zza ściany słabiej: trzy i jeszcze trzy. */
  pukanie(s, out, t) {
    const { ctx } = s;
    const near = amp(ctx, 1);
    near.connect(out);
    send(ctx, near, s.room, 0.3);
    const far = amp(ctx, 1);
    far.connect(bq(ctx, 'lowpass', 600, 0.7)).connect(out);
    send(ctx, far, s.cave, 0.4);
    const knock = (bus: AudioNode, at: number, peak: number) => {
      blip(ctx, bus, at, { f0: 180, f1: 120, peak, decay: 0.07 });
      burst(ctx, bus, at, { freq: 500, q: 1.5, peak: peak * 0.6, decay: 0.03 });
    };
    for (const k of [0, 0.28, 0.56]) knock(near, t + k, 0.6);
    for (const k of [2.2, 2.5, 2.8]) knock(far, t + k, 0.35);
    for (const k of [3.6, 3.9, 4.2]) knock(far, t + k, 0.3);
  },

  /** Dźwignia w rozdzielni: idzie ciężko, nagle puszcza, za ścianą syk i stuk otwieranych drzwi. */
  dzwignia(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 0.4);
    grind(ctx, bus, t, 1.1, { freq: 350, peak: 0.3, creak: 55 });
    clank(s, bus, t + 1.15, 0.55, 300);
    swell(ctx, bus, t + 1.4, { filter: 'highpass', freq: 2500, peak: 0.18, rise: 0.05, hold: 0.3, fall: 0.6 });
    const far = amp(ctx, 1);
    far.connect(bq(ctx, 'lowpass', 900, 0.7)).connect(bus);
    thump(ctx, far, t + 2.5, 0.4, 110, 0.2);
  },

  /** Dźwignia awaryjna: zgrzyt, iskry z tablicy, potem gdzieś dalej z hukiem odskakują rygle. */
  dzwignia_iskry(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 0.45);
    grind(ctx, bus, t, 1.1, { freq: 350, peak: 0.3, creak: 55 });
    crackle(ctx, bus, t + 0.9, 1.2, { rate: 35, peak: 0.35, freq: [2000, 6000], fall: true, decay: [0.004, 0.02] });
    swell(ctx, bus, t + 0.9, { filter: 'bandpass', freq: 200, q: 3, peak: 0.08, rise: 0.02, hold: 0.25, fall: 0.1 });
    const far = amp(ctx, 1);
    far.connect(bq(ctx, 'lowpass', 1200, 0.7)).connect(bus);
    for (const at of [t + 2.3, t + 2.55]) {
      clank(s, far, at, 0.5, 250);
      thump(ctx, far, at, 0.4, 80, 0.25);
    }
  },

  /** Wyłącznik gniazda: zerwana plomba, szczęk przełącznika, gasnące lampki, przeciągły pisk terminala. */
  wylacznik(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.room, 0.3);
    grind(ctx, bus, t, 0.15, { freq: 2500, peak: 0.15 });
    thump(ctx, bus, t + 0.3, 0.45, 160, 0.1);
    burst(ctx, bus, t + 0.3, { freq: 2000, q: 2, peak: 0.5, decay: 0.01 });
    for (const at of [0.55, 0.8, 1.05]) burst(ctx, bus, t + at, { freq: 3000, q: 3, peak: 0.25, decay: 0.008 });
    // Pisk terminala za ścianą: ton zjeżdża z 2200 na 1400 Hz.
    const squeal = ctx.createOscillator();
    squeal.type = 'square';
    squeal.frequency.setValueAtTime(2200, t + 1.1);
    squeal.frequency.exponentialRampToValueAtTime(1400, t + 2.8);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0, t + 1.1);
    sg.gain.linearRampToValueAtTime(0.05, t + 1.15);
    sg.gain.setValueAtTime(0.05, t + 2.6);
    sg.gain.linearRampToValueAtTime(0, t + 2.9);
    squeal.connect(bq(ctx, 'lowpass', 2500, 0.7)).connect(sg).connect(bus);
    squeal.start(t + 1.1);
    squeal.stop(t + 3);
  },

  /** Płytka modemu w slocie: kliknięcie, tony BORNIT-a w górę i jego motyw, ruszają wentylatory, odskakują rygle. */
  bornit(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 0.45);
    burst(ctx, bus, t, { freq: 3000, q: 3, peak: 0.35, decay: 0.01 });
    blip(ctx, bus, t, { f0: 1500, peak: 0.08, decay: 0.02 });
    const line = amp(ctx, 1);
    line.connect(phoneBand(ctx, bus));
    let at = t + 0.3;
    for (const f of FSK) {
      beep(ctx, line, at, f, 0.1, 0.07);
      at += 0.12;
    }
    at += 0.15;
    for (const [f, d] of MOTIF) {
      beep(ctx, line, at, f, d - 0.02, 0.08);
      at += d;
    }
    swell(ctx, bus, t + 1.5, { filter: 'bandpass', freq: 200, freqEnd: 1200, q: 0.8, peak: 0.25, rise: 2.5, hold: 1, fall: 0.5 });
    const whine = ctx.createOscillator();
    whine.frequency.setValueAtTime(80, t + 1.5);
    whine.frequency.exponentialRampToValueAtTime(420, t + 4);
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0, t + 1.5);
    wg.gain.linearRampToValueAtTime(0.05, t + 3);
    wg.gain.setValueAtTime(0.05, t + 4.8);
    wg.gain.linearRampToValueAtTime(0, t + 5.4);
    whine.connect(wg).connect(bus);
    whine.start(t + 1.5);
    whine.stop(t + 5.5);
    for (const a of [t + 3.6, t + 3.85]) {
      clank(s, bus, a, 0.55, 240);
      thump(ctx, bus, a, 0.45, 75, 0.25);
    }
  },

  /** Zawór: koło skrzypi, rura dudni, woda wali w ścianę rudy, elektrody syczą i trzaskają. */
  woda(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(out);
    send(ctx, bus, s.cave, 0.5);
    const squeak = ctx.createOscillator();
    squeak.frequency.setValueAtTime(700, t);
    squeak.frequency.linearRampToValueAtTime(950, t + 0.8);
    const vib = ctx.createOscillator();
    vib.frequency.value = 9;
    const vg = ctx.createGain();
    vg.gain.value = 25;
    vib.connect(vg).connect(squeak.frequency);
    const qg = ctx.createGain();
    qg.gain.setValueAtTime(0, t);
    for (let at = t; at < t + 0.8; at += rand(0.03, 0.07)) qg.gain.setValueAtTime(rand(0, 0.07), at);
    qg.gain.setValueAtTime(0, t + 0.8);
    squeak.connect(bq(ctx, 'bandpass', 900, 3)).connect(qg).connect(bus);
    for (const o of [squeak, vib]) {
      o.start(t);
      o.stop(t + 0.85);
    }
    for (const at of [0.9, 1.1, 1.25]) thump(ctx, bus, t + at, 0.4, 65, 0.3);
    clank(s, bus, t + 0.9, 0.15, 180);
    swell(ctx, bus, t + 1.4, { freq: 1800, peak: 0.55, rise: 0.4, hold: 2.7, fall: 1 });
    swell(ctx, bus, t + 1.4, { filter: 'bandpass', freq: 600, q: 0.7, peak: 0.4, rise: 0.4, hold: 2.7, fall: 1 });
    swell(ctx, bus, t + 1.8, { filter: 'highpass', freq: 3000, peak: 0.18, rise: 0.3, hold: 2, fall: 0.6 });
    crackle(ctx, bus, t + 1.6, 2.2, { rate: 25, peak: 0.3, freq: [1500, 5000], fall: true, decay: [0.004, 0.02] });
  },

  /** Woda przerywa się do niższej części hali: głuchy bulgot z dołu. */
  bulgot(s, out, t) {
    const { ctx } = s;
    const bus = amp(ctx, 1);
    bus.connect(bq(ctx, 'lowpass', 900, 0.7)).connect(out);
    send(ctx, bus, s.cave, 0.8);
    swell(ctx, bus, t, { freq: 300, peak: 0.45, rise: 0.4, hold: 1.4, fall: 1 });
    for (let at = t + 0.1; at < t + 2.6; at += rand(0.03, 0.14)) {
      const f = rand(90, 260);
      blip(ctx, bus, at, { f0: f, f1: f * 1.6, glide: 0.08, peak: rand(0.15, 0.4), decay: rand(0.06, 0.15) });
    }
  },
};
