import { art } from '../../data/townData';
import { glow, oval, type Ctx, type Scene } from './art';
import { HORIZON, HORIZON_SHARE, type Camera } from './camera';
import { image } from './sprites';

const motes = ['#ffc486', '#d8ff8a', '#7dfff5', '#ff7a35', '#c77dff', '#ffe27a'];

/** Painted backdrop, a slow camera drift and drifting embers or fireflies in the zone's colour. */
export function background(c: Ctx, s: Scene, t: number, cam: Camera): void {
  const cover = () => c.fillRect(cam.x - 10, cam.y - 10, cam.w + 20, cam.h + 20);
  c.fillStyle = '#12131d';
  cover();
  const img = image(s.dungeon ? art.dungeon(s.dungeon) : art.zone(s.zoneId));
  if (img) {
    // 16 spare units hide the edges while the camera shakes
    const height = Math.max(448, cam.h + 32);
    const width = (img.width / img.height) * height;
    const left = cam.x + cam.w / 2 - width / 2 + Math.sin(t * 0.12) * 8;
    c.drawImage(img, left, HORIZON - HORIZON_SHARE * height, width, height);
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
    cover();
  }
}
