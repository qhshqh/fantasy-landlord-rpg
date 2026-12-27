import React, { useEffect, useRef } from 'react';
import { ZONES } from '../data/gameData';
import { art } from '../data/townData';
import { HERO_RIG, type HeroPose } from '../data/heroRig';
import type { BattleSnapshot, Settings } from '../types/game';
import type { Scene } from './battle/art';
import { background } from './battle/background';
import { hero } from './battle/hero';
import { allies } from './battle/allies';
import { fall, fallenFrom, monster, type Fallen } from './battle/monster';
import { advance, REST, type Beat } from './battle/motion';
import { heroSprite } from './battle/heroSprite';
import { dungeonDef } from '../utils/dungeon';
import { cameraFor } from './battle/camera';
import { effects, SHEETS } from './battle/effects';
import { image } from './battle/sprites';

interface BattleCanvasProps {
  snapshotRef: React.MutableRefObject<BattleSnapshot>;
  settings: Settings;
}

const SAVER_FRAME_MS = 30;

export const BattleCanvas: React.FC<BattleCanvasProps> = ({ snapshotRef, settings }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = 0;
    let loaded = '';
    let last = 0;
    const beats = new Map<string, Beat & { anim: number; raw: number }>();
    let shown: Scene | null = null;
    let fallen: Fallen | null = null;

    const render = (time: number) => {
      const prefs = settingsRef.current;
      if (prefs.saver && time - last < SAVER_FRAME_MS) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const raw = snapshotRef.current;
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      const beat = (key: string, anim: number, next = REST.next) => {
        const b = advance(beats.get(key) ?? { ...REST, anim: 0, raw: next }, anim, next, dt);
        beats.set(key, b);
        return b;
      };
      if (shown && raw.enemySpawnAnim > shown.enemySpawnAnim + 0.02) {
        // The next enemy starts at rest while the beaten one tumbles away
        if (shown.enemyHp <= 0 || raw.enemyName !== shown.enemyName || shown.enemyHurt.since < 0.2) fallen = fallenFrom(shown);
        beats.delete('enemy');
        beats.set('enemyHurt', { ...REST, anim: 1, raw: REST.next });
      }
      if (fallen) fallen = { ...fallen, since: fallen.since + dt };
      const s: Scene = {
        ...raw,
        floatingTexts: prefs.damageText ? raw.floatingTexts : [],
        hero: beat('hero', raw.heroAttackAnim, raw.heroNext),
        heroHurt: beat('heroHurt', raw.heroHurtAnim),
        enemy: beat('enemy', raw.enemyAttackAnim, raw.enemyNext),
        enemyHurt: beat('enemyHurt', raw.enemyHurtAnim),
        allies: raw.allyNpcs.map((a) => beat(a.id, a.attackAnim, a.next)),
      };
      shown = s;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.round(canvas.clientWidth * dpr);
      const height = Math.round(canvas.clientHeight * dpr);
      if (width && height && (canvas.width !== width || canvas.height !== height)) {
        canvas.width = width;
        canvas.height = height;
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.imageSmoothingQuality = 'high';
      }
      const cam = cameraFor(canvas.width / canvas.height);
      const needs = [s.zoneId, s.dungeon, s.heroClass, ...Object.values(s.gear), ...s.allyNpcs.map((a) => a.id)].join();
      if (loaded !== needs) {
        // Fetch what this zone and outfit will need, so nobody pops in half-loaded
        loaded = needs;
        const { monsters, boss } = s.dungeon ? { ...ZONES[dungeonDef(s.dungeon).guardZone], boss: dungeonDef(s.dungeon).boss } : ZONES[s.zoneId];
        [...monsters, boss].forEach((m) => image(art.monster(m.name)));
        (Object.keys(HERO_RIG.poses) as HeroPose[]).forEach((pose) => heroSprite(s.heroClass, s.gear, pose));
        s.allyNpcs.forEach((a) => image(art.npcStrike(a.id)));
        Object.keys(SHEETS)
          .filter((kind) => !kind.startsWith('ult_') || kind === `ult_${s.heroClass}`)
          .forEach((kind) => image(art.fx(kind)));
      }
      const calm = reduced.matches;
      const t = calm ? 0 : time / 1000;
      const shake = calm || !prefs.shake ? 0 : (s.shake ?? 0) * 7;
      ctx.setTransform(canvas.width / cam.w, 0, 0, canvas.height / cam.h, 0, 0);
      ctx.translate(shake * Math.sin(time * 0.109) - cam.x, shake * Math.cos(time * 0.075) - cam.y);
      background(ctx, s, t, cam);
      if (!cam.tall) allies(ctx, s, t, false, calm);
      hero(ctx, s, t, calm);
      if (fallen && !calm) fall(ctx, fallen);
      monster(ctx, s, t, calm, cam.y);
      if (cam.tall) allies(ctx, s, t, true, calm); // on phones they stand in front, using the extra height
      effects(ctx, s, calm || prefs.simpleFx, cam);
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [snapshotRef]);

  return <canvas ref={canvasRef} />;
};
