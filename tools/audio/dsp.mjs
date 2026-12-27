// Small synthesizer toolbox: everything returns or mixes plain Float32Arrays at 44.1 kHz.
export const SR = 44100;
const TAU = Math.PI * 2;

export const makeRng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const at = (v, t) => (typeof v === 'function' ? v(t) : v);
export const midi = (n) => 440 * 2 ** ((n - 69) / 12);
export const samples = (sec) => Math.max(1, Math.round(sec * SR));

/** Exponential glide from a to b over `sec`, then it holds. */
export const glide = (a, b, sec) => (t) => a * (b / a) ** Math.min(1, t / sec);
/** Breakpoint curve: [[time, value], ...], straight lines between. */
export const curve = (points) => (t) => {
  let i = 1;
  while (i < points.length && points[i][0] < t) i++;
  if (i >= points.length) return points[points.length - 1][1];
  const [t0, v0] = points[i - 1];
  const [t1, v1] = points[i];
  return t <= t0 ? v0 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
};
/** Quick attack, then a drop of 60 dB over `decay` seconds. */
export const hitEnv = (attack, decay) => (t) => (t < attack ? t / attack : Math.exp((-6.9 * (t - attack)) / decay));
/** Attack, hold until `gate`, release. */
export const gateEnv = (attack, gate, release, sustain = 1) => (t) => {
  const on = t < attack ? t / attack : sustain + (1 - sustain) * Math.exp(-(t - attack) * 5);
  return t < gate ? on : on * Math.max(0, 1 - (t - gate) / release) ** 2;
};

export const gen = (sec, fn) => Float32Array.from({ length: samples(sec) }, (_, i) => fn(i / SR, i));
export const shape = (x, env) => x.map((v, i) => v * at(env, i / SR));
export const drive = (x, amount) => x.map((v) => Math.tanh(v * amount) / Math.tanh(amount));
export const scale = (x, g) => x.map((v) => v * g);
export const mix = (...parts) => {
  const out = new Float32Array(Math.max(...parts.map((p) => p.length)));
  for (const p of parts) for (let i = 0; i < p.length; i++) out[i] += p[i];
  return out;
};
export const delayBy = (x, sec) => {
  const n = Math.round(sec * SR);
  const out = new Float32Array(x.length + n);
  out.set(x, n);
  return out;
};

export const noise = (sec, rng) => gen(sec, () => rng() * 2 - 1);
export const sine = (sec, freq, phase = 0) => {
  let p = phase;
  return gen(sec, (t) => {
    p += (TAU * at(freq, t)) / SR;
    return Math.sin(p);
  });
};
/** Band-limited saw (polyBLEP), so high notes stay clean. */
export const saw = (sec, freq, phase = 0) => {
  let p = phase;
  return gen(sec, (t) => {
    const dt = at(freq, t) / SR;
    p += dt;
    if (p >= 1) p -= 1;
    let v = 2 * p - 1;
    if (p < dt) {
      const x = p / dt;
      v -= x + x - x * x - 1;
    } else if (p > 1 - dt) {
      const x = (p - 1) / dt;
      v -= x * x + x + x + 1;
    }
    return v;
  });
};
export const fm = (sec, freq, ratio, index, phase = 0) => {
  let c = phase;
  let m = 0;
  return gen(sec, (t) => {
    const f = at(freq, t);
    m += (TAU * f * ratio) / SR;
    c += (TAU * f) / SR;
    return Math.sin(c + at(index, t) * Math.sin(m));
  });
};

/** State variable filter; the cutoff may move. type: lp, hp, bp */
export function filter(x, type, cutoff, q = 0.7) {
  const out = new Float32Array(x.length);
  let ic1 = 0;
  let ic2 = 0;
  let a1 = 0;
  let a2 = 0;
  let a3 = 0;
  const k = 1 / q;
  for (let i = 0; i < x.length; i++) {
    if (i % 16 === 0) {
      const g = Math.tan((Math.PI * Math.min(SR * 0.45, Math.max(15, at(cutoff, i / SR)))) / SR);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    }
    const v3 = x[i] - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    out[i] = type === 'lp' ? v2 : type === 'bp' ? v1 * k : x[i] - k * v1 - v2;
  }
  return out;
}

/** Struck metal, glass or wood: a set of [frequency, loudness, seconds until silent] partials. */
export const modal = (sec, partials, rng) =>
  mix(...partials.map(([f, a, d]) => shape(sine(Math.min(sec, d * 1.1), f, rng() * TAU), (t) => a * Math.exp((-6.9 * t) / d) * Math.min(1, t / 0.0006))));

