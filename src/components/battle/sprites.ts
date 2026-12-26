import { gold, type Ctx } from './art';

const images = new Map<string, HTMLImageElement>();

/** Loads once and keeps the image, so switching between town and battle never flickers. */
export function image(url: string): HTMLImageElement | null {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    images.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** A picture by url, or one already painted. */
export type Sprite = string | HTMLCanvasElement;
const painted = new WeakMap<object, Map<string, HTMLCanvasElement>>();

/** Paints a variant of a picture once and keeps it for as long as the picture lives. */
function variant(img: HTMLImageElement | HTMLCanvasElement, key: string, width: number, height: number, paint: (c: Ctx) => void) {
  const known = painted.get(img) ?? new Map<string, HTMLCanvasElement>();
  painted.set(img, known);
  let canvas = known.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d')!);
    known.set(key, canvas);
  }
  return canvas;
}

const picture = (sprite: Sprite) => (typeof sprite === 'string' ? image(sprite) : sprite);

/** Solid-colour silhouette of a sprite, used for hit flashes and auras. */
export function silhouette(sprite: Sprite, color: string): HTMLCanvasElement | null {
  const img = picture(sprite);
  if (!img) return null;
  return variant(img, color, img.width, img.height, (c) => {
    c.drawImage(img, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, img.width, img.height);
  });
}

/** Draws a sprite standing on the origin, `height` canvas units tall. */
export function stand(c: Ctx, sprite: Sprite, height: number, tint?: string): void {
  const img = tint ? silhouette(sprite, tint) : picture(sprite);
  if (!img) return;
  const width = (img.width / img.height) * height;
  c.drawImage(img, -width / 2, -height, width, height);
}

export function shadow(c: Ctx, rx: number): void {
  const soft = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  soft.addColorStop(0, 'rgba(5,5,15,.62)');
  soft.addColorStop(1, 'transparent');
  c.save();
  c.scale(1, 0.22);
  c.fillStyle = soft;
  c.fillRect(-rx, -rx, rx * 2, rx * 2);
  c.restore();
}

/** Soft light around the sprite's outline. Blurred once at half size, since blurring every frame is slow on phones. */
export function aura(c: Ctx, sprite: Sprite, height: number, color: string = gold, opacity = 0.5): void {
  const img = picture(sprite);
  if (!img) return;
  const [w, h] = [img.width / 2, img.height / 2];
  const pad = h * 0.1;
  const halo = variant(img, `halo ${color}`, w + pad * 2, h + pad * 2, (p) => {
    p.shadowColor = color;
    p.shadowBlur = pad * 0.8;
    p.drawImage(img, pad, pad, w, h);
    p.drawImage(img, pad, pad, w, h);
  });
  const k = height / h;
  c.save();
  c.globalAlpha *= Math.min(1, opacity * 1.8);
  c.drawImage(halo, -(w / 2 + pad) * k, -(h + pad) * k, halo.width * k, halo.height * k);
  c.restore();
}
