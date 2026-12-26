import React, { useEffect, useRef } from 'react';
import { ZONES } from '../data/gameData';
import { art } from '../data/townData';
import type { BattleSnapshot } from '../types/game';
import { background } from './battle/background';
import { hero } from './battle/hero';
import { allies } from './battle/allies';
import { monster } from './battle/monster';
import { heroSprite } from './battle/heroSprite';
import { cameraFor } from './battle/camera';
import { effects } from './battle/effects';
import { image } from './battle/sprites';

interface BattleCanvasProps {
  snapshotRef: React.MutableRefObject<BattleSnapshot>;
}

export const BattleCanvas: React.FC<BattleCanvasProps> = ({ snapshotRef }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = 0;
    let loaded = '';

    const render = (time: number) => {
      const s = snapshotRef.current;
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
      const needs = `${s.zoneId}${s.heroClass}${Object.values(s.gear)}`;
      if (loaded !== needs) {
        // Fetch what this zone and outfit will need, so nobody pops in half-loaded
        loaded = needs;
        const { monsters, boss } = ZONES[s.zoneId];
        [...monsters, boss].forEach((m) => image(art.monster(m.name)));
        heroSprite(s.heroClass, s.gear, 'attack');
      }
      const calm = reduced.matches;
      const t = calm ? 0 : time / 1000;
      const shake = calm ? 0 : (s.shake ?? 0) * 7;
      ctx.setTransform(canvas.width / cam.w, 0, 0, canvas.height / cam.h, 0, 0);
      ctx.translate(shake * Math.sin(time * 0.109) - cam.x, shake * Math.cos(time * 0.075) - cam.y);
      background(ctx, s, t, cam);
      if (!cam.tall) allies(ctx, s, t, false);
      hero(ctx, s, t, calm);
      monster(ctx, s, t, calm, cam.y);
      if (cam.tall) allies(ctx, s, t, true); // on phones they stand in front, using the extra height
      effects(ctx, s, calm, cam);
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [snapshotRef]);

  return <canvas ref={canvasRef} />;
};
