import { RARITY_META } from '../../data/gameData';
import { HERO_RIG, type HeroPose } from '../../data/heroRig';
import { CLASSES } from '../../data/rpgData';
import type { Rarity } from '../../types/game';
import { draw, glow, gold, oval, white, type Ctx, type Scene } from './art';
import { heroSprite, SPRITE_SCALE } from './heroSprite';
import { easeOut, recoil, swingOf, type Swing } from './motion';
import { aura, shadow, stand } from './sprites';

const SPARK = 'M0 -6L1.5 -1.5 6 0 1.5 1.5 0 6 -1.5 1.5 -6 0 -1.5 -1.5Z';
const HOME = 250;
const GROUND = 294;
/** How far the dash goes; a mage casts from almost where they stand. */
const REACH = 80;
const CAST_REACH = 16;
const shines = (r?: Rarity): r is Rarity => r !== undefined && r !== 'common';

export function hero(c: Ctx, s: Scene, t: number, calm: boolean): void {
  const swing = swingOf(s.hero);
  const casts = s.heroClass === 'mage';
  const hurt = calm ? 0 : recoil(s.heroHurt.since);
  // Every other blow is the first one played backwards, so a low finish flows into a rising cut
  const rising = !casts && (swing.phase === 'ready' ? s.hero.count : s.hero.count - 1) % 2 !== 0;
  const pose = heroSprite(s.heroClass, s.gear, poseOf(swing.phase, rising));
  const reach = calm ? 0 : casts ? CAST_REACH : REACH;
  const x = HOME + reach * swing.travel - 13 * hurt;
  const color = shines(s.gear.weapon) ? RARITY_META[s.gear.weapon].color : (s.heroClass && CLASSES[s.heroClass].color) || '#dbeafe';

  c.save();
  c.translate(x, GROUND);
  shadow(c, 54);
  if (s.blessingActive) {
    glow(c, 0, -58, 96, '#63ffc5');
    oval(c, 0, 0, 48 + Math.sin(t * 5) * 4, 11, '', '#8dffd2', 3);
  }
  const speed = calm || casts || swing.cut === null ? 0 : 1 - swing.cut;
  if (shines(s.gear.boots)) boots(c, RARITY_META[s.gear.boots].color, t, speed);
  if (pose) {
    // The sprite carries headroom for tall weapons, so scale by the body inside it
    const height = ((HERO_RIG.height + s.heroTier * 4) * pose.height) / ((HERO_RIG.feet - HERO_RIG.top) * SPRITE_SCALE);
    const { weapon, armor } = s.gear;
    const still = swing.phase === 'idle' ? 1 : 0;
    const bend = -0.09 * hurt + still * 0.012 * Math.sin(t * 2.1);
    const breath = still * Math.sin(t * 3);
    const crouch = calm ? 0 : swing.phase === 'ready' ? 0.04 : swing.phase === 'strike' ? 0.025 : 0;
    c.save();
    c.scale(1 - 0.012 * breath + crouch, 1 + 0.018 * breath - crouch);
    if (s.frenzyActive) aura(c, pose, height, '#ff2a2a', 0.6 + Math.sin(t * 12) * 0.2, bend);
    else if (weapon === 'legendary' || armor === 'legendary') aura(c, pose, height, gold, 0.4 + Math.sin(t * 2.5) * 0.1, bend);
    else if (weapon === 'epic' || armor === 'epic') aura(c, pose, height, RARITY_META.epic.color, 0.35, bend);
    if (speed > 0) afterimages(c, () => stand(c, pose, height, color), speed);
    stand(c, pose, height, undefined, bend);
    if (hurt > 0.2) {
      c.globalAlpha *= hurt * 0.7;
      stand(c, pose, height, '#ff5a5a', bend);
    }
    c.restore();
  }
  if (shines(s.gear.ring)) ring(c, s.gear.ring, t);
  if (!calm && !casts) blade(c, swing, rising, color);
  c.restore();
  if (casts) bolt(c, s, x, color);
}