/** Plucked string (Karplus-Strong) with a tuned fractional delay. */
export function pluck(sec, freq, rng, { bright = 0.5, sustain = 0.996 } = {}) {
  const damp = 0.5 + bright * 0.45;
  const period = SR / freq - (1 - damp) / damp; // the softening below delays a little too
  const n = Math.floor(period);
  const frac = period - n;
  const line = filter(Float32Array.from({ length: n + 2 }, () => rng() * 2 - 1), 'lp', 1500 + bright * 9000);
  let at0 = 0;
  let last = 0;
  return gen(sec, () => {
    const i1 = (at0 + 1) % line.length;
    const read = line[i1] * frac + line[(at0 + 2) % line.length] * (1 - frac);
    last = read * damp + last * (1 - damp);
    line[at0] = last * sustain;
    at0 = (at0 + 1) % line.length;
    return read;
  });
}

/** A stereo mix. A loop wraps everything that runs past its end back to the start, so it repeats without a seam. */
export class Mix {
  constructor(sec, loop = false) {
    this.n = samples(sec);
    this.loop = loop;
    this.l = new Float32Array(this.n);
    this.r = new Float32Array(this.n);
  }
  add(x, sec = 0, gain = 1, pan = 0) {
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const from = Math.round(sec * SR);
    for (let i = 0; i < x.length; i++) {
      let j = from + i;
      if (this.loop) j = ((j % this.n) + this.n) % this.n;
      else if (j < 0 || j >= this.n) continue;
      this.l[j] += x[i] * gl;
      this.r[j] += x[i] * gr;
    }
    return this;
  }
  addMix(other, gain = 1) {
    for (let i = 0; i < this.n && i < other.n; i++) {
      this.l[i] += other.l[i] * gain;
      this.r[i] += other.r[i] * gain;
    }
    return this;
  }
  map(fn) {
    this.l = fn(this.l, 0);
    this.r = fn(this.r, 1);
    return this;
  }
  /** Filters remember the past, so a loop runs through them twice and keeps the second round. */
  filter(type, cutoff, q) {
    return this.map((x) => {
      if (!this.loop) return filter(x, type, cutoff, q);
      const twice = new Float32Array(this.n * 2);
      twice.set(x);
      twice.set(x, this.n);
      return filter(twice, type, cutoff, q).slice(this.n);
    });
  }
  /** Adds air: lifts everything above a pitch. */
  shine(freq, amount) {
    const high = new Mix(1, this.loop);
    high.n = this.n;
    high.l = this.l.slice();
    high.r = this.r.slice();
    return this.addMix(high.filter('hp', freq, 0.6), amount);
  }
  /** Ping-pong echo. */
  echo(sec, feedback, wet, tone = 3500) {
    const dry = [this.l.slice(), this.r.slice()];
    const tap = new Mix(1, this.loop);
    tap.n = this.n;
    tap.l = this.l.slice();
    tap.r = this.r.slice();
    tap.filter('lp', tone);
    const d = Math.round(sec * SR);
    for (let k = 1, g = wet; g > 0.01 && k < 12; k++, g *= feedback) {
      for (let i = 0; i < this.n; i++) {
        let j = i + d * k;
        if (j >= this.n) {
          if (!this.loop) break;
          j %= this.n;
        }
        const [a, b] = k % 2 ? [tap.r[i], tap.l[i]] : [tap.l[i], tap.r[i]];
        dry[0][j] += a * g;
        dry[1][j] += b * g;
      }
    }
    [this.l, this.r] = dry;
    return this;
  }
}

function fft(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const cos = new Float64Array(half);
    const sin = new Float64Array(half);
    for (let k = 0; k < half; k++) {
      cos[k] = Math.cos((TAU * k) / len);
      sin[k] = (inverse ? 1 : -1) * Math.sin((TAU * k) / len);
    }
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cos[k] - im[b] * sin[k];
        const xi = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}
function convolve(x, ir) {
  let size = 1;
  while (size < x.length + ir.length) size <<= 1;
  // Two real signals share one complex transform
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  re.set(x);
  im.set(ir);
  fft(re, im, false);
  const pr = new Float64Array(size);
  const pi = new Float64Array(size);
  for (let k = 0; k < size; k++) {
    const m = (size - k) % size;
    const ar = (re[k] + re[m]) / 2;
    const ai = (im[k] - im[m]) / 2;
    const br = (im[k] + im[m]) / 2;
    const bi = (re[m] - re[k]) / 2;
    pr[k] = ar * br - ai * bi;
    pi[k] = ar * bi + ai * br;
  }
  fft(pr, pi, true);
  return Float32Array.from({ length: x.length + ir.length }, (_, i) => pr[i] / size);
}

