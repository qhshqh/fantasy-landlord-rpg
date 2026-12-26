import React, { useEffect, useRef } from 'react';
import { RANKS, ZONES } from '../data/gameData';
import type { BattleSnapshot } from '../types/game';

interface BattleCanvasProps {
  snapshotRef: React.MutableRefObject<BattleSnapshot>;
}

export const BattleCanvas: React.FC<BattleCanvasProps> = ({ snapshotRef }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    // Ambient particles
    const particles = Array.from({ length: 28 }, () => ({
      x: Math.random() * 640,
      y: Math.random() * 280,
      r: 1 + Math.random() * 2.2,
      speed: 8 + Math.random() * 18,
      alpha: 0.25 + Math.random() * 0.55,
    }));

    const render = (time: number) => {
      const t = time * 0.001;
      const snap = snapshotRef.current;
      const zone = ZONES[snap.zoneId] || ZONES[0];
      const rank = RANKS[snap.rankIndex] || RANKS[0];

      const W = 640;
      const H = 368;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      // 1. Sky / Dungeon Background Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, zone.themeBgTop);
      skyGrad.addColorStop(0.72, zone.themeBgBottom);
      skyGrad.addColorStop(1, '#0c0e16');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Moon / Arcane Orb in background
      ctx.save();
      const moonGrad = ctx.createRadialGradient(490, 82, 8, 490, 82, 72);
      moonGrad.addColorStop(0, 'rgba(255, 240, 190, 0.55)');
      moonGrad.addColorStop(0.45, 'rgba(240, 196, 92, 0.14)');
      moonGrad.addColorStop(1, 'rgba(240, 196, 92, 0)');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(490, 82, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Distant fantasy silhouettes (castles / trees / mountains)
      ctx.fillStyle = 'rgba(8, 10, 18, 0.42)';
      ctx.beginPath();
      ctx.moveTo(0, 265);
      ctx.lineTo(70, 205);
      ctx.lineTo(135, 242);
      ctx.lineTo(220, 185);
      ctx.lineTo(310, 245);
      ctx.lineTo(410, 195);
      ctx.lineTo(520, 240);
      ctx.lineTo(640, 190);
      ctx.lineTo(640, 275);
      ctx.lineTo(0, 275);
      ctx.closePath();
      ctx.fill();

      // Castle spires silhouette on left
      ctx.fillStyle = 'rgba(15, 18, 30, 0.65)';
      ctx.fillRect(42, 165, 24, 95);
      ctx.beginPath();
      ctx.moveTo(38, 165);
      ctx.lineTo(54, 138);
      ctx.lineTo(70, 165);
      ctx.fill();
      ctx.fillRect(72, 188, 34, 72);

      // Ambient drifting particles (spores / embers / gold dust)
      for (const p of particles) {
        p.y -= p.speed * 0.016;
        if (p.y < -10) {
          p.y = 280;
          p.x = Math.random() * W;
        }
        ctx.fillStyle = snap.goldRushActive
          ? `rgba(250, 204, 21, ${p.alpha})`
          : `rgba(226, 232, 240, ${p.alpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(p.x + Math.sin(t * 1.5 + p.r) * 8, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground
      ctx.fillStyle = zone.groundColor;
      ctx.fillRect(0, 268, W, H - 268);
      ctx.fillStyle = 'rgba(240, 196, 92, 0.16)';
      ctx.fillRect(0, 268, W, 3);

      // Ground flagstones
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1.5;
      for (let gx = 0; gx < W; gx += 64) {
        ctx.beginPath();
        ctx.moveTo(gx, 270);
        ctx.lineTo(gx - 22, H);
        ctx.stroke();
      }

      // 2. Allied Recruited NPCs behind Hero (up to 3)
      snap.allyNpcs.slice(0, 3).forEach((ally, idx) => {
        const ax = 76 + idx * 34 + ally.attackAnim * 18;
        const ay = 248 + (idx % 2 === 0 ? -12 : 12) + Math.sin(t * 4 + idx) * 2.5;
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(ax, ay + 22, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cloak/Body
        ctx.fillStyle = ally.color;
        ctx.beginPath();
        ctx.roundRect(ax - 10, ay - 6, 20, 24, 6);
        ctx.fill();
        // Head
        ctx.fillStyle = '#f3d5b5';
        ctx.beginPath();
        ctx.arc(ax, ay - 13, 8.5, 0, Math.PI * 2);
        ctx.fill();
        // Little weapon glint
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ax + 8, ay + 4);
        ctx.lineTo(ax + 18 + ally.attackAnim * 10, ay - 10);
        ctx.stroke();

        // Name tag
        ctx.font = '700 10px "Noto Sans KR", sans-serif';
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.fillText(ally.name, ax, ay - 26);
      });

      // 3. Hero Character (evolves by Rank)
      const heroX = 212 + snap.heroAttackAnim * 48 - snap.heroHurtAnim * 12;
      const heroY = 256 + Math.sin(t * 3.8) * 3;

      // Blessing Aura
      if (snap.blessingActive) {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(heroX, heroY + 26, 36 + Math.sin(t * 8) * 4, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(heroX, heroY + 28, 26, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Flowing Cloak
      ctx.fillStyle = rank.cloakColor;
      ctx.beginPath();
      ctx.moveTo(heroX - 10, heroY - 12);
      ctx.lineTo(heroX - 32 - Math.sin(t * 5) * 4, heroY + 24);
      ctx.lineTo(heroX + 4, heroY + 22);
      ctx.closePath();
      ctx.fill();

      // Body / Armor
      ctx.fillStyle = snap.heroHurtAnim > 0.2 ? '#ef4444' : '#334155';
      ctx.beginPath();
      ctx.roundRect(heroX - 14, heroY - 14, 28, 36, 7);
      ctx.fill();
      ctx.strokeStyle = '#f0c45c';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Head
      ctx.fillStyle = '#f5d0a9';
      ctx.beginPath();
      ctx.arc(heroX, heroY - 25, 13, 0, Math.PI * 2);
      ctx.fill();

      // Hair / Crown
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.arc(heroX, heroY - 28, 13, Math.PI, Math.PI * 2);
      ctx.fill();

      if (rank.hasCrown) {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(heroX - 10, heroY - 35);
        ctx.lineTo(heroX - 8, heroY - 45);
        ctx.lineTo(heroX - 2, heroY - 38);
        ctx.lineTo(heroX, heroY - 47);
        ctx.lineTo(heroX + 2, heroY - 38);
        ctx.lineTo(heroX + 8, heroY - 45);
        ctx.lineTo(heroX + 10, heroY - 35);
        ctx.closePath();
        ctx.fill();
      }

      // Eyes
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(heroX + 2, heroY - 26, 3, 3.5);
      ctx.fillRect(heroX + 8, heroY - 26, 3, 3.5);

      // Sword (swings during attackAnim)
      ctx.save();
      ctx.translate(heroX + 14, heroY);
      const swingAngle = -0.6 + snap.heroAttackAnim * 1.75;
      ctx.rotate(swingAngle);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-3, -4, 6, 12);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-8, -6, 16, 4);
      const bladeGrad = ctx.createLinearGradient(0, -46, 0, -6);
      bladeGrad.addColorStop(0, '#fef08a');
      bladeGrad.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      ctx.moveTo(-4, -6);
      ctx.lineTo(-3, -42);
      ctx.lineTo(0, -50);
      ctx.lineTo(3, -42);
      ctx.lineTo(4, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 4. Enemy / Boss Sprite
      const scale = snap.enemyIsBoss ? 1.42 : 1.0;
      const enemyX = 468 - snap.enemyAttackAnim * 44 + snap.enemyHurtAnim * 14;
      const enemyY = 252 + Math.sin(t * 3.2 + 1.2) * 3.5;

      // Boss Aura
      if (snap.enemyIsBoss) {
        const bGrad = ctx.createRadialGradient(enemyX, enemyY, 10, enemyX, enemyY, 72);
        bGrad.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
        bGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(enemyX, enemyY, 72, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(enemyX, enemyY + 30, 30 * scale, 9 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(enemyX, enemyY);
      ctx.scale(scale, scale);

      const bodyColor = snap.enemyHurtAnim > 0.2 ? '#ffffff' : snap.enemyColor;

      if (snap.enemyType === 'slime') {
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.arc(0, 8, 26, Math.PI, 0);
        ctx.lineTo(26, 22);
        ctx.quadraticCurveTo(0, 30, -26, 22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = snap.enemyAccent;
        ctx.beginPath();
        ctx.ellipse(-9, -4, 7, 4, -0.4, 0, Math.PI * 2);
        ctx.fill();
        // Eyes
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-8, 6, 3.2, 0, Math.PI * 2);
        ctx.arc(4, 6, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (snap.enemyType === 'dragon') {
        // Wings
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.moveTo(8, -10);
        ctx.lineTo(44, -44 + Math.sin(t * 6) * 8);
        ctx.lineTo(36, 4);
        ctx.closePath();
        ctx.fill();
        // Body
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.ellipse(0, 2, 26, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        // Head & Horns
        ctx.beginPath();
        ctx.arc(-20, -14, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = snap.enemyAccent;
        ctx.beginPath();
        ctx.moveTo(-14, -26);
        ctx.lineTo(-4, -42);
        ctx.lineTo(-8, -22);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(-25, -16, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Humanoid / Golem / Goblin / Knight / Ent / Rat / Wolf stylized fantasy foe
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.roundRect(-20, -18, 40, 44, 12);
        ctx.fill();
        ctx.strokeStyle = snap.enemyAccent;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Horns / Ears / Crown
        ctx.fillStyle = snap.enemyAccent;
        ctx.beginPath();
        ctx.moveTo(-14, -18);
        ctx.lineTo(-22, -32);
        ctx.lineTo(-6, -18);
        ctx.moveTo(14, -18);
        ctx.lineTo(22, -32);
        ctx.lineTo(6, -18);
        ctx.fill();

        // Glowing Menacing Eyes
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(-8, -4, 3.8, 0, Math.PI * 2);
        ctx.arc(6, -4, 3.8, 0, Math.PI * 2);
        ctx.fill();

        // Weapon
        ctx.strokeStyle = snap.enemyAccent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-18, 4);
        ctx.lineTo(-36, -14);
        ctx.stroke();
      }
      ctx.restore();

      // Enemy Name Tag
      ctx.font = '800 12px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = snap.enemyIsBoss ? '#fde047' : '#f1f5f9';
      ctx.fillText(
        snap.enemyIsBoss ? `👑 BOSS · ${snap.enemyName}` : snap.enemyName,
        enemyX,
        enemyY - 38 * scale - 10
      );

      // 5. Skill & Hit VFX
      for (const fx of snap.vfx) {
        const p = 1 - fx.life / fx.maxLife; // 0 -> 1
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);

        if (fx.kind === 'slash') {
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = 7 * (1 - p);
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, 32 + p * 36, -Math.PI * 0.6, Math.PI * 0.45);
          ctx.stroke();
        } else if (fx.kind === 'meteor') {
          const mx = fx.x + (1 - p) * 90;
          const my = fx.y - (1 - p) * 180;
          const grad = ctx.createRadialGradient(mx, my, 4, mx, my, 46 + p * 35);
          grad.addColorStop(0, '#fef08a');
          grad.addColorStop(0.5, '#ef4444');
          grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(mx, my, 46 + p * 35, 0, Math.PI * 2);
          ctx.fill();
        } else if (fx.kind === 'blessing') {
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, 16 + p * 58, 0, Math.PI * 2);
          ctx.stroke();
        } else if (fx.kind === 'frenzy') {
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 5;
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI * 2 * i) / 6 + p * 2;
            ctx.beginPath();
            ctx.moveTo(fx.x + Math.cos(ang) * 12, fx.y + Math.sin(ang) * 12);
            ctx.lineTo(fx.x + Math.cos(ang) * (45 + p * 40), fx.y + Math.sin(ang) * (45 + p * 40));
            ctx.stroke();
          }
        } else if (fx.kind === 'hit') {
          ctx.fillStyle = fx.color;
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, 8 + p * 22, 0, Math.PI * 2);
          ctx.fill();
        } else if (fx.kind === 'coin') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(fx.x, fx.y - p * 38, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. Floating Damage & Gold Numbers
      for (const ft of snap.floatingTexts) {
        const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `900 ${ft.size}px "Noto Sans KR", sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [snapshotRef]);

  return <canvas ref={canvasRef} />;
};
