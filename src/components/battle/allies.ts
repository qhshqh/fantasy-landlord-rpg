import { art, RACE_HEIGHT } from '../../data/townData';
import { draw, glow, oval, white, type Ctx, type Scene } from './art';
import { shadow, stand } from './sprites';

/** Balanced RPG party formation right behind & flanking the hero (228, 294). */
const WIDE_SLOTS: [number, number][] = [
  [132, 272],
  [96, 304],
  [154, 326],
];
const TALL_SLOTS: [number, number][] = [
  [146, 262],
  [122, 318],
  [166, 348],
];
const ALLY_HEIGHT = 122;

export function allies(c: Ctx, s: Scene, t: number, tall: boolean): void {
  const slots = tall ? TALL_SLOTS : WIDE_SLOTS;
  s.allyNpcs.forEach((ally, i) => {
    const p = ally.attackAnim;
    const [bx, by] = slots[i] ?? [100 + i * 24, 290];
    const x = bx;
    const y = by;
    c.save();
    c.translate(x + (ally.role === 'melee' ? p * 84 : p * 10), y - (ally.role === 'melee' ? 8 * Math.sin(Math.PI * p) : 0));
    shadow(c, 34);
    c.rotate(p * 0.1);
    c.scale(1, 1 + 0.018 * Math.sin(t * 3.4 + i * 1.7));
    stand(c, art.npc(ally.id), ALLY_HEIGHT * RACE_HEIGHT[ally.race]);
    c.restore();
    if (p <= 0.02 || ally.role === 'melee') return;
    c.save();
    c.translate(460 - (430 - x) * p, 226 + (y - 270) * p - 46 * Math.sin(Math.PI * p));
    if (ally.role === 'ranged') draw(c, 'M-32 0H0L-7 -5 5 0 -7 5 0 0', '', white);
    else {
      glow(c, 0, 0, 28, ally.color, 0.9);
      draw(c, 'M-33 0L0 -5 0 5Z', ally.color, '');
      oval(c, 0, 0, 6, 6, white);
    }
    c.restore();
  });
}
