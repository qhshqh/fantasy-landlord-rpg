import { art, RACE_HEIGHT } from '../../data/townData';
import { draw, glow, oval, white, type Ctx, type Scene } from './art';
import { afterimages } from './hero';
import { REST, swingOf, type Beat } from './motion';
import { image, shadow, stand } from './sprites';

/** Balanced RPG party formation right behind & flanking the hero (250, 294). */
const WIDE_SLOTS: [number, number][] = [
  [132, 272],
  [96, 304],
  [154, 326],
];
const TALL_SLOTS: [number, number][] = [
  [170, 262],
  [134, 312],
  [178, 352],
];
const ALLY_HEIGHT = 122;
/** Both of a person's pictures share one pixel scale, set by the standing one. */
const STANDING_PX = 512;
const MELEE_X = 372;
const SHOT_SEC = 0.2;

type Ally = Scene['allyNpcs'][number];

export function allies(c: Ctx, s: Scene, t: number, tall: boolean, calm: boolean): void {
  const slots = tall ? TALL_SLOTS : WIDE_SLOTS;
  s.allyNpcs.forEach((ally, i) => {
    const beat = s.allies[i] ?? REST;
    const [homeX, y] = slots[i] ?? [100 + i * 24, 290];
    const swing = swingOf(beat);
    const melee = ally.role === 'melee';
    const reach = calm ? 0 : melee ? MELEE_X - homeX : 12;
    // However long the dash, the step back before it stays short enough to keep them on screen
    const x = homeX + (swing.travel < 0 ? Math.min(reach, 60) : reach) * swing.travel;
    // A long dash is a leap, and the way home is a hop
    const hop = calm || !melee ? 0 : 26 * Math.sin(Math.PI * Math.min(1, Math.max(0, swing.travel)));
    const striking = swing.phase === 'strike' || swing.phase === 'end';
    const strike = striking ? image(art.npcStrike(ally.id)) : null;
    const height = ALLY_HEIGHT * RACE_HEIGHT[ally.race];
    const url = strike ? art.npcStrike(ally.id) : art.npc(ally.id);
    const drawn = strike ? (height * strike.height) / STANDING_PX : height;
    const speed = melee && !calm && swing.cut !== null ? 1 - swing.cut : 0;
    const breath = Math.sin(t * 3.4 + i * 1.7);
    const bend = swing.phase === 'ready' ? -0.1 : striking && !strike ? 0.12 : 0.014 * Math.sin(t * 1.9 + i * 2.3);
    const crouch = swing.phase === 'ready' ? 0.06 : 0;

    c.save();
    c.translate(x, y);
    shadow(c, 34);
    c.translate(0, -hop);
    c.scale(1 + crouch, 1 - crouch + (swing.phase === 'idle' ? 0.018 * breath : 0));
    if (speed > 0) afterimages(c, () => stand(c, url, drawn, ally.color, bend), speed);
    stand(c, url, drawn, undefined, bend);
    c.restore();
    if (!melee) shot(c, ally, beat, x, y);
  });
}

/** An arrow or a spell that arrives together with its damage. */
function shot(c: Ctx, ally: Ally, beat: Beat, x: number, y: number): void {
  if (beat.next >= SHOT_SEC) return;
  const p = 1 - beat.next / SHOT_SEC;
  const from = { x: x + 34, y: y - 66 };
  c.save();
  c.translate(from.x + (456 - from.x) * p, from.y + (236 - from.y) * p - 26 * Math.sin(Math.PI * p));
  c.rotate(-0.35 * Math.cos(Math.PI * p));
  if (ally.role === 'ranged') {
    glow(c, -16, 0, 22, ally.color, 0.6);
    draw(c, 'M-44 0H0L-7 -5 5 0 -7 5 0 0', '', white, 2.5);
  } else {
    glow(c, 0, 0, 30, ally.color, 0.95);
    draw(c, 'M-44 0L0 -6 0 6Z', ally.color, '');
    oval(c, 0, 0, 7, 7, white);
  }
  c.restore();
}
