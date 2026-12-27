// The game's three looping tracks, written as notes: [midi note, start beat, length in beats].
import { curve, drive, filter, fm, gateEnv, glide, hitEnv, master, midi, Mix, mix, modal, noise, pluck, reverb, samples, saw, scale, shape, sine, SR } from './dsp.mjs';
import { brass, cymbal, drum, voices } from './sfx.mjs';

/** Room before and after the loop, so the few milliseconds an mp3 adds never reach the seam. */
export const LEAD = 0.1;

/** Notes repeat a lot, so every sound is rendered once and kept. */
const once = () => {
  const kept = new Map();
  return (key, make) => {
    if (!kept.has(key)) kept.set(key, make());
    return kept.get(key);
  };
};

/* ---------- instruments ---------- */
const note = (x, gate, attack, release, sustain = 1) => shape(x, gateEnv(attack, gate, release, sustain));
const stack = (sec, freq, detune, rng) => mix(...detune.map((d) => saw(sec, freq * (1 + d), rng())));
const WIDE = [-0.0095, -0.0055, -0.002, 0.0025, 0.006, 0.0105];
const pad = (gate, freq, tone, rng) => scale(filter(note(stack(gate + 0.9, freq, WIDE, rng), gate, 0.35, 0.9), 'lp', (t) => tone * (0.8 + 0.35 * Math.sin(t * 1.1)), 0.8), 0.13);
/** Short bow strokes of a string section. */
const spiccato = (gate, freq, tone, rng) => scale(filter(filter(note(stack(gate + 0.12, freq, [-0.007, -0.003, 0.001, 0.004, 0.008], rng), gate, 0.009, 0.12, 0.45), 'lp', glide(tone, tone * 0.35, 0.16), 0.9), 'hp', 130), 0.2);
const bass = (gate, freq, tone, dirt) =>
  mix(scale(drive(filter(note(mix(saw(gate + 0.06, freq), saw(gate + 0.06, freq * 1.004, 0.4)), gate, 0.004, 0.05, 0.75), 'lp', glide(tone, tone * 0.3, 0.2), 1.3), dirt), 0.34), scale(note(sine(gate + 0.06, freq), gate, 0.004, 0.05), 0.42));
/** Electric piano: a soft tine over a round body. */
const tines = (gate, freq, soft) =>
  shape(mix(scale(fm(gate + 0.5, freq, 1, glide(1.5 * soft, 0.12, 0.7)), 0.5), scale(fm(gate + 0.5, freq, 14, glide(0.35 * soft, 0.01, 0.12)), 0.22)), (t) => gateEnv(0.004, gate, 0.45)(t) * Math.exp(-t * 1.1));
const lead = (gate, freq, rng) => {
  const sec = gate + 0.22;
  const f = (t) => freq * (1 + 0.0055 * Math.min(1, Math.max(0, t - 0.16) / 0.3) * Math.sin(34 * t)) * (1 - 0.025 * Math.exp(-t * 55));
  const raw = mix(...[-0.004, 0.0005, 0.005].map((d) => saw(sec, (t) => f(t) * (1 + d), rng())), scale(sine(sec, (t) => f(t) / 2), 0.5));
  return scale(filter(note(raw, gate, 0.014, 0.2, 0.82), 'lp', (t) => 1500 + freq * 1.6 + 2100 * Math.exp(-t * 6), 0.9), 0.2);
};
const flute = (gate, freq, rng) => {
  const sec = gate + 0.18;
  const f = (t) => freq * (1 + 0.005 * Math.min(1, t / 0.5) * Math.sin(31 * t));
  return note(mix(scale(sine(sec, f), 0.4), scale(sine(sec, (t) => f(t) * 2), 0.09), scale(sine(sec, (t) => f(t) * 3), 0.035), scale(filter(noise(sec, rng), 'bp', freq * 2, 3), 0.05)), gate, 0.055, 0.17);
};

