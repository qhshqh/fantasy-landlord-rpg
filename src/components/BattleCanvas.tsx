import React, { useEffect, useRef } from 'react';
import { ZONES } from '../data/gameData';
import { art } from '../data/townData';
import type { BattleSnapshot } from '../types/game';
import { background } from './battle/background';
import { hero } from './battle/hero';
import { allies } from './battle/allies';
import { monster } from './battle/monster';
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
    let ratio = 0;
    let loaded = '';

    const render = (time: number) => {
      const s = snapshotRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (ratio !== dpr) {
        ratio = dpr;
        canvas.width = Math.round(640 * ratio);
        canvas.height = Math.round(368 * ratio);
        ctx.lineJoin = ctx.lineCap = 'round';
      }
      if (loaded !== `${s.zoneId}${s.heroClass}`) {
        // Fetch what this zone will need, so nobody pops in half-loaded
        loaded = `${s.zoneId}${s.heroClass}`;
        const { monsters, boss } = ZONES[s.zoneId];
        [...monsters, boss].forEach((m) => image(art.monster(m.name)));
        image(art.hero(s.heroClass, 'attack'));
      }
      const calm = reduced.matches;
      const t = calm ? 0 : time / 1000;
      const shake = calm ? 0 : (s.shake ?? 0) * 7;
      ctx.setTransform(canvas.width/640,0,0,canvas.height/368,0,0);
      ctx.translate(shake*Math.sin(time*.109), shake*Math.cos(time*.075));
      background(ctx,s,t);
      allies(ctx,s,t);
      hero(ctx,s,t,calm);
      monster(ctx,s,t,calm);
      effects(ctx,s,calm);
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [snapshotRef]);

  return <canvas ref={canvasRef} />;
};
