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

  guard() {
    this.playTone(1400, 500, 0.12, 'square', 0.05);
    this.playTone(300, 180, 0.12, 'triangle', 0.08);
  }

  bossVictory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.22, 'triangle', 0.09, i * 0.11);
    });
  }
}

export const sfx = new SoundManager();