const kick = (rng, sec = 0.34, low = 47) => mix(scale(drive(shape(sine(sec, glide(170, low, 0.07)), hitEnv(0.001, sec)), 1.8), 0.95), scale(shape(filter(noise(0.012, rng), 'hp', 1800), hitEnv(0.0002, 0.01)), 0.35));
const snare = (rng, sec = 0.24) =>
  mix(scale(shape(sine(0.14, glide(260, 178, 0.05)), hitEnv(0.0008, 0.13)), 0.55), scale(shape(filter(filter(noise(sec, rng), 'hp', 900), 'lp', 9000), hitEnv(0.0008, sec)), 0.55));
const clap = (rng) => mix(...[0, 0.011, 0.021].map((d, i) => Float32Array.from([...new Float32Array(samples(d + 0.0001)), ...scale(shape(filter(noise(0.2, rng), 'bp', 1500, 1.1), hitEnv(0.0005, i === 2 ? 0.18 : 0.02)), 0.6)])));
const hat = (rng, sec) => scale(shape(filter(mix(noise(sec, rng), scale(modal(sec, [5130, 6370, 7910, 9340, 10870].map((f) => [f, 0.3, sec]), rng), 1.2)), 'hp', 7200), hitEnv(0.0008, sec)), 0.4);
const rim = (rng) => mix(modal(0.08, [[820, 0.4, 0.05], [1710, 0.45, 0.035], [2630, 0.2, 0.02]], rng), scale(shape(filter(noise(0.1, rng), 'bp', 2400, 0.9), hitEnv(0.0005, 0.08)), 0.3));
const riser = (rng, sec) => shape(filter(noise(sec, rng), 'bp', glide(400, 7500, sec), 1.4), (t) => (t / sec) ** 2.2);

/** A song in the making: beats turn into seconds and each group of instruments gets its own bus. */
class Song {
  constructor(bpm, bars, rng) {
    this.beat = 60 / bpm;
    this.sec = Math.round(bars * 4 * this.beat * SR) / SR;
    this.rng = rng;
    this.keep = once();
    this.kicks = [];
  }
  bus() {
    return new Mix(this.sec, true);
  }
  /** Plays [note, beat, length] lists that start at a bar. A little looseness keeps it human. */
  play(bus, bar, notes, make, { gain = 1, pan = 0, legato = 0.92, loose = 0.004, id = make.name } = {}) {
    for (const [n, start, len, vel = 1] of notes) {
      const gate = len * this.beat * legato;
      const x = this.keep(`${id}-${n}-${len}`, () => make(gate, midi(n), this.rng));
      bus.add(x, (bar * 4 + start) * this.beat + (this.rng() - 0.5) * loose, gain * vel * (0.94 + this.rng() * 0.12), pan);
    }
  }
  /** Drums take turns between three takes of each sound. */
  strike(bus, name, make, beats, gain = 1, pan = 0) {
    for (const b of beats) {
      const [at, vel] = Array.isArray(b) ? b : [b, 1];
      const x = this.keep(`${name}-${Math.floor(this.rng() * 3)}`, () => make(this.rng));
      bus.add(x, at * this.beat, gain * vel * (0.92 + this.rng() * 0.16), pan);
      if (name === 'kick') this.kicks.push(at * this.beat);
    }
  }
  /** Everything else steps back for a moment when the kick lands. */
  duck(bus, depth, back = 0.16) {
    const gain = new Float32Array(bus.n).fill(1);
    for (const k of this.kicks) {
      const from = Math.round(k * SR);
      for (let i = 0; i < back * SR; i++) {
        const j = (from + i) % bus.n;
        gain[j] = Math.min(gain[j], 1 - depth * (1 - i / (back * SR)) ** 1.5 * Math.min(1, i / 60));
      }
    }
    return bus.map((x) => x.map((v, i) => v * gain[i]));
  }
  finish(bus, level, air) {
    bus.shine(1800, air).shine(5500, air * 0.8);
    master(bus.filter('hp', 30), level, 'all');
    const lead = samples(LEAD);
    const out = new Mix(this.sec + LEAD * 2.5);
    for (const side of ['l', 'r']) for (let i = 0; i < out.n; i++) out[side][i] = bus[side][(((i - lead) % bus.n) + bus.n) % bus.n];
    return out;
  }
}
const every = (from, to, step) => Array.from({ length: Math.round((to - from) / step) }, (_, i) => from + i * step);
const barsOf = (from, count, beats) => Array.from({ length: count }, (_, b) => beats.map((x) => (Array.isArray(x) ? [(from + b) * 4 + x[0], x[1]] : (from + b) * 4 + x))).flat();
const up = (notes, by) => notes.map(([n, ...rest]) => [n + by, ...rest]);

