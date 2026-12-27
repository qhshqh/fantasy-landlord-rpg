// Every sound effect of the game, built from layers: a crack, a body, a ring and the room around it.
import { curve, delayBy, drive, fadeEnds, filter, fm, gateEnv, glide, hitEnv, makeRng, master, midi, Mix, mix, modal, noise, pluck, reverb, saw, scale, shape, sine } from './dsp.mjs';

const spread = (rng, amount) => 1 + (rng() * 2 - 1) * amount;

/* ---------- layers ---------- */
/** The weight of a blow: a low tone that drops in pitch. */
const thump = (from, to, sec, amount = 2) => drive(shape(sine(sec, glide(from, to, sec * 0.45)), hitEnv(0.001, sec)), amount);
/** The first millisecond that makes a blow feel hard. */
const crack = (rng, tone = 2500, sec = 0.02) => shape(filter(noise(sec, rng), 'hp', tone), hitEnv(0.0002, sec));
/** The knock in the middle: what is left of a blow on a phone speaker. */
const knock = (rng, freq, sec = 0.07) => drive(shape(mix(filter(noise(sec, rng), 'bp', glide(freq * 1.5, freq * 0.7, sec), 1.6), scale(sine(sec, glide(freq, freq * 0.45, sec)), 0.6)), hitEnv(0.0008, sec)), 2.2);
/** Torn cloth, flesh and dust. */
const crunch = (rng, from, to, sec) => drive(shape(filter(noise(sec, rng), 'lp', glide(from, to, sec), 1.1), hitEnv(0.001, sec)), 2.5);
/** Air cut by a blade or a big weapon. */
const whoosh = (rng, sec, low, high, peak = 0.55) => {
  const tone = curve([[0, low], [sec * peak, high], [sec, low * 0.8]]);
  const env = curve([[0, 0], [sec * peak * 0.6, 0.35], [sec * peak, 1], [sec, 0]]);
  return shape(mix(filter(noise(sec, rng), 'bp', tone, 1.6), scale(filter(noise(sec, rng), 'bp', (t) => tone(t) * 2.1, 2.2), 0.5)), (t) => env(t) ** 1.6);
};
const BLADE = [[1, 0.5, 0.5], [1.62, 0.7, 0.42], [2.41, 1, 0.34], [3.18, 0.75, 0.27], [4.07, 0.6, 0.2], [5.33, 0.45, 0.14], [6.7, 0.3, 0.1]];
/** Steel on steel. */
const steel = (rng, root, len = 1, sec = 0.7) => modal(sec, BLADE.map(([r, a, d]) => [root * r * spread(rng, 0.02), a * 0.25, d * len]), rng);
const bell = (rng, freq, sec) => modal(sec, [[0.5, 0.25, 1], [1, 1, 0.9], [2.0, 0.6, 0.6], [2.76, 0.35, 0.4], [5.4, 0.22, 0.2], [8.93, 0.1, 0.1]].map(([r, a, d]) => [freq * r, a * 0.4, d * sec]), rng);
const glass = (rng, freq, sec) => modal(sec, [[1, 1, 1], [2.32, 0.5, 0.6], [4.25, 0.3, 0.35], [6.63, 0.14, 0.2]].map(([r, a, d]) => [freq * r * spread(rng, 0.004), a * 0.4, d * sec]), rng);
/** Many tiny bright grains: sparks, coins, broken crystal. */
const sparkle = (rng, sec, count, low, high, decay = 0.25) =>
  mix(...Array.from({ length: count }, (_, i) => delayBy(scale(glass(rng, low * (high / low) ** rng(), decay * spread(rng, 0.5)), 0.5 * (1 - (i / count) * 0.6)), sec * (i / count) * spread(rng, 0.2))));
const debris = (rng, sec, count) =>
  mix(...Array.from({ length: count }, () => delayBy(scale(shape(filter(noise(0.06, rng), 'bp', 300 + rng() * 1800, 3), hitEnv(0.001, 0.05)), rng() * 0.9), sec * rng() ** 1.6)));
