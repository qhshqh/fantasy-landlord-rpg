import { art } from '../../data/townData';
import { draw, glow, gold, label, oval, white, type Ctx, type Scene } from './art';
import { aura, shadow, stand } from './sprites';

const eliteColor = { frenzied: '#ff2846', giant: '#ee9357', golden: gold, swift: '#72e9ff' };
const HEIGHT: Record<Scene['enemyType'], number> = {
  slime: 84, rat: 84, goblin: 104, wolf: 100, ent: 134, golem: 128, knight: 130, dragon: 134,
  bat: 96, skeleton: 118, mushroom: 104, spider: 88, wraith: 126, imp: 108, mimic: 98,
};
const FLYING = new Set<Scene['enemyType']>(['bat', 'wraith', 'imp', 'dragon']);
const BOSS_HEIGHT = 186;
const GROUND = 296;

export function monster(c: Ctx, s: Scene, t: number, calm: boolean, screenTop: number): void {
  const url = art.monster(s.enemyName);
  const charge = s.enemyCharge;
  const spawn = calm ? 0 : s.enemySpawnAnim;
  const height = s.enemyIsBoss ? BOSS_HEIGHT : HEIGHT[s.enemyType] * (s.enemyElite === 'giant' ? 1.4 : s.enemyElite ? 1.15 : 1);
  const hover = FLYING.has(s.enemyType) && !s.enemyIsBoss ? 16 + Math.sin(t * 3) * 6 : 0;
  const x = 462 - 62 * s.enemyAttackAnim + 16 * s.enemyHurtAnim + spawn * 60 + (calm ? 0 : charge * Math.sin(t * 60) * 3);

  c.save();
  c.translate(x, GROUND);
  c.globalAlpha = 1 - spawn;
  shadow(c, height * (hover ? 0.38 : 0.52));
  if (s.enemyIsBoss || s.enemyElite) {
    oval(c, 0, 0, height * 0.48, 11, '', s.enemyElite ? eliteColor[s.enemyElite] : gold, 2.5);
  }
  c.translate(0, -hover);
  const breath = Math.sin(t * (s.enemyIsBoss ? 2 : 3.4));
  c.scale(1 - 0.014 * breath, 1 + 0.024 * breath);
  c.rotate(-0.1 * s.enemyAttackAnim + 0.07 * s.enemyHurtAnim);
  if (charge || s.enemyEnraged) aura(c, url, height, '#ff1525', s.enemyEnraged ? 0.75 : 0.35 + charge * 0.6);
  else if (s.enemyElite) aura(c, url, height, eliteColor[s.enemyElite], 0.7);
  stand(c, url, height);
  const flash = calm ? 0 : Math.max(s.enemyHurtAnim * 0.4, charge * (0.25 + 0.25 * Math.sin(t * 24)));
  if (flash > 0.08) {
    c.save();
    c.globalAlpha *= Math.min(0.8, flash);
    stand(c, url, height, s.enemyHurtAnim > 0.1 ? white : '#ff2020');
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
  label(c, s.enemyIsBoss ? `BOSS · ${s.enemyName}` : s.enemyName, x, top, s.enemyIsBoss ? gold : white, 14);
  if (charge > 0) {
    c.save();
    c.translate(x - height * 0.55, top + 34);
    c.scale(1.3 + charge * 0.4, 1.3 + charge * 0.4);
    draw(c, 'M0 -14L14 10H-14Z', '#dd1726', gold);
    label(c, '!', 0, 7, white, 16);
    c.restore();
  }
}