/* ---------- battle: neon rooftops, 128 bpm, D minor ---------- */
const D_MINOR = {
  Dm: [50, 53, 57, 62], Bb: [46, 50, 53, 58], C: [48, 52, 55, 60], F: [53, 57, 60, 65], Gm: [43, 46, 50, 55], A: [45, 49, 52, 57], Am: [45, 48, 52, 57],
};
const HERO_THEME = [
  [74, 0, 1.5], [69, 1.5, 0.5], [74, 2, 1], [76, 3, 1], [77, 4, 2], [76, 6, 1], [74, 7, 1],
  [72, 8, 1.5], [69, 9.5, 0.5], [72, 10, 1], [77, 11, 1], [76, 12, 3], [74, 15, 0.5], [72, 15.5, 0.5],
];
const HERO_ANSWER = [
  [74, 16, 1.5], [70, 17.5, 0.5], [74, 18, 1], [79, 19, 1], [77, 20, 2], [76, 22, 1], [74, 23, 1],
  [77, 24, 1.5], [74, 25.5, 0.5], [79, 26, 1], [77, 27, 1], [76, 28, 2], [73, 30, 2],
];
const HERO_CLIMB = [
  [81, 16, 1.5], [79, 17.5, 0.5], [77, 18, 1], [76, 19, 1], [77, 20, 1.5], [76, 21.5, 0.5], [74, 22, 2],
  [82, 24, 1], [81, 25, 1], [79, 26, 1], [77, 27, 1], [76, 28, 1], [77, 29, 0.5], [76, 29.5, 0.5], [73, 30, 1], [69, 31, 1],
];
/** A third or sixth below, inside the key. */
const LOWER = { 69: 65, 70: 67, 72: 69, 73: 69, 74: 70, 76: 72, 77: 74, 79: 76, 81: 77, 82: 79 };