function poseOf(phase: Swing['phase'], rising: boolean): HeroPose {
  if (phase === 'idle') return 'idle';
  if (phase === 'strike') return 'attack';
  return (phase === 'ready') === rising ? 'follow' : 'windup';
}

/** Coloured ghosts trailing behind a dash. */
export function afterimages(c: Ctx, paint: () => void, speed: number): void {
  for (const [back, alpha] of [[46, 0.16], [24, 0.3]]) {
    c.save();
    c.globalAlpha *= alpha * speed;
    c.translate(-back * speed, 0);
    paint();
    c.restore();
  }
}

const ARC_FROM = -2.3;
const ARC_TO = 1.05;
const ARC_STEPS = 16;

/** The light a blade leaves in the air: a crescent whose tail catches up with its tip. */
function blade(c: Ctx, { cut }: Swing, rising: boolean, color: string): void {
  if (cut === null) return;
  const tip = easeOut(Math.min(1, cut / 0.6));
  const tail = Math.max(0, (cut - 0.35) / 0.65) ** 1.4;
  if (tip - tail < 0.02) return;
  const at = (u: number) => (rising ? ARC_TO + (ARC_FROM - ARC_TO) * u : ARC_FROM + (ARC_TO - ARC_FROM) * u);
  c.save();
  c.translate(14, -74);
  c.scale(1.12, 0.96);
  c.globalCompositeOperation = 'lighter';
  for (const [width, fill, alpha] of [[44, color, 0.55], [20, white, 0.9]] as const) {
    c.beginPath();
    for (let i = 0; i <= ARC_STEPS * 2; i++) {
      const back = i > ARC_STEPS;
      const u = (back ? ARC_STEPS * 2 - i : i) / ARC_STEPS; // 0 at the tail, 1 at the tip
      const r = 108 - (back ? width * Math.sin(Math.PI * u ** 1.6) : 0);
      const a = at(tail + (tip - tail) * u);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.globalAlpha = alpha * (1 - tail);
    c.fillStyle = fill;
    c.fill();
  }
  c.restore();
}

const BOLT_SEC = 0.16;

/** A mage's shot leaves the staff early enough to arrive with the damage. */
function bolt(c: Ctx, s: Scene, x: number, color: string): void {
  const flight = Math.min(BOLT_SEC, (s.hero.since + s.hero.next) * 0.4);
  if (s.hero.next >= flight) return;
  const p = 1 - s.hero.next / flight;
  c.save();
  c.translate(x + 60 + (400 - x) * p, 216 + 14 * p);
  glow(c, 0, 0, 34, color, 0.95);
  draw(c, 'M-58 0L0 -8 8 0 0 8Z', color, '');
  oval(c, 0, 0, 9, 8, white);
  c.restore();
}

/** Good boots leave a wash of light at the feet that streaks out behind a charge. */
function boots(c: Ctx, color: string, t: number, speed: number): void {
  c.save();
  c.scale(1, 0.3);
  glow(c, -speed * 26, 0, 46 + speed * 30 + Math.sin(t * 4) * 3, color, 0.6);
  c.restore();
}

/** A magic ring keeps sparks circling the hero: one, two or three by rarity. */
function ring(c: Ctx, rarity: Rarity, t: number): void {
  const count = { common: 0, rare: 1, epic: 2, legendary: 3 }[rarity];
  for (let i = 0; i < count; i++) {
    const turn = t * 1.6 + (i * Math.PI * 2) / count;
    c.save();
    c.translate(Math.cos(turn) * 50, -58 + Math.sin(turn) * 14);
    c.globalAlpha = 0.55 + 0.45 * Math.sin(turn);
    glow(c, 0, 0, 13, RARITY_META[rarity].color, 0.9);
    draw(c, SPARK, white, '');
    c.restore();
  }
}
