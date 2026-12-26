/** The part of the battle world on screen, in world units. */
export interface Camera {
  x: number;
  y: number;
  w: number;
  h: number;
  tall: boolean;
}

/** Where the ground starts, in the world and as a share of the painted backdrop's height. */
export const HORIZON = 254;
export const HORIZON_SHARE = 0.585;

/** Wide frames see the whole 640-unit stage; phone frames zoom in and gain sky and foreground. */
export function cameraFor(aspect: number): Camera {
  const tall = aspect < 1.25;
  const w = tall ? 450 : 640;
  const h = w / aspect;
  const x = tall ? 100 : 0;
  // Wide frames keep their old crop, which trims the bare foreground
  const y = h <= 432 ? 0 : HORIZON - HORIZON_SHARE * h;
  return { x, y, w, h, tall };
}

/** Eases a shown value towards its target: quick to rise, softer to settle, the same at any frame rate. */
export const follow = (shown: number, target: number, dt: number): number =>
  shown + (target - shown) * (1 - Math.exp(-dt * (target > shown ? 34 : 13)));