function battle(rng) {
  const s = new Song(128, 32, rng);
  const chords = 'Dm Dm Bb C Dm Dm Bb A Dm Bb F C Gm Dm Bb A Bb C Dm Am Gm Bb C A Dm Bb F C Dm Bb Gm A'.split(' ');
  const [drums, low, strings, air, tune, hits] = Array.from({ length: 6 }, () => s.bus());
  chords.forEach((name, bar) => {
    const [root, third, fifth, octave] = D_MINOR[name];
    const calm = bar >= 16 && bar < 24;
    // Sixteenths that skip around the chord, leaning on a 3-3-3-3-4 pulse
    const steps = [octave, root, fifth, octave, root, fifth, octave, root, fifth, octave, third, fifth, octave, fifth, third, fifth];
    const line = steps.map((n, i) => [n + 12, i / 4, 0.25, [0, 3, 6, 9, 12].includes(i) ? 1 : 0.55]);
    s.play(strings, bar, line, (g, f, r) => spiccato(g, f, calm ? 1500 : 2700, r), { id: `bowA${calm}`, gain: calm ? 0.5 : 0.8, pan: -0.45, legato: 0.6 });
    s.play(strings, bar, calm ? [] : line.filter((_, i) => i % 2 === 0), (g, f, r) => spiccato(g, f / 2, 1700, r), { id: 'bowB', gain: 0.75, pan: 0.45, legato: 0.8 });
    const deep = root > 47 ? root - 24 : root - 12;
    const pulse = calm ? [[deep, 0, 3.6]] : [0, 0.75, 1.5, 2, 2.75, 3.5].map((b, i) => [deep + (i === 5 ? 12 : 0), b, 0.45, i % 3 ? 0.8 : 1]);
    s.play(low, bar, pulse, (g, f) => bass(g, f, calm ? 420 : 950, 2.2), { id: `bass${calm}`, gain: 0.9, loose: 0 });
    for (const [side, id] of [[-0.8, 'L'], [0.8, 'R']]) s.play(air, bar, [third, fifth, octave].map((n) => [n + 12, 0, 4]), (g, f, r) => pad(g, f, calm ? 1900 : 1300, r), { id: `pad${id}${calm}`, gain: calm ? 0.95 : 0.6, pan: side, legato: 1 });
    if (calm) {
      const harp = [root, fifth, octave, third + 12, fifth + 12, third + 12, octave, fifth].map((n, i) => [n + 12, i / 2, 0.5, i % 4 ? 0.7 : 1]);
      s.play(tune, bar, harp, (_, f, r) => pluck(1.6, f, r, { bright: 0.72 }), { id: 'harp', gain: 0.6, pan: 0.25 });
    }
  });
  // Brass calls in the opening, a choir under the quiet middle
  for (const bar of [0, 4]) {
    const call = [[50, 0, 0.4], [57, 0, 0.4], [62, 0, 0.4], [50, 1.5, 0.4], [57, 1.5, 0.4], [62, 1.5, 0.4], [53, 3, 0.8], [57, 3, 0.8], [65, 3, 0.8]];
    s.play(hits, bar, call, (g, f, r) => shape(brass(g + 0.25, f, 1.1, r), gateEnv(0.012, g, 0.2)), { id: 'call', gain: 0.55 });
  }
  s.play(tune, 8, [...HERO_THEME, ...HERO_ANSWER], lead, { gain: 0.95, pan: 0.05 });
  s.play(tune, 24, [...HERO_THEME, ...HERO_CLIMB], lead, { gain: 0.95, pan: 0.05 });
  s.play(hits, 24, up([...HERO_THEME, ...HERO_CLIMB].map(([n, ...r]) => [LOWER[n], ...r]), -12), (g, f, r) => shape(brass(g + 0.2, f, 0.8, r), gateEnv(0.03, g, 0.18)), { id: 'horn', gain: 0.6, pan: -0.3 });
  s.play(air, 16, [[62, 0, 8], [65, 8, 4], [64, 12, 4], [62, 16, 8], [64, 24, 4], [61, 28, 4]].flatMap(([n, b, l]) => [[n, b, l], [n - 5 + (n === 61 ? 1 : 0), b, l, 0.7]]), (g, f, r) => shape(voices(g + 0.8, f, r), gateEnv(0.5, g, 0.8)), { id: 'choir', gain: 0.5 });

  const full = [[0, 8], [8, 8], [24, 8]];
  for (const [from, count] of full) {
    s.strike(drums, 'kick', kick, barsOf(from, count, [0, 1, 2, 3, [2.75, 0.6]]), 0.95);
    s.strike(drums, 'snare', snare, barsOf(from, count, [1, 3]), 0.62, 0.05);
    s.strike(drums, 'clap', clap, barsOf(from, count, [1, 3]), 0.3, -0.15);
    s.strike(drums, 'hat', (r) => hat(r, 0.045), barsOf(from, count, every(0, 4, 0.25).map((b) => [b, b % 1 === 0.5 ? 0.9 : 0.4])), 0.3, 0.3);
    s.strike(drums, 'open', (r) => hat(r, 0.2), barsOf(from, count, [0.5, 1.5, 2.5, 3.5]), 0.26, -0.3);
    s.strike(drums, 'tom', (r) => drum(r, 70, 0.4), barsOf(from, count, [[0, 0.7], [0.75, 0.5], [1.5, 0.7], [2.25, 0.4], [3.5, 0.5]]), 0.32, -0.25);
  }
  s.strike(drums, 'kick', kick, barsOf(16, 6, [0, 2.5]), 0.7);
  s.strike(drums, 'rim', rim, barsOf(16, 8, [2]), 0.6, 0.15);
  s.strike(drums, 'hat', (r) => hat(r, 0.045), barsOf(16, 8, [0.5, 1.5, 2.5, 3.5]), 0.24, 0.3);
  s.strike(drums, 'snare', snare, every(88, 96, 0.5).map((b) => [b, 0.15 + ((b - 88) / 8) * 0.6]), 0.5);
  s.strike(drums, 'snare', snare, every(94, 96, 0.25).map((b) => [b, 0.3 + ((b - 94) / 2) * 0.5]), 0.4);
  drums.add(riser(rng, 8 * s.beat), 88 * s.beat, 0.32);
  s.strike(drums, 'crash', (r) => cymbal(r, 2.4), [0, 32, 96], 0.3, 0.2);
  s.strike(drums, 'crash', (r) => cymbal(r, 2.4), [64], 0.18, -0.2);

  s.duck(low, 0.55);
  s.duck(strings, 0.3);
  s.duck(air, 0.5, 0.24);
  tune.echo(0.75 * s.beat, 0.4, 0.26);
  const out = s.bus().addMix(drums, 0.9).addMix(low, 0.75).addMix(strings, 0.62).addMix(air, 0.75).addMix(tune, 0.85).addMix(hits, 0.7);
  const hall = s.bus().addMix(strings, 0.5).addMix(air, 0.5).addMix(tune, 0.6).addMix(hits, 0.8).addMix(drums, 0.12);
  return s.finish(out.addMix(reverb(hall, { seconds: 1.9, predelay: 0.02, bright: 0.6 }), 0.3), -17, 0.55);
}

