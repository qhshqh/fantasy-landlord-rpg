import { RARITY_META } from '../../data/gameData';
import { art } from '../../data/townData';
import { glow, gold, oval, type Ctx, type Scene } from './art';
import { aura, shadow, stand } from './sprites';

const HEIGHT = 128;

export function hero(c: Ctx, s: Scene, t: number, calm: boolean): void {
  const swing = s.heroAttackAnim;
  const pose = art.hero(s.heroClass, swing > 0.15 ? 'attack' : 'idle');
  const height = HEIGHT + s.heroTier * 7;
  c.save();
  c.translate(212 + 66 * swing - 14 * s.heroHurtAnim, 296);
  shadow(c, 58);
  if (s.blessingActive) {
    glow(c, 0, -58, 96, '#63ffc5');
    oval(c, 0, 0, 48 + Math.sin(t * 5) * 4, 11, '', '#8dffd2', 3);
  }
  const weapon = s.gear?.weapon;
  c.save();
  c.scale(1 - 0.012 * Math.sin(t * 3), 1 + 0.018 * Math.sin(t * 3));
  c.rotate(swing * 0.05 - s.heroHurtAnim * 0.1);
  if (s.frenzyActive) aura(c, pose, height, '#ff2a2a', 0.6 + Math.sin(t * 12) * 0.2);
  else if (s.heroTier === 2) aura(c, pose, height, gold, 0.45);
  else if (weapon === 'legendary' || weapon === 'epic') aura(c, pose, height, RARITY_META[weapon].color, 0.35);
  stand(c, pose, height);
  if (!calm && s.heroHurtAnim > 0.2) {
    c.globalAlpha *= s.heroHurtAnim * 0.7;
    stand(c, pose, height, '#ff5a5a');
  }
  c.restore();
  if (s.shieldActive || s.guardActive) {
    glow(c, 14, -60, 84, '#6edfff', 0.5);
    oval(c, 10, -62, 62, 74, '#6edfff22', '#a5f0ff', 3);
  }
  c.restore();
}