/** The sound of a room: scattered echoes, then a dense tail whose highs die first. */
function roomTail(seconds, predelay, bright, rng) {
  const n = samples(seconds + predelay);
  const raw = Float32Array.from({ length: n }, () => rng() * 2 - 1);
  const start = samples(predelay);
  const low = filter(raw, 'lp', 500);
  const high = filter(raw, 'hp', 2500);
  const ir = new Float32Array(n);
  for (let i = start; i < n; i++) {
    const t = (i - start) / SR;
    const mid = raw[i] - low[i] - high[i];
    ir[i] = (low[i] * 1.6 * Math.exp((-6.9 * t) / (seconds * 1.1)) + mid * Math.exp((-6.9 * t) / (seconds * 0.8)) + high[i] * bright * Math.exp((-6.9 * t) / (seconds * 0.4))) * Math.min(1, t / 0.012);
  }
  for (let k = 0; k < 9; k++) ir[Math.min(n - 1, Math.round((predelay * 0.4 + rng() * 0.05) * SR))] += (rng() * 2 - 1) * 2.4;
  const energy = Math.sqrt(ir.reduce((s, v) => s + v * v, 0));
  return ir.map((v) => v / energy);
}
/** Only the wet part; mix it in with addMix. */
export function reverb(source, { seconds = 1.2, predelay = 0.012, bright = 0.6, seed = 5, from = 260 } = {}) {
  const rng = makeRng(seed);
  const wet = new Mix(1, source.loop);
  wet.n = source.n;
  for (const side of ['l', 'r']) {
    const full = convolve(source[side], roomTail(seconds, predelay, bright, rng));
    const out = full.slice(0, source.n);
    if (source.loop) for (let i = source.n; i < full.length; i++) out[i % source.n] += full[i];
    wet[side] = out;
  }
  return wet.filter('hp', from); // a room full of bass only booms
}

/** Loudness as the ear weighs it (close to LUFS), over the loudest 400 ms and over everything. */
export function loudness(m) {
  const weigh = (x) => filter(filter(x, 'hp', 60, 0.6), 'hp', 38, 0.5);
  const shelf = (x) => {
    const hi = filter(x, 'hp', 1700, 0.7);
    return x.map((v, i) => v + hi[i] * 0.58);
  };
  const [l, r] = [m.l, m.r].map((x) => shelf(weigh(x)));
  const win = Math.min(m.n, samples(0.4));
  let sum = 0;
  let total = 0;
  let best = 0;
  for (let i = 0; i < m.n; i++) {
    const e = l[i] ** 2 + r[i] ** 2;
    sum += e;
    total += e;
    if (i >= win) sum -= l[i - win] ** 2 + r[i - win] ** 2;
    best = Math.max(best, sum);
  }
  const db = (e) => -0.691 + 10 * Math.log10(e + 1e-12);
  return { max: db(best / win), all: db(total / m.n), peak: Math.max(...[m.l, m.r].map((x) => x.reduce((p, v) => Math.max(p, Math.abs(v)), 0))) };
}

/** Brings a mix to a loudness and rounds off the peaks that stick out. */
export function master(m, target, measure = 'max') {
  for (let pass = 0; pass < 3; pass++) {
    const gain = 10 ** ((target - loudness(m)[measure]) / 20);
    const knee = 0.7;
    m.map((x) =>
      x.map((v) => {
        const a = Math.abs(v * gain);
        return Math.sign(v) * (a < knee ? a : knee + (0.93 - knee) * Math.tanh((a - knee) / (0.93 - knee)));
      })
    );
  }
  return m;
}
export function fadeEnds(m, inSec = 0.001, outSec = 0.02) {
  return m.map((x) => x.map((v, i) => v * Math.min(1, i / (inSec * SR), (m.n - 1 - i) / (outSec * SR))));
}

export function toWav(m) {
  const b = Buffer.alloc(44 + m.n * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + m.n * 4, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(m.n * 4, 40);
  for (let i = 0; i < m.n; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, m.l[i])) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, m.r[i])) * 32767), 46 + i * 4);
  }
  return b;
}
