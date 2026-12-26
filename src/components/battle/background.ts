import { art } from '../../data/townData';
import { glow, oval, type Ctx, type Scene } from './art';
import { image } from './sprites';

const motes = ['#ffc486', '#d8ff8a', '#7dfff5', '#ff7a35', '#c77dff', '#ffe27a'];

/** Painted backdrop, a slow camera drift and drifting embers or fireflies in the zone's colour. */
export function background(c: Ctx, s: Scene, t: number): void {
  c.fillStyle = '#12131d';
  c.fillRect(-10, -10, 660, 390);
  const img = image(art.zone(s.zoneId));
  if (img) {
    const width = 672;
    c.drawImage(img, -16 + Math.sin(t * 0.12) * 8, -8, width, (img.height / img.width) * width);
  }
  for (let i = 0; i < 22; i++) {
    const rise = (t * (7 + (i % 5) * 3) + i * 47) % 330;
    const x = ((i * 97) % 640) + Math.sin(t * 0.8 + i) * 14;
    const y = 330 - rise;
    c.save();
    c.globalAlpha = Math.sin((rise / 330) * Math.PI) * 0.8;
    oval(c, x, y, 1.3 + (i % 3) * 0.6, 1.3 + (i % 3) * 0.6, motes[s.zoneId]);
    if (i % 4 === 0) glow(c, x, y, 13, motes[s.zoneId], 0.5);
    c.restore();
  }
  if (s.difficulty > 0) {
    c.fillStyle = `rgba(120,0,40,${Math.min(0.32, 0.1 + s.difficulty * 0.05)})`;
    c.fillRect(-10, -10, 660, 390);
  }
}