/* ---------- town: rain-washed streets in the evening, 84 bpm, F major ---------- */
const TOWN_CHORDS = {
  Bb: [34, 58, 62, 65, 69], C: [36, 58, 62, 64, 67], Am: [33, 57, 60, 64, 67], Dm: [38, 57, 60, 65, 69], Gm: [31, 58, 62, 65, 69], F: [41, 57, 60, 64, 67], F7: [41, 57, 60, 63, 67], Cs: [36, 58, 60, 65, 67],
};
const TOWN_TUNE = [
  [77, 0.5, 0.5], [79, 1, 0.5], [81, 1.5, 1.5], [79, 3, 0.5], [77, 3.5, 0.5], [79, 4, 1.5], [76, 5.5, 0.5], [74, 6, 1], [72, 7, 1],
  [76, 8.5, 0.5], [79, 9, 1], [76, 10, 0.5], [72, 10.5, 1.5], [74, 12, 2.5], [77, 14.5, 0.5], [76, 15, 0.5], [74, 15.5, 0.5],
  [70, 16, 1], [74, 17, 1], [77, 18, 1], [79, 19, 1], [81, 20, 1.5], [79, 21.5, 0.5], [76, 22, 1], [74, 23, 1],
  [72, 24, 1], [69, 25, 0.5], [72, 25.5, 2.5], [72, 30, 0.5], [74, 30.5, 0.5], [75, 31, 1],
];
/** Late second sixteenths give the lazy sway. */
const swing = (b) => (Math.abs((b * 2) % 1 - 0.5) < 0.01 ? b + 0.07 : b);

