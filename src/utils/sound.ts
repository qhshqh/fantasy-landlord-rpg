import type { Rarity } from '../types/game';

class SoundManager {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.08,
    delay = 0
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  /** Filtered noise sweeping from one pitch to another: wind while it rises, an explosion while it falls. */
  private playNoise(from: number, to: number, duration: number, gainVal: number, rising = false): AudioNode | null {
    const ctx = this.ensureCtx();
    if (!ctx) return null;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + duration);
    gain.gain.setValueAtTime(rising ? 0.001 : gainVal, now);
    gain.gain.exponentialRampToValueAtTime(rising ? gainVal : 0.001, now + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(now);
    return gain;
  }

  private charge: AudioNode[] = [];

  /** Light gathering: wind and a chord that climb together until the burst. */
  summonCharge(seconds: number) {
    this.stopSummon();
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const swell = ctx.createGain();
    swell.gain.setValueAtTime(0.001, now);
    swell.gain.exponentialRampToValueAtTime(0.07, now + seconds);
    swell.connect(ctx.destination);
    for (const freq of [110, 164.8, 220, 329.6]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 3, now + seconds);
      osc.connect(swell);
      osc.start(now);
      osc.stop(now + seconds);
    }
    const wind = this.playNoise(300, 5000, seconds, 0.12, true);
    this.charge = wind ? [swell, wind] : [swell];
  }

  stopSummon() {
    this.charge.forEach((node) => node.disconnect());
    this.charge = [];
  }

  summonBurst() {
    this.stopSummon();
    this.playTone(150, 32, 0.7, 'sine', 0.24);
    this.playNoise(4000, 160, 0.6, 0.2);
    [1046, 1568, 2093].forEach((n, i) => this.playTone(n, n, 0.6, 'sine', 0.035, 0.04 + i * 0.05));
  }

  /** The better the relic, the longer and fuller its fanfare. */
  reveal(rarity: Rarity) {
    if (rarity === 'common') {
      this.playTone(700, 900, 0.09, 'triangle', 0.06);
      return;
    }
    if (rarity === 'rare') {
      [784, 1175].forEach((n, i) => this.playTone(n, n * 1.01, 0.22, 'triangle', 0.07, i * 0.07));
      return;
    }
    const grand = rarity === 'legendary';
    const notes = grand ? [523, 659, 784, 1046, 1318, 1568, 2093] : [587, 740, 880, 1175];
    this.playTone(grand ? 110 : 160, 40, grand ? 0.9 : 0.4, 'sine', 0.2);
    this.playNoise(grand ? 6000 : 3000, 300, grand ? 0.9 : 0.4, 0.1);
    notes.forEach((n, i) => this.playTone(n, n * 1.005, grand ? 0.75 : 0.4, 'triangle', 0.07, i * 0.075));
    if (grand) [523, 659, 784].forEach((n) => this.playTone(n, n, 1.3, 'sine', 0.06, 0.55));
  }

  coin() {
    this.playTone(980, 1480, 0.09, 'sine', 0.06);
    this.playTone(1320, 1760, 0.11, 'sine', 0.05, 0.05);
  }

  hit(crit = false) {
    if (crit) {
      this.playTone(320, 90, 0.14, 'sawtooth', 0.09);
      this.playTone(760, 1200, 0.1, 'triangle', 0.06, 0.03);
    } else {
      this.playTone(210, 80, 0.08, 'triangle', 0.05);
    }
  }

  skill(kind: 'slash' | 'meteor' | 'blessing' | 'frenzy') {
    if (kind === 'slash') {
      this.playTone(620, 190, 0.18, 'sawtooth', 0.09);
      this.playTone(1100, 1600, 0.14, 'sine', 0.06, 0.05);
    } else if (kind === 'meteor') {
      this.playTone(240, 48, 0.35, 'sawtooth', 0.11);
      this.playTone(160, 40, 0.4, 'square', 0.06, 0.08);
    } else if (kind === 'blessing') {
      this.playTone(523, 659, 0.16, 'sine', 0.07, 0);
      this.playTone(659, 784, 0.18, 'sine', 0.07, 0.09);
      this.playTone(784, 1046, 0.25, 'sine', 0.08, 0.18);
    } else {
      this.playTone(440, 880, 0.15, 'triangle', 0.08, 0);
      this.playTone(554, 1108, 0.15, 'triangle', 0.08, 0.08);
      this.playTone(659, 1318, 0.22, 'sawtooth', 0.07, 0.16);
    }
  }

  upgrade() {
    this.playTone(523, 659, 0.1, 'triangle', 0.07, 0);
    this.playTone(659, 1046, 0.16, 'triangle', 0.08, 0.08);
  }

  levelUp() {
    [523, 784, 1046, 1568].forEach((n, i) => this.playTone(n, n * 1.03, 0.2, 'sine', 0.08, i * 0.07));
  }

  loot() {
    [880, 1175, 1760].forEach((n, i) => this.playTone(n, n * 1.05, 0.16, 'triangle', 0.07, i * 0.06));
  }

  /** Two falling horn notes: raiders or a special boss are here. */
  bossWarning() {
    [392, 294, 392, 294].forEach((n, i) => this.playTone(n, n * 0.94, 0.24, 'sawtooth', 0.06, i * 0.17));
  }
  bossVictory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.22, 'triangle', 0.09, i * 0.11);
    });
  }
}

export const sfx = new SoundManager();
