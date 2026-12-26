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

const tinted = new Map<string, HTMLCanvasElement>();

/** Solid-colour silhouette of a sprite, used for hit flashes and auras. */
export function silhouette(url: string, color: string): HTMLCanvasElement | null {
  const key = url + color;
  const known = tinted.get(key);
  if (known) return known;
  const img = image(url);
  if (!img) return null;
  const shape = document.createElement('canvas');
  shape.width = img.naturalWidth;
  shape.height = img.naturalHeight;
  const c = shape.getContext('2d')!;
  c.drawImage(img, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, shape.width, shape.height);
  tinted.set(key, shape);
  return shape;
}

/** Draws a sprite standing on the origin, `height` canvas units tall. */
export function stand(c: Ctx, url: string, height: number, tint?: string): void {
  const img = tint ? silhouette(url, tint) : image(url);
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

/** Glowing outline: the silhouette drawn slightly larger behind the sprite. */
export function aura(c: Ctx, url: string, height: number, color: string = gold, opacity = 0.5): void {
  c.save();
  c.globalAlpha *= opacity;
  c.globalCompositeOperation = 'lighter';
  c.translate(0, height * 0.035);
  stand(c, url, height * 1.07, color);
  c.restore();
}