const explosion = (rng, sec, size = 1) =>
  mix(scale(thump(130 * size, 28, sec * 0.8, 3), 1), scale(crunch(rng, 6500, 110, sec), 0.85), scale(shape(filter(noise(sec, rng), 'lp', glide(900, 60, sec)), hitEnv(0.02, sec)), 0.9), scale(crack(rng, 1800, 0.03), 0.8), scale(knock(rng, 700, sec * 0.3), 0.7));

/* ---------- instruments ---------- */
export const brass = (sec, freq, bright = 1, rng = makeRng(freq)) => {
  const vib = (t) => freq * (1 + 0.004 * Math.min(1, t / 0.4) * Math.sin(33 * t)) * (1 - 0.012 * Math.exp(-t * 45));
  const raw = mix(...[-0.004, 0, 0.005].map((d) => saw(sec, (t) => vib(t) * (1 + d), rng())));
  const open = (t) => (380 + freq * (1.2 + 3.2 * bright * Math.min(1, t / 0.07))) * (0.75 + 0.25 * Math.exp(-t * 3));
  return scale(filter(filter(raw, 'lp', open, 0.9), 'hp', 90), 0.33);
};
export const voices = (sec, freq, rng = makeRng(freq)) => {
  const raw = mix(...[-0.007, -0.003, 0.002, 0.006].map((d, i) => saw(sec, (t) => freq * (1 + d + 0.004 * Math.sin((4.6 + i * 0.35) * t * 6.28 + i)), rng())));
  // Three resonances of the mouth turn the buzz into an "ah"
  return scale(mix(filter(raw, 'bp', 720, 5), scale(filter(raw, 'bp', 1150, 6), 0.7), scale(filter(raw, 'bp', 2750, 7), 0.32), scale(filter(raw, 'lp', 330), 0.25)), 0.5);
};
export const drum = (rng, freq, sec) => mix(thump(freq * 1.9, freq, sec, 1.8), scale(shape(filter(noise(0.14, rng), 'bp', freq * 9, 0.9), hitEnv(0.001, 0.1)), 0.35));
export const cymbal = (rng, sec) => shape(mix(filter(noise(sec, rng), 'hp', 5200), scale(filter(modal(sec, Array.from({ length: 14 }, () => [2400 + rng() * 7600, 0.1, sec]), rng), 'hp', 3000), 0.8)), hitEnv(0.002, sec));
const note = (x, sec, attack, release) => shape(x, gateEnv(attack, sec, release));

/** One sound: `build` lays dry layers into the mix, then the room and the loudness are added. */
const shot = (sec, build, { level = -18, wet = 0.16, room = 0.7, bright = 0.6 } = {}) => (rng) => {
  const m = new Mix(sec);
  build(m, rng);
  if (wet > 0) m.addMix(reverb(m, { seconds: room, bright, seed: Math.floor(rng() * 1e6) }), wet);
  return fadeEnds(master(m.filter('hp', 28), level), 0.0005, Math.min(0.15, sec * 0.25));
};