function town(rng) {
  const s = new Song(84, 24, rng);
  const chords = 'Bb C Am Dm Gm C F F7 Bb Am Gm F Bb Am Gm Cs Bb C Am Dm Gm C F F7'.split(' ');
  const [drums, low, keys, air, tune] = Array.from({ length: 5 }, () => s.bus());
  chords.forEach((name, bar) => {
    const [root, ...chord] = TOWN_CHORDS[name];
    const next = TOWN_CHORDS[chords[(bar + 1) % 24]][0];
    const comp = bar % 2 ? [[0, 1.3, 1], [1.75, 0.5, 0.6], [2.5, 1.4, 0.85]] : [[0, 1.6, 1], [2.5, 0.4, 0.65], [3, 0.9, 0.8]];
    chord.forEach((n, i) => s.play(keys, bar, comp.map(([b, l, v]) => [n, swing(b) + i * 0.012, l, v]), (g, f) => tines(g, f, 1), { id: 'tines', gain: 0.5, pan: (i - 1.5) * 0.28, loose: 0.012 }));
    const walk = next > root ? next - 2 : next + 2;
    s.play(low, bar, [[root, 0, 1.4], [root + 7, 1.75, 0.5, 0.7], [root + 12, 2.5, 0.9, 0.85], [walk, 3.5, 0.45, 0.7]], (g, f) => scale(filter(bass(g, f, 520, 1.2), 'lp', 900), 1.1), { id: 'round', gain: 0.95, loose: 0.008 });
    for (const [side, id] of [[-0.8, 'L'], [0.8, 'R']]) s.play(air, bar, chord.slice(1).map((n) => [n, 0, 4]), (g, f, r) => pad(g, f, 900, r), { id: `mist${id}`, gain: 0.6, pan: side, legato: 1 });
    if (bar >= 8 && bar < 16) {
      const [a, b, c, d] = chord;
      s.play(tune, bar, [[a + 12, 0.5, 0.5], [c + 12, 1, 0.5], [d + 12, 1.5, 1], [b + 24, 2.5, 0.5], [d + 12, 3, 0.5], [c + 12, 3.5, 0.5]].map(([n, t, l], i) => [n, swing(t), l, i % 2 ? 0.7 : 0.9]), (_, f, r) => pluck(2, f, r, { bright: 0.55 }), { id: 'strum', gain: 0.55, pan: 0.3, loose: 0.012 });
    }
  });
  for (const bar of [0, 16]) s.play(tune, bar, TOWN_TUNE.map(([n, b, l]) => [n, swing(b), l]), (_, f, r) => pluck(2.4, f, r, { bright: 0.62, sustain: 0.997 }), { id: 'strum2', gain: 0.8, pan: -0.12, loose: 0.01 });
  s.play(tune, 16, up(TOWN_TUNE, 0), (g, f, r) => flute(g, f, r), { id: 'flute', gain: 0.5, pan: 0.18, loose: 0.02 });

  s.strike(drums, 'kick', (r) => filter(kick(r, 0.26, 52), 'lp', 2600), barsOf(0, 24, [0, [swing(1.75), 0.5], 2.5]), 0.7);
  s.strike(drums, 'rim', rim, barsOf(0, 24, [1, 3]), 0.55, 0.12);
  s.strike(drums, 'brush', (r) => filter(snare(r, 0.16), 'lp', 5200), barsOf(0, 24, [1, 3, [swing(3.75), 0.25]]), 0.26, -0.1);
  s.strike(drums, 'hat', (r) => hat(r, 0.04), barsOf(0, 24, every(0, 4, 0.5).map((b) => [b % 1 ? b + 0.05 : b, b % 1 ? 0.8 : 0.5])), 0.22, 0.32);
  s.strike(drums, 'shaker', (r) => shape(filter(noise(0.08, r), 'bp', 6200, 1.2), curve([[0, 0], [0.03, 1], [0.08, 0]])), barsOf(8, 16, every(0, 4, 0.25).map((b) => [swing(b), b % 0.5 ? 0.35 : 0.8])), 0.14, -0.4);
  s.strike(drums, 'crash', (r) => cymbal(r, 2), [0, 32, 64], 0.1, 0.3);

  s.duck(air, 0.25, 0.3);
  tune.echo(0.75 * s.beat, 0.35, 0.24, 2600);
  const out = s.bus().addMix(drums, 0.85).addMix(low, 0.8).addMix(keys, 0.8).addMix(air, 0.6).addMix(tune, 0.9);
  const hall = s.bus().addMix(keys, 0.6).addMix(air, 0.5).addMix(tune, 0.8).addMix(drums, 0.18);
  return s.finish(out.addMix(reverb(hall, { seconds: 2.2, predelay: 0.025, bright: 0.5, seed: 11 }), 0.32).filter('lp', 14000), -18, 1.1);
}

