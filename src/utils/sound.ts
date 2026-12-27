import type { WeaponKind } from '../data/heroRig';
import type { ClassId, Rarity } from '../types/game';

export type Track = 'town' | 'battle' | 'boss';
export type SkillSound = 'slash' | 'meteor' | 'blessing' | 'frenzy';

/** Where a track repeats: tools/audio leaves LEAD seconds of the loop before and after it. */
const LEAD = 0.1;
const LOOP_SEC: Record<Track, number> = { town: (24 * 4 * 60) / 84, battle: 60, boss: 51.2 };
const FADE_SEC = 1.2;
/** Blows closer together than this would only blur. */
const HIT_GAP_SEC = 0.06;
/** A button stays quiet when what it did already made a sound. */
const TAP_QUIET_SEC = 0.08;
const SILENCE = 0.002;

const numbered = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name}-${i + 1}`);
/** Takes of one sound; a random one is played each time. */
const TAKES = {
  'hit-sword': 3, 'hit-axe': 3, 'hit-dagger': 3, 'hit-staff': 3,
  'crit-sword': 2, 'crit-axe': 2, 'crit-dagger': 2, 'crit-staff': 2,
  hurt: 2, coin: 3,
} as const;
const SINGLES = [
  'slam', 'kill', 'thunder', 'defeat', 'warning', 'victory', 'reward', 'upgrade', 'levelUp', 'loot', 'tap',
  'skill-slash', 'skill-meteor', 'skill-blessing', 'skill-frenzy',
  'ult-knight', 'ult-berserker', 'ult-mage', 'ult-shadow',
  'summon-charge', 'summon-burst', 'reveal-common', 'reveal-rare', 'reveal-epic', 'reveal-legendary',
] as const;
type SoundName = keyof typeof TAKES | (typeof SINGLES)[number];

export const SOUND_FILES: string[] = [...Object.entries(TAKES).flatMap(([name, count]) => numbered(name, count)), ...SINGLES];
export const TRACK_FILES = (Object.keys(LOOP_SEC) as Track[]).map((t) => `bgm-${t}`);

interface Clip {
  buffer: AudioBuffer;
  start: number; // seconds of silence the mp3 format adds in front
}
interface Playing {
  track: Track;
  source: AudioBufferSourceNode;
  gain: GainNode;
  from: number; // context time at which the loop would have begun
}

const lead = (buffer: AudioBuffer): number => {
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(buffer.numberOfChannels - 1)];
  const first = l.findIndex((v, i) => Math.abs(v) > SILENCE || Math.abs(r[i]) > SILENCE);
  return Math.max(0, first) / buffer.sampleRate;
};

/** Plays the recorded effects and music. Silent until the first touch, as browsers demand. */
class SoundManager {
  private ctx: AudioContext | null = null;
  private effects: GainNode | null = null;
  private music: GainNode | null = null;
  private clips = new Map<string, Clip>();
  private tracks = new Map<Track, Promise<AudioBuffer>>();
  private positions: Partial<Record<Track, number>> = {};
  private playing: Playing | null = null;
  private wanted: Track | null = null;
  private charge: AudioBufferSourceNode | null = null;
  private lastHit = 0;
  private lastSound = 0;
  private effectLevel = 1;
  private musicLevel = 0;

  setLevels(effects: number, music: number) {
    this.effectLevel = effects;
    this.musicLevel = music;
    if (!this.ctx) return;
    this.effects!.gain.setTargetAtTime(effects, this.ctx.currentTime, 0.02);
    this.music!.gain.setTargetAtTime(music, this.ctx.currentTime, 0.05);
    this.followScene();
  }

  /** Call from a touch, click or key press. */
  unlock() {
    if (!this.ctx) this.open();
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch((err) => console.error(err));
  }

  sleep(hidden: boolean) {
    if (!this.ctx) return;
    (hidden ? this.ctx.suspend() : this.ctx.resume()).catch((err) => console.error(err));
  }

  private open() {
    const ctx = new AudioContext();
    this.ctx = ctx;
    // Many blows at once are held down instead of crackling
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -8, knee: 6, ratio: 12, attack: 0.002, release: 0.12 });
    limiter.connect(ctx.destination);
    this.effects = new GainNode(ctx, { gain: this.effectLevel });
    this.music = new GainNode(ctx, { gain: this.musicLevel });
    this.effects.connect(limiter);
    this.music.connect(limiter);
    void Promise.all(
      SOUND_FILES.map(async (name) => {
        const buffer = await this.fetch(name);
        this.clips.set(name, { buffer, start: lead(buffer) });
      })
    ).catch((err) => console.error(err));
    this.followScene();
  }

  private async fetch(name: string): Promise<AudioBuffer> {
    const res = await fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3`);
    if (!res.ok) throw new Error(`${name}.mp3: ${res.status}`);
    return this.ctx!.decodeAudioData(await res.arrayBuffer());
  }

  private play(name: SoundName, gain = 1, vary = 0): AudioBufferSourceNode | null {
    const takes = TAKES[name as keyof typeof TAKES];
    const clip = this.clips.get(takes ? `${name}-${1 + Math.floor(Math.random() * takes)}` : name);
    const ctx = this.ctx;
    if (!clip || !ctx || ctx.state !== 'running' || this.effectLevel === 0) return null;
    const source = new AudioBufferSourceNode(ctx, { buffer: clip.buffer, playbackRate: 1 + (Math.random() * 2 - 1) * vary });
    source.connect(new GainNode(ctx, { gain })).connect(this.effects!);
    source.start(0, clip.start);
    return source;
  }
  /** Sounds that answer something the player did or won. */
  private announce(name: SoundName, gain = 1, vary = 0) {
    this.lastSound = this.ctx?.currentTime ?? 0;
    return this.play(name, gain, vary);
  }

  /* ---------- music ---------- */
  scene(track: Track) {
    this.wanted = track;
    this.followScene();
  }

  private followScene() {
    const ctx = this.ctx;
    const next = this.musicLevel > 0 ? this.wanted : null;
    if (!ctx || (this.playing?.track ?? null) === next) return;
    if (this.playing) this.fadeOut(this.playing);
    this.playing = null;
    if (!next) return;
    if (!this.tracks.has(next)) this.tracks.set(next, this.fetch(`bgm-${next}`));
    this.tracks.get(next)!.then(
      (buffer) => {
        // The scene may have changed while the track was loading
        if (this.wanted === next && this.musicLevel > 0 && !this.playing) this.startTrack(next, buffer);
      },
      (err) => {
        this.tracks.delete(next);
        console.error(err);
      }
    );
  }

  private startTrack(track: Track, buffer: AudioBuffer) {
    const ctx = this.ctx!;
    const length = LOOP_SEC[track];
    // A boss always enters with the opening; the others go on where they were
    const position = track === 'boss' ? 0 : (this.positions[track] ?? 0);
    const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: LEAD, loopEnd: LEAD + length });
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + (track === 'boss' ? 0.15 : FADE_SEC));
    source.connect(gain).connect(this.music!);
    source.start(0, LEAD + position);
    this.playing = { track, source, gain, from: ctx.currentTime - position };
  }

  private fadeOut({ track, source, gain, from }: Playing) {
    const now = this.ctx!.currentTime;
    this.positions[track] = (now - from) % LOOP_SEC[track];
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, FADE_SEC / 4);
    source.stop(now + FADE_SEC * 1.5);
  }

  /* ---------- battle ---------- */
  hit(weapon: WeaponKind, crit = false, gain = 1) {
    const now = this.ctx?.currentTime ?? 0;
    if (!crit && now - this.lastHit < HIT_GAP_SEC) return;
    this.lastHit = now;
    this.play(crit ? `crit-${weapon}` : `hit-${weapon}`, gain, 0.05);
  }
  hurt(heavy: boolean) {
    this.play(heavy ? 'slam' : 'hurt', 1, 0.06);
  }
  kill() {
    this.play('kill', 1, 0.08);
  }
  thunder() {
    this.play('thunder', 0.8, 0.06);
  }
  skill(kind: SkillSound) {
    this.announce(`skill-${kind}`, 1, 0.02);
  }
  ultimate(id: ClassId) {
    this.announce(`ult-${id}`);
  }
  defeat() {
    this.play('defeat');
  }
  /** Raiders or a special boss are here. */
  bossWarning() {
    this.announce('warning');
  }
  bossVictory() {
    this.announce('victory');
  }

  /* ---------- rewards and menus ---------- */
  tap() {
    if ((this.ctx?.currentTime ?? 0) - this.lastSound > TAP_QUIET_SEC) this.play('tap', 1, 0.04);
  }
  coin() {
    this.announce('coin', 1, 0.05);
  }
  reward() {
    this.announce('reward');
  }
  upgrade() {
    this.announce('upgrade', 1, 0.03);
  }
  levelUp() {
    this.announce('levelUp');
  }
  loot() {
    this.announce('loot');
  }

  /* ---------- summoning ---------- */
  summonCharge() {
    this.stopSummon();
    this.charge = this.announce('summon-charge');
  }
  stopSummon() {
    this.charge?.stop();
    this.charge = null;
  }
  summonBurst() {
    this.stopSummon();
    this.announce('summon-burst');
  }
  /** The better the relic, the longer and fuller its fanfare. */
  reveal(rarity: Rarity) {
    this.announce(`reveal-${rarity}`);
  }
}

export const sfx = new SoundManager();