/* ---------- blows, one set for each kind of weapon ---------- */
const swordHit = (big) => (m, rng) => {
  const p = spread(rng, 0.1);
  m.add(whoosh(rng, 0.09, 900, 5200 * p, 0.35), 0, 0.5, -0.25);
  m.add(crack(rng, 2600), 0.012, 0.9);
  m.add(thump((big ? 210 : 185) * p, big ? 42 : 58, big ? 0.26 : 0.15, 2.6), 0.012, big ? 1.05 : 0.8);
  m.add(crunch(rng, 4200, 420, big ? 0.16 : 0.09), 0.012, 0.65, 0.1);
  m.add(knock(rng, 980 * p, big ? 0.13 : 0.07), 0.012, big ? 0.85 : 0.6);
  m.add(steel(rng, 1350 * p, big ? 1.7 : 0.8), 0.014, big ? 0.5 : 0.24, 0.2);
  if (big) m.add(shape(filter(noise(0.3, rng), 'bp', glide(7500, 1500, 0.25), 1.2), hitEnv(0.002, 0.28)), 0.02, 0.5, -0.2);
};
const axeHit = (big) => (m, rng) => {
  const p = spread(rng, 0.1);
  m.add(whoosh(rng, 0.11, 300, 1900 * p, 0.3), 0, 0.5, -0.2);
  m.add(crack(rng, 1300, 0.03), 0.018, 0.9);
  m.add(thump(150 * p, big ? 30 : 40, big ? 0.42 : 0.26, 3.2), 0.018, 1.1);
  m.add(crunch(rng, 2600, 190, big ? 0.28 : 0.17), 0.018, 0.95, 0.1);
  m.add(knock(rng, 620 * p, big ? 0.17 : 0.1), 0.018, big ? 1.1 : 0.85);
  m.add(steel(rng, 520 * p, 0.6), 0.02, 0.26, 0.2);
  m.add(debris(rng, big ? 0.4 : 0.2, big ? 16 : 7), 0.03, 0.55, 0.3);
};
const daggerHit = (big) => (m, rng) => {
  const p = spread(rng, 0.1);
  for (const [at, side] of big ? [[0, -0.4], [0.05, 0.4], [0.1, 0]] : [[0, -0.35], [0.055, 0.35]]) {
    m.add(whoosh(rng, 0.06, 2200, 8200 * p, 0.3), at, 0.55, side);
    m.add(crack(rng, 4200, 0.012), at + 0.01, 0.8, side);
    m.add(crunch(rng, 6200, 900, 0.05), at + 0.01, 0.6, side);
    m.add(thump(260 * p, 85, 0.08, 2), at + 0.01, 0.6, side * 0.4);
    m.add(knock(rng, 1350 * p, 0.045), at + 0.01, 0.5, side * 0.6);
  }
  m.add(steel(rng, 2500 * p, big ? 0.9 : 0.45), 0.06, 0.22, 0.2);
  if (big) m.add(thump(180, 45, 0.24, 2.6), 0.1, 0.8);
};
const magicHit = (big) => (m, rng) => {
  const p = spread(rng, 0.08);
  m.add(shape(fm(0.2, glide(1500 * p, 260, 0.13), 1.41, glide(6, 0.6, 0.15)), hitEnv(0.002, 0.19)), 0, 0.5, -0.1);
  m.add(crunch(rng, 5200, 600, 0.12), 0.012, 0.5, 0.15);
  m.add(knock(rng, 1150 * p, big ? 0.12 : 0.07), 0.012, 0.6);
  m.add(thump(190 * p, 52, big ? 0.3 : 0.16, 2.2), 0.012, 0.85);
  m.add(sparkle(rng, big ? 0.3 : 0.13, big ? 10 : 5, 1900 * p, 6200, big ? 0.35 : 0.2), 0.02, 0.42, 0.25);
  if (big) m.add(shape(fm(0.4, glide(320, 90, 0.3), 2.76, 3), hitEnv(0.004, 0.38)), 0.015, 0.4);
};
const HITS = { sword: swordHit, axe: axeHit, dagger: daggerHit, staff: magicHit };

/* ---------- tunes ---------- */
const chord = (m, make, notes, at, sec, gain, release = 0.35, attack = 0.012) =>
  notes.forEach((n, i) => m.add(note(make(sec + release, midi(n)), sec, attack, release), at, gain, (i / Math.max(1, notes.length - 1) - 0.5) * 0.9));
const arpeggio = (m, rng, notes, at, step, sec, gain, make = bell) =>
  notes.forEach((n, i) => m.add(make(rng, midi(n), sec), at + i * step, gain, (i % 2 ? 0.4 : -0.4) * Math.min(1, i)));

const coinTone = (m, rng, at, gain = 1) => {
  const f = 1850 * spread(rng, 0.09);
  m.add(modal(0.3, [[f, 0.5, 0.2], [f * 1.51, 0.6, 0.26], [f * 2.43, 0.4, 0.15], [f * 3.71, 0.25, 0.1], [f * 5.1, 0.12, 0.05]], rng), at, gain, spread(rng, 0.5) - 1);
  m.add(crack(rng, 5200, 0.006), at, 0.3 * gain);
};