/* ---------- boss: the rift opens, 150 bpm, C minor ---------- */
const C_MINOR = {
  Cm: [48, 51, 55, 60], Ab: [44, 48, 51, 56], Fm: [41, 44, 48, 53], G: [43, 47, 50, 55], Db: [49, 53, 56, 61], Eb: [51, 55, 58, 63], Bb: [46, 50, 53, 58],
};
const DOOM = [
  [60, 0, 1.5], [63, 1.5, 0.5], [62, 2, 1], [60, 3, 1], [56, 4, 2], [60, 6, 2], [65, 8, 1.5], [63, 9.5, 0.5], [62, 10, 1], [60, 11, 1], [59, 12, 2], [62, 14, 1], [67, 15, 1],
  [68, 16, 1.5], [67, 17.5, 0.5], [63, 18, 1], [60, 19, 1], [63, 20, 2], [60, 22, 2], [65, 24, 1.5], [61, 25.5, 0.5], [65, 26, 1], [68, 27, 1], [67, 28, 3], [62, 31, 1],
];
const DOOM_HIGH = [
  [72, 0, 1.5], [75, 1.5, 0.5], [79, 2, 2], [80, 4, 1.5], [79, 5.5, 0.5], [75, 6, 2], [79, 8, 1], [82, 9, 1], [79, 10, 1], [75, 11, 1], [77, 12, 3], [74, 15, 1],
  [80, 16, 1.5], [79, 17.5, 0.5], [77, 18, 2], [79, 20, 1.5], [75, 21.5, 0.5], [72, 22, 2], [77, 24, 1], [80, 25, 1], [84, 26, 1], [80, 27, 1], [79, 28, 2], [83, 30, 2],
];

