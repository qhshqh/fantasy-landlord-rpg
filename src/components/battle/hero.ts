import { RARITY_META } from '../../data/gameData';
import type { Rarity } from '../../types/game';
import { draw, glow, gold, oval, white, type Ctx, type Scene } from './art';
import { heroSprite } from './heroSprite';
import { HERO_RIG } from '../../data/heroRig';
import { aura, shadow, stand } from './sprites';

const SPARK = 'M0 -6L1.5 -1.5 6 0 1.5 1.5 0 6 -1.5 1.5 -6 0 -1.5 -1.5Z';
const shines = (r?: Rarity): r is Rarity => r !== undefined && r !== 'common';

export function hero(c: Ctx, s: Scene, t: number, calm: boolean): void {
  const swing = s.heroAttackAnim;
  const pose = heroSprite(s.heroClass, s.gear, swing > 0.15 ? 'attack' : 'idle');
  c.save();
  c.translate(228 + 62 * swing - 14 * s.heroHurtAnim, 294 - (calm ? 0 : 9 * Math.sin(Math.PI * Math.min(1, swing))));
  shadow(c, 54);
  if (s.blessingActive) {
    glow(c, 0, -58, 96, '#63ffc5');
    oval(c, 0, 0, 48 + Math.sin(t * 5) * 4, 11, '', '#8dffd2', 3);
  }
  if (shines(s.gear.boots)) boots(c, RARITY_META[s.gear.boots].color, t, swing);
  if (pose) {
    // The sprite carries headroom for tall weapons, so scale by the body inside it
    const height = ((HERO_RIG.height + s.heroTier * 4) * pose.height) / (HERO_RIG.feet - HERO_RIG.top);
    const { weapon, armor } = s.gear;
    c.save();
    c.scale(1 - 0.012 * Math.sin(t * 3), 1 + 0.018 * Math.sin(t * 3));
    c.rotate(swing * 0.05 - s.heroHurtAnim * 0.1);
    if (s.frenzyActive) aura(c, pose, height, '#ff2a2a', 0.6 + Math.sin(t * 12) * 0.2);
    else if (weapon === 'legendary' || armor === 'legendary') aura(c, pose, height, gold, 0.4 + Math.sin(t * 2.5) * 0.1);
    else if (weapon === 'epic' || armor === 'epic') aura(c, pose, height, RARITY_META.epic.color, 0.35);
    stand(c, pose, height);
    if (!calm && s.heroHurtAnim > 0.2) {
      c.globalAlpha *= s.heroHurtAnim * 0.7;
      stand(c, pose, height, '#ff5a5a');
    }
    c.restore();
  }
  if (shines(s.gear.ring)) ring(c, s.gear.ring, t);
  if (s.shieldActive || s.guardActive) {
    glow(c, 14, -60, 84, '#6edfff', 0.5);
    oval(c, 10, -62, 62, 74, '#6edfff22', '#a5f0ff', 3);
  }
  c.restore();
}

/** Good boots leave a wash of light at the feet that streaks out behind a charge. */
function boots(c: Ctx, color: string, t: number, swing: number): void {
  c.save();
  c.scale(1, 0.3);
  glow(c, -swing * 26, 0, 46 + swing * 30 + Math.sin(t * 4) * 3, color, 0.6);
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