export const SFX = {
  ...Object.fromEntries(
    Object.entries(HITS).flatMap(([kind, make]) => [
      ...[1, 2, 3].map((v) => [`hit-${kind}-${v}`, shot(0.42, make(false), { level: -17, wet: 0.13, room: 0.4 })]),
      ...[1, 2].map((v) => [`crit-${kind}-${v}`, shot(0.95, make(true), { level: -12.5, wet: 0.24, room: 0.9 })]),
    ])
  ),
  // The hero is struck
  'hurt-1': shot(0.4, (m, rng) => m.add(thump(140, 55, 0.2, 2.4)).add(crunch(rng, 1500, 180, 0.14), 0, 0.8).add(crack(rng, 900, 0.015), 0, 0.4).add(knock(rng, 640, 0.08), 0, 0.8), { level: -20, wet: 0.12, room: 0.35 }),
  'hurt-2': shot(0.4, (m, rng) => m.add(thump(120, 48, 0.22, 2.4)).add(crunch(rng, 1200, 160, 0.16), 0, 0.85).add(steel(rng, 760, 0.25), 0.004, 0.2).add(knock(rng, 560, 0.08), 0, 0.8), { level: -20, wet: 0.12, room: 0.35 }),
  slam: shot(1.3, (m, rng) => m.add(whoosh(rng, 0.14, 200, 1300, 0.8), 0, 0.6).add(explosion(rng, 0.9, 0.9), 0.06, 1).add(debris(rng, 0.6, 22), 0.1, 0.7, 0.2), { level: -12.5, wet: 0.3, room: 1.1 }),
  kill: shot(0.6, (m, rng) => {
    m.add(thump(120, 40, 0.22, 2), 0, 0.7).add(crunch(rng, 3400, 200, 0.3), 0, 0.55);
    coinTone(m, rng, 0.07, 0.34);
    coinTone(m, rng, 0.13, 0.28);
  }, { level: -20, wet: 0.16, room: 0.5 }),

  /* ---------- skills ---------- */
  'skill-slash': shot(1.25, (m, rng) => {
    m.add(whoosh(rng, 0.3, 380, 6800, 0.42), 0, 1.1, -0.5);
    m.add(whoosh(rng, 0.24, 700, 9000, 0.4), 0.05, 0.7, 0.5);
    swordHit(true)(new Proxy(m, { get: (t, k) => (k === 'add' ? (x, s, g, p) => t.add(x, s + 0.1, g, p) : t[k]) }), rng);
    m.add(steel(rng, 1760, 2.4, 1.1), 0.12, 0.5, 0.1);
    for (let i = 0; i < 7; i++) coinTone(m, rng, 0.2 + i * 0.055 + rng() * 0.03, 0.4 - i * 0.035);
  }, { level: -12, wet: 0.28, room: 1.2 }),
  'skill-meteor': shot(2, (m, rng) => {
    m.add(shape(filter(noise(0.24, rng), 'bp', glide(5200, 700, 0.23), 2.2), curve([[0, 0.1], [0.2, 1], [0.24, 0]])), 0, 1, -0.4);
    m.add(shape(sine(0.23, glide(1500, 210, 0.23)), curve([[0, 0], [0.19, 0.3], [0.23, 0]])), 0, 0.6, -0.3);
    m.add(explosion(rng, 1.5, 1.1), 0.2, 1.25);
    m.add(debris(rng, 1.1, 46), 0.26, 0.8, 0.25);
    m.add(shape(filter(noise(1.4, rng), 'bp', (t) => 700 + 300 * Math.sin(t * 40), 0.8), curve([[0, 0], [0.1, 0.35], [1.4, 0]])), 0.3, 0.5, -0.2);
  }, { level: -10.5, wet: 0.3, room: 1.5, bright: 0.4 }),
  'skill-blessing': shot(2.3, (m, rng) => {
    chord(m, voices, [62, 69, 74, 78], 0, 1.1, 0.5, 0.9, 0.12);
    arpeggio(m, rng, [74, 78, 81, 86, 90, 93], 0.02, 0.075, 1.3, 0.55);
    m.add(sparkle(rng, 1.1, 26, 2600, 8800, 0.4), 0.2, 0.3, 0.2);
    m.add(shape(sine(1.4, midi(50)), gateEnv(0.05, 0.7, 0.7)), 0, 0.35);
  }, { level: -14, wet: 0.5, room: 2.2, bright: 0.9 }),
  'skill-frenzy': shot(1.7, (m, rng) => {
    chord(m, (s, f) => brass(s, f, 1.3), [50, 57, 62], 0, 0.32, 0.8, 0.3);
    [0, 0.13, 0.25, 0.36].forEach((at, i) => {
      m.add(thump(170 - i * 12, 44, 0.2, 2.8), at, 0.8);
      m.add(crunch(rng, 4600, 320, 0.12), at, 0.7, i % 2 ? 0.5 : -0.5);
      m.add(steel(rng, 1000 + rng() * 1300, 0.9), at, 0.32, i % 2 ? -0.5 : 0.5);
      m.add(whoosh(rng, 0.1, 700, 5200, 0.4), Math.max(0, at - 0.03), 0.6, i % 2 ? 0.6 : -0.6);
    });
    m.add(explosion(rng, 0.7, 1), 0.47, 0.8);
  }, { level: -11.5, wet: 0.28, room: 1.2 }),
  thunder: shot(1.4, (m, rng) => {
    const flicker = curve([[0, 1], [0.03, 0.3], [0.045, 1], [0.08, 0.2], [0.1, 0.7], [0.22, 0.05], [0.3, 0]]);
    m.add(shape(filter(noise(0.3, rng), 'hp', 1500), flicker), 0, 1.1, 0.2);
    m.add(shape(drive(saw(0.25, (t) => 90 + 60 * Math.sin(t * 700)), 4), flicker), 0, 0.3, -0.2);
    m.add(explosion(rng, 1, 0.9), 0.015, 0.8);
  }, { level: -13, wet: 0.35, room: 1.6 }),

  /* ---------- one finisher for each class ---------- */
  'ult-knight': shot(2.8, (m, rng) => {
    chord(m, voices, [57, 64, 69, 73, 76], 0, 1.3, 0.55, 1.2, 0.08);
    m.add(whoosh(rng, 0.3, 500, 7800, 0.9), 0, 0.9);
    m.add(explosion(rng, 1.3, 1), 0.29, 1);
    m.add(steel(rng, 880, 4, 2), 0.29, 0.8, 0.1);
    m.add(bell(rng, midi(57), 2.2), 0.29, 0.8);
    arpeggio(m, rng, [81, 85, 88, 93], 0.34, 0.06, 1.2, 0.35);
  }, { level: -10.5, wet: 0.42, room: 2.2, bright: 0.8 }),
  'ult-berserker': shot(2, (m, rng) => {
    // A roar: buzzing throat, rough and falling
    const throat = drive(mix(saw(1.1, (t) => 92 - 30 * t + 9 * Math.sin(t * 190)), saw(1.1, (t) => 139 - 45 * t + 12 * Math.sin(t * 233))), 3);
    m.add(shape(mix(filter(throat, 'bp', glide(620, 380, 1), 3), scale(filter(throat, 'bp', 1500, 4), 0.5)), curve([[0, 0], [0.06, 1], [0.6, 0.8], [1.1, 0]])), 0, 1.1);
    for (let i = 0; i < 6; i++) {
      m.add(whoosh(rng, 0.11, 300, 2600, 0.35), i * 0.13, 0.7, i % 2 ? 0.6 : -0.6);
      m.add(thump(150, 36, 0.24, 3), i * 0.13 + 0.02, 0.75);
      m.add(crunch(rng, 3200, 220, 0.14), i * 0.13 + 0.02, 0.75, i % 2 ? 0.3 : -0.3);
    }
    m.add(explosion(rng, 1, 1), 0.78, 1).add(debris(rng, 0.8, 30), 0.82, 0.7, 0.2);
  }, { level: -10.5, wet: 0.25, room: 1.2 }),
  'ult-mage': shot(2.7, (m, rng) => {
    const rise = curve([[0, 0.05], [0.26, 1], [0.3, 0]]);
    m.add(shape(filter(noise(0.3, rng), 'bp', glide(500, 7500, 0.29), 2), rise), 0, 0.9, -0.3);
    m.add(shape(fm(0.3, glide(180, 1400, 0.3), 1.41, 4), rise), 0, 0.5, 0.3);
    m.add(explosion(rng, 1.5, 1.1), 0.3, 1.1);
    m.add(shape(fm(1.4, glide(420, 60, 0.9), 2.76, glide(8, 0.5, 1)), hitEnv(0.005, 1.3)), 0.3, 0.5);
    m.add(sparkle(rng, 1.3, 40, 1800, 9000, 0.5), 0.34, 0.5, 0.2);
    chord(m, voices, [55, 62, 67, 70], 0.3, 0.7, 0.35, 1, 0.05);
  }, { level: -10.5, wet: 0.4, room: 2.2, bright: 0.8 }),
  'ult-shadow': shot(2, (m, rng) => {
    m.add(shape(filter(noise(0.3, rng), 'bp', glide(300, 4200, 0.3), 1.5), curve([[0, 0], [0.28, 1], [0.3, 0]])), 0, 0.7);
    for (let i = 0; i < 9; i++) {
      const at = 0.06 + i * 0.062;
      const side = i % 2 ? 0.7 : -0.7;
      m.add(whoosh(rng, 0.08, 1700, 8800, 0.35), at, 0.75, side);
      m.add(crack(rng, 4000, 0.012), at + 0.02, 0.6, side);
      m.add(steel(rng, 2100 + rng() * 1400, 0.8), at + 0.02, 0.22, -side);
    }
    m.add(thump(200, 32, 0.6, 3), 0.66, 1.1).add(crunch(rng, 5200, 200, 0.4), 0.66, 0.9);
    m.add(steel(rng, 1500, 3, 1.2), 0.67, 0.5);
    m.add(shape(sine(1, glide(75, 38, 1)), curve([[0, 0], [0.1, 0.8], [1, 0]])), 0.66, 0.7);
  }, { level: -11, wet: 0.32, room: 1.6 }),

  /* ---------- rewards and menus ---------- */
  tap: shot(0.09, (m, rng) => m.add(modal(0.08, [[620, 0.8, 0.035], [1480, 0.5, 0.022], [2950, 0.25, 0.012]], rng)).add(crack(rng, 3800, 0.004), 0, 0.25), { level: -27, wet: 0 }),
  ...Object.fromEntries([1, 2, 3].map((v) => [`coin-${v}`, shot(0.5, (m, rng) => {
    [0, 0.055, 0.12].slice(0, 1 + v % 3 + (v === 3 ? 2 : 0)).forEach((at, i) => coinTone(m, rng, at, 1 - i * 0.2));
  }, { level: -21, wet: 0.12, room: 0.4, bright: 1 })])),
  // The smith's hammer, then the metal shines
  upgrade: shot(1, (m, rng) => {
    m.add(modal(0.8, [[1180, 0.5, 0.6], [2370, 0.6, 0.45], [3560, 0.4, 0.3], [5210, 0.3, 0.2], [7400, 0.15, 0.1]], rng), 0, 0.75);
    m.add(crack(rng, 2200, 0.012), 0, 0.7).add(thump(230, 90, 0.1, 2), 0, 0.6);
    arpeggio(m, rng, [79, 86, 91], 0.09, 0.055, 0.6, 0.4, glass);
  }, { level: -17, wet: 0.22, room: 0.9, bright: 0.9 }),
  levelUp: shot(2.3, (m, rng) => {
    m.add(whoosh(rng, 0.32, 500, 6500, 0.9), 0, 0.5);
    [[62, 66, 69], [64, 69, 73], [66, 69, 74, 78]].forEach((c, i) => chord(m, brass, c, i * 0.13, i === 2 ? 0.75 : 0.1, 0.55, i === 2 ? 0.5 : 0.08));
    m.add(drum(rng, 73, 0.6), 0.26, 0.8).add(cymbal(rng, 1.4), 0.26, 0.22);
    arpeggio(m, rng, [74, 78, 81, 86, 90, 93, 98], 0.26, 0.05, 1.2, 0.33, glass);
  }, { level: -13.5, wet: 0.32, room: 1.6, bright: 0.9 }),
  loot: shot(1.4, (m, rng) => {
    arpeggio(m, rng, [76, 83, 88, 92], 0, 0.065, 1, 0.6);
    m.add(sparkle(rng, 0.6, 16, 3000, 9000, 0.3), 0.15, 0.3, 0.1);
  }, { level: -17, wet: 0.35, room: 1.4, bright: 1 }),
  reward: shot(1.5, (m, rng) => {
    [[67, 71, 74], [72, 76, 79, 84]].forEach((c, i) => c.forEach((n, k) => m.add(pluck(1.1, midi(n), rng, { bright: 0.8, sustain: 0.994 }), i * 0.13 + k * 0.012, 0.5, (k - 1) * 0.4)));
    arpeggio(m, rng, [84, 88, 91, 96], 0.13, 0.05, 0.9, 0.35, glass);
    coinTone(m, rng, 0.2, 0.4);
    coinTone(m, rng, 0.29, 0.35);
    m.add(drum(rng, 98, 0.25), 0.13, 0.4);
  }, { level: -15.5, wet: 0.25, room: 1.2, bright: 0.9 }),
  victory: shot(3.4, (m, rng) => {
    [[0, 0.1, [62, 65, 69]], [0.15, 0.1, [62, 65, 69]], [0.3, 0.1, [62, 65, 69]], [0.45, 0.36, [65, 70, 74]], [0.87, 0.3, [67, 72, 76]], [1.23, 1.1, [66, 69, 74, 78]]].forEach(([at, sec, c]) => {
      chord(m, brass, c, at, sec, 0.55, sec > 1 ? 0.8 : 0.1);
      m.add(note(brass(sec + 0.4, midi(c[0] - 24), 0.8), sec, 0.01, 0.3), at, 0.55);
    });
    [0, 0.45, 0.87, 1.23].forEach((at) => m.add(drum(rng, at > 1 ? 55 : 73, 0.7), at, 0.75));
    m.add(cymbal(rng, 2), 1.23, 0.3).add(cymbal(rng, 0.8), 0.45, 0.14);
    chord(m, voices, [62, 69, 74, 78], 1.23, 1.1, 0.32, 0.9, 0.06);
    arpeggio(m, rng, [86, 90, 93, 98], 1.26, 0.06, 1.4, 0.25, glass);
  }, { level: -12.5, wet: 0.35, room: 2, bright: 0.8 }),
  defeat: shot(1.9, (m, rng) => {
    [[0, 0.24, [57, 62, 65]], [0.3, 0.24, [55, 58, 62]], [0.6, 0.6, [49, 55, 58, 64]]].forEach(([at, sec, c]) => chord(m, (s, f) => brass(s, f, 0.5), c, at, sec, 0.55, 0.5));
    m.add(drum(rng, 49, 0.9), 0.6, 0.9);
  }, { level: -16, wet: 0.35, room: 1.6, bright: 0.3 }),
  // A brass wall from the deep: something big is coming
  warning: shot(2.3, (m, rng) => {
    for (const [at, sec] of [[0, 0.5], [0.72, 0.95]]) {
      for (const [n, g] of [[26, 0.9], [38, 0.9], [45, 0.55], [50, 0.5], [51, 0.28]]) m.add(note(drive(brass(sec + 0.5, midi(n), 1.7), 2.2), sec, 0.025, 0.45), at, g * 0.6, (n - 40) / 30);
      m.add(drum(rng, 44, 0.9), at, 1.1);
      m.add(cymbal(rng, 1), at, 0.1);
    }
  }, { level: -12, wet: 0.35, room: 2, bright: 0.5 }),

  /* ---------- artifact summoning ---------- */
  'summon-charge': shot(1.55, (m, rng) => {
    const rise = (t) => (t / 1.5) ** 2 * (t < 1.5 ? 1 : 0);
    m.add(shape(filter(noise(1.55, rng), 'bp', glide(260, 7000, 1.5), 1.6), rise), 0, 0.8, -0.2);
    [50, 57, 62, 69].forEach((n, i) => m.add(shape(filter(saw(1.55, glide(midi(n), midi(n + 19), 1.5), rng()), 'lp', glide(400, 6500, 1.5)), rise), 0, 0.22, i * 0.4 - 0.6));
    for (let t = 0, step = 0.2; t < 1.45; t += step, step = Math.max(0.035, step * 0.85)) m.add(glass(rng, midi(74 + Math.floor((t / 1.5) * 8) * 3), 0.3), t, 0.12 + t * 0.2, rng() - 0.5);
    m.add(shape(sine(1.55, glide(50, 110, 1.5)), rise), 0, 0.28);
  }, { level: -14, wet: 0.25, room: 1.4, bright: 0.9 }),
  'summon-burst': shot(2, (m, rng) => {
    m.add(explosion(rng, 1.1, 1), 0, 0.9);
    arpeggio(m, rng, [74, 81, 86, 90, 93], 0.02, 0.035, 1.5, 0.5);
    m.add(sparkle(rng, 1, 30, 2500, 9000, 0.4), 0.05, 0.4, 0.1).add(cymbal(rng, 1.5), 0, 0.25);
  }, { level: -12, wet: 0.4, room: 2, bright: 0.9 }),
  'reveal-common': shot(0.4, (m, rng) => m.add(whoosh(rng, 0.09, 900, 3600, 0.4), 0, 0.5).add(modal(0.3, [[740, 0.5, 0.12], [1490, 0.3, 0.08], [2960, 0.15, 0.04]], rng), 0.05, 0.8), { level: -21, wet: 0.15, room: 0.5 }),
  'reveal-rare': shot(0.9, (m, rng) => {
    m.add(whoosh(rng, 0.1, 900, 5200, 0.4), 0, 0.5);
    arpeggio(m, rng, [79, 86], 0.05, 0.07, 0.8, 0.6);
  }, { level: -18, wet: 0.28, room: 1.1, bright: 0.9 }),
  'reveal-epic': shot(1.8, (m, rng) => {
    m.add(whoosh(rng, 0.14, 500, 6500, 0.6), 0, 0.7).add(thump(150, 45, 0.4, 2), 0.08, 0.8);
    chord(m, voices, [62, 66, 69, 74], 0.08, 0.55, 0.3, 0.8, 0.03);
    arpeggio(m, rng, [74, 78, 81, 86, 90], 0.08, 0.06, 1.2, 0.5);
    m.add(sparkle(rng, 0.7, 14, 3000, 9000, 0.3), 0.2, 0.3);
  }, { level: -14.5, wet: 0.38, room: 1.7, bright: 0.9 }),
  'reveal-legendary': shot(3.3, (m, rng) => {
    m.add(whoosh(rng, 0.2, 400, 8000, 0.8), 0, 0.8).add(explosion(rng, 1.1, 1), 0.15, 0.8);
    [[0.15, 0.16, [62, 66, 69]], [0.36, 0.16, [64, 69, 73]], [0.57, 1.3, [66, 69, 74, 78, 81]]].forEach(([at, sec, c]) => chord(m, brass, c, at, sec, 0.5, sec > 1 ? 0.9 : 0.1));
    chord(m, voices, [50, 62, 69, 74, 78], 0.57, 1.3, 0.4, 1, 0.05);
    m.add(drum(rng, 49, 0.9), 0.57, 1).add(cymbal(rng, 2.2), 0.57, 0.32).add(bell(rng, midi(62), 2.4), 0.57, 0.6);
    arpeggio(m, rng, [74, 78, 81, 86, 90, 93, 98, 102], 0.6, 0.055, 1.5, 0.35, glass);
    m.add(sparkle(rng, 1.6, 36, 3000, 9500, 0.4), 0.7, 0.35);
  }, { level: -11.5, wet: 0.4, room: 2.3, bright: 0.9 }),
};