function boss(rng) {
  const s = new Song(150, 32, rng);
  const chords = 'Cm Cm Ab Ab Cm Cm Fm G Cm Ab Fm G Ab Cm Db G Fm Fm Cm Cm Db Db G G Cm Ab Eb Bb Fm Cm Db G'.split(' ');
  const [drums, low, strings, choir, horns] = Array.from({ length: 5 }, () => s.bus());
  chords.forEach((name, bar) => {
    const [root, third, fifth, octave] = C_MINOR[name];
    const calm = bar >= 16 && bar < 22;
    const steps = [root, root, octave, root, root, third, root, root, fifth, root, octave, root, third, root, fifth, name === 'Cm' ? root - 1 : third];
    s.play(strings, bar, steps.map((n, i) => [n + 12, i / 4, 0.25, [0, 3, 6, 8, 11, 14].includes(i) ? 1 : 0.55]), (g, f, r) => spiccato(g, f, 2500, r), { id: 'saws', gain: calm ? 0.5 : 0.85, pan: -0.45, legato: 0.62 });
    s.play(strings, bar, steps.filter((_, i) => i % 2 === 0).map((n, i) => [n, i / 2, 0.5, i % 3 ? 0.65 : 1]), (g, f, r) => spiccato(g, f, 1500, r), { id: 'cellos', gain: 0.95, pan: 0.45, legato: 0.62 });
    const deep = root > 47 ? root - 24 : root - 12;
    s.play(low, bar, calm ? [[deep, 0, 1.8], [deep, 2, 1.8]] : every(0, 4, 0.5).map((b, i) => [deep, b, 0.5, i % 3 ? 0.75 : 1]), (g, f) => bass(g, f, 1200, 4.5), { id: `growl${calm}`, gain: 0.85, legato: 0.8, loose: 0 });
    if (bar >= 8) s.play(choir, bar, [root + 12, third + 12, fifth + 12].map((n) => [n, 0, 4]), (g, f, r) => shape(voices(g + 0.5, f, r), gateEnv(0.12, g, 0.45)), { id: 'choir', gain: calm ? 0.75 : 0.55, legato: 1 });
  });
  const horn = (g, f, r) => shape(brass(g + 0.2, f, 1.25, r), gateEnv(0.02, g, 0.18));
  const stab = (bar, notes) => s.play(horns, bar, [0, 1.5, 3].flatMap((b, i) => notes.map((n) => [n, b, i === 2 ? 0.9 : 0.4])), horn, { id: 'horn', gain: 0.55 });
  for (const bar of [0, 4]) stab(bar, [36, 48, 55, 60]);
  stab(2, [44, 51, 56, 60]);
  stab(6, [41, 48, 53, 56]);
  stab(7, [43, 50, 55, 59]);
  s.play(horns, 8, DOOM, horn, { id: 'horn', gain: 0.8, pan: -0.15 });
  s.play(horns, 8, up(DOOM, -12), horn, { id: 'horn', gain: 0.6, pan: 0.25 });
  s.play(horns, 24, DOOM_HIGH, lead, { id: 'cry', gain: 0.9, pan: 0.1 });
  s.play(horns, 24, up(DOOM_HIGH, -12), horn, { id: 'horn', gain: 0.75, pan: -0.2 });

  const taiko = (r) => drum(r, 52, 0.7);
  for (const [from, count] of [[0, 16], [24, 8]]) {
    s.strike(drums, 'kick', kick, barsOf(from, count, [0, 0.75, 2, 2.75]), 0.9);
    s.strike(drums, 'snare', (r) => snare(r, 0.3), barsOf(from, count, [1, 3]), 0.7, 0.05);
    s.strike(drums, 'taiko', taiko, barsOf(from, count, [0, [0.75, 0.7], [1.5, 0.85], 2, [2.75, 0.7], [3.5, 0.85]]), 0.6, -0.2);
    s.strike(drums, 'tom', (r) => drum(r, 84, 0.35), barsOf(from, count, [[0.25, 0.4], [1.25, 0.5], [2.25, 0.4], [3.25, 0.6], [3.75, 0.7]]), 0.4, 0.4);
    s.strike(drums, 'hat', (r) => hat(r, 0.04), barsOf(from, count, every(0, 4, 0.5)), 0.26, 0.3);
  }
  s.strike(drums, 'taiko', taiko, barsOf(16, 6, [0, [1.5, 0.7], [3, 0.85]]), 0.8);
  s.strike(drums, 'taiko', taiko, every(88, 96, 0.5).map((b) => [b, 0.4 + ((b - 88) / 8) * 0.6]), 0.7, -0.2);
  s.strike(drums, 'snare', snare, every(92, 96, 0.25).map((b) => [b, 0.2 + ((b - 92) / 4) * 0.6]), 0.5);
  drums.add(riser(rng, 8 * s.beat), 88 * s.beat, 0.35);
  s.strike(drums, 'crash', (r) => cymbal(r, 2.6), [0, 32, 64, 96, 112], 0.32, 0.2);

  s.duck(low, 0.5, 0.13);
  s.duck(strings, 0.22, 0.13);
  s.duck(choir, 0.35, 0.18);
  const out = s.bus().addMix(drums, 0.9).addMix(low, 0.62).addMix(strings, 0.68).addMix(choir, 0.62).addMix(horns, 0.72);
  const hall = s.bus().addMix(strings, 0.45).addMix(choir, 0.7).addMix(horns, 0.75).addMix(drums, 0.22);
  return s.finish(out.addMix(reverb(hall, { seconds: 2.2, predelay: 0.02, bright: 0.5, seed: 23 }), 0.32), -16.5, 0.75);
}

export const MUSIC = { 'bgm-town': town, 'bgm-battle': battle, 'bgm-boss': boss };
