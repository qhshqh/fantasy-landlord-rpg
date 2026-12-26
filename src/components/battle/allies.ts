import { art } from '../../data/townData';
import { draw, glow, oval, white, type Ctx, type Scene } from './art';
import { shadow, stand } from './sprites';

export function allies(c: Ctx, s: Scene, t: number, tall: boolean): void {
  s.allyNpcs.forEach((ally, i) => {
    const p = ally.attackAnim;
    const row = Math.floor(i / 3);
    const x = tall ? 138 + (i % 3) * 84 : 32 + (i % 3) * 38 + row * 16;
    const y = tall ? 372 + (i % 2) * 14 : 262 + (i % 3) * 22 - row * 26;
    c.save();
    c.translate(x + (ally.role === 'melee' ? p * 90 : p * 8), y);
    shadow(c, 30);
    c.rotate(p * 0.12);
    c.scale(1, 1 + 0.02 * Math.sin(t * 3.4 + i * 1.7));
    stand(c, art.npc(ally.id), 82);
    c.restore();
    if (p <= 0 || ally.role === 'melee') return;
    c.save();
    c.translate(460 - (430 - x) * p, 226 + (y - 270) * p - 50 * Math.sin(Math.PI * p));
    if (ally.role === 'ranged') draw(c, 'M-32 0H0L-7 -5 5 0 -7 5 0 0', '', white);
    else {
      glow(c, 0, 0, 28, ally.color, 0.9);
      draw(c, 'M-33 0L0 -5 0 5Z', ally.color, '');
      oval(c, 0, 0, 6, 6, white);
    }
    c.restore();
  });
}
