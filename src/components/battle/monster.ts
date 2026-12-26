import { art } from '../../data/townData';
import { draw, glow, gold, label, oval, white, type Ctx, type Scene } from './art';
import { recoil, swingOf } from './motion';
import { aura, shadow, stand } from './sprites';

const eliteColor = { frenzied: '#ff2846', giant: '#ee9357', golden: gold, swift: '#72e9ff' };
const HEIGHT: Record<Scene['enemyType'], number> = {
  slime: 84, rat: 84, goblin: 104, wolf: 100, ent: 134, golem: 128, knight: 130, dragon: 134,
  bat: 96, skeleton: 118, mushroom: 104, spider: 88, wraith: 126, imp: 108, mimic: 98,
};
const FLYING = new Set<Scene['enemyType']>(['bat', 'wraith', 'imp', 'dragon']);
const BOSS_HEIGHT = 186;
const GROUND = 296;
const REACH = 104;
const BOSS_REACH = 70;
const FALL_SEC = 0.42;

/** A beaten enemy, kept on screen for a moment while the next one walks in. */
export interface Fallen {
  url: string;
  height: number;
  x: number;
  since: number;
}

const homeX = (s: Scene) => (s.enemyIsBoss ? 446 : 462);
const heightOf = (s: Scene) =>
  s.enemyIsBoss ? BOSS_HEIGHT : HEIGHT[s.enemyType] * (s.enemyElite === 'giant' ? 1.4 : s.enemyElite ? 1.15 : 1);

export const fallenFrom = (s: Scene): Fallen => ({ url: art.monster(s.enemyName), height: heightOf(s), x: homeX(s), since: 0 });

/** Knocked off its feet, spinning away and burning out white. */
export function fall(c: Ctx, f: Fallen): void {
  const u = f.since / FALL_SEC;
  if (u >= 1) return;
  c.save();
  c.translate(f.x + 90 * u, GROUND - 70 * Math.sin(Math.PI * Math.min(1, u * 1.15)));
  c.translate(0, -f.height / 2);
  c.rotate(1.1 * u);
  c.translate(0, f.height / 2);
  c.globalAlpha = 1 - u * u;
  stand(c, f.url, f.height);
  c.globalAlpha *= 0.35 + 0.65 * u;
  stand(c, f.url, f.height, white);
  c.restore();
}

export function monster(c: Ctx, s: Scene, t: number, calm: boolean, screenTop: number): void {
  const url = art.monster(s.enemyName);
  const charge = s.enemyCharge;
  const spawn = calm ? 0 : s.enemySpawnAnim;
  const height = heightOf(s);
  const flies = FLYING.has(s.enemyType) && !s.enemyIsBoss;
  const swing = swingOf(s.enemy);
  const hurt = calm ? 0 : recoil(s.enemyHurt.since);
  const travel = calm ? 0 : swing.travel;
  const leap = flies ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, travel))) * (s.enemyIsBoss ? 10 : 24);
  const entry = flies ? 0 : Math.abs(Math.sin(spawn * Math.PI * 2)) * 16; // hops in
  const hover = (flies ? 16 + Math.sin(t * 3) * 6 : 0) + leap + entry;
  const x = homeX(s) - (s.enemyIsBoss ? BOSS_REACH : REACH) * travel + 20 * hurt + spawn * 90 + (calm ? 0 : charge * Math.sin(t * 60) * 3);

  c.save();
  c.translate(x, GROUND);
  c.globalAlpha = 1 - spawn;
  shadow(c, height * (hover > 8 ? 0.38 : 0.52));
  if (s.enemyIsBoss || s.enemyElite) {
    oval(c, 0, 0, height * 0.48, 11, '', s.enemyElite ? eliteColor[s.enemyElite] : gold, 2.5);
  }
  c.translate(0, -hover);
  const breath = Math.sin(t * (s.enemyIsBoss ? 2 : 3.4));
  // Coils away from the party, then stretches into the blow
  const coil = calm ? 0 : swing.phase === 'ready' ? 1 : charge;
  const lunge = !calm && swing.phase === 'strike' ? 1 : 0;
  const bend = 0.1 * coil - 0.2 * lunge + 0.13 * hurt + (calm ? 0 : 0.02 * Math.sin(t * 1.7));
  c.scale(1 - 0.014 * breath + 0.07 * coil + 0.05 * lunge - 0.05 * hurt, 1 + 0.024 * breath - 0.09 * coil - 0.03 * lunge + 0.05 * hurt);
  if (charge || s.enemyEnraged) aura(c, url, height, '#ff1525', s.enemyEnraged ? 0.75 : 0.35 + charge * 0.6, bend);
  else if (s.enemyElite) aura(c, url, height, eliteColor[s.enemyElite], 0.7, bend);
  stand(c, url, height, undefined, bend);
  const struck = calm ? 0 : Math.exp(-16 * s.enemyHurt.since);
  const flash = calm ? 0 : Math.max(struck * 0.75, charge * (0.25 + 0.25 * Math.sin(t * 24)));
  if (flash > 0.08) {
    c.save();
    c.globalAlpha *= flash;
    stand(c, url, height, struck > 0.1 ? white : '#ff2020', bend);
    c.restore();
  }
  if (s.enemyBurning) {
    for (let i = 0; i < 7; i++) {
      const rise = (t * 1.4 + i * 0.37) % 1;
      glow(c, (i - 3) * height * 0.12, -rise * height * 0.9, 15 * (1 - rise) + 4, i % 2 ? '#ff5a1a' : gold, 0.9);
    }
  }
  c.restore();

  const top = Math.max(screenTop + 40, GROUND - height - hover - 10);
  if (charge > 0) {
    c.save();
    c.translate(x - height * 0.55, top + 34);
    c.scale(1.3 + charge * 0.4, 1.3 + charge * 0.4);
    draw(c, 'M0 -14L14 10H-14Z', '#dd1726', gold);
    label(c, '!', 0, 7, white, 16);
    c.restore();
  }
}
