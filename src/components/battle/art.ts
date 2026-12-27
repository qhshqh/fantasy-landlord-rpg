import type { BattleSnapshot } from '../../types/game';
import type { Beat } from './motion';

/** A game snapshot plus the smooth clocks the picture runs on. */
export type Scene = Readonly<BattleSnapshot> & {
  hero: Beat;
  heroHurt: Beat;
  enemy: Beat;
  enemyHurt: Beat;
  allies: Beat[];
};
export type Ctx = CanvasRenderingContext2D;
export const ink = '#101324';
export const gold = '#ffcf65';
export const white = '#fff9e5';

// Only literal SVG paths belong here. Animate them with canvas transforms.
const paths = new Map<string, Path2D>();
export function draw(c: Ctx, d: string, fill: string, stroke = ink, width = 2) {
  let path = paths.get(d);
  if (!path) {
    path = new Path2D(d);
    paths.set(d, path);
  }
  if (fill) {
    c.fillStyle = fill;
    c.fill(path);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(path);
  }
}

export function oval(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, line = '', width = 2) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke();
  }
}

export function glow(c: Ctx, x: number, y: number, radius: number, color: string, opacity = .55) {
  const light = c.createRadialGradient(x,y,0,x,y,radius);
  light.addColorStop(0,color);
  light.addColorStop(1,'transparent');
  c.save();
  c.globalAlpha *= opacity;
  c.fillStyle = light;
  c.fillRect(x-radius,y-radius,radius*2,radius*2);
  c.restore();
}

export function label(c: Ctx, text: string, x: number, y: number, color: string, size: number) {
  c.textAlign = 'center';
  c.font = `900 ${Math.round(size * 1.08)}px "Noto Sans KR", sans-serif`;
  c.strokeStyle = ink;
  c.lineWidth = 5;
  c.lineJoin = 'round';
  c.strokeText(text,x,y);
  c.fillStyle = color;
  c.fillText(text,x,y);
}
