/** One fighter's rhythm: seconds since the last blow landed, seconds until the next, and blows so far. */
export interface Beat {
  since: number;
  next: number;
  count: number;
}
export const REST: Beat = { since: 9, next: 9, count: 0 };

/** Folds one game reading into a beat. `anim` jumps up when a blow lands; `next` is only refreshed 20 times a second. */
export function advance(b: Beat & { anim: number; raw: number }, anim: number, next: number, dt: number) {
  const landed = anim > b.anim + 0.02;
  return {
    since: landed ? 0 : b.since + dt,
    next: next === b.raw ? Math.max(0, b.next - dt) : next,
    count: b.count + (landed ? 1 : 0),
    anim,
    raw: next,
  };
}

export const easeOut = (u: number) => 1 - (1 - u) ** 3;
const clamp = (u: number) => Math.min(1, Math.max(0, u));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export interface Swing {
  phase: 'idle' | 'ready' | 'strike' | 'end';
  /** Where between home (0) and the target (1) the fighter is; a little below 0 while winding up. */
  travel: number;
  /** 0..1 through the arc of the blade while it cuts, else null. */
  cut: number | null;
}

/** Wind-up, dash, a held blow, follow-through, back home. The blow lands exactly when the game deals the damage. */
export function swingOf(b: Beat): Swing {
  const period = b.since + b.next;
  const ready = Math.min(0.26, period * 0.42);
  const dash = Math.min(0.08, period * 0.16);
  const hold = Math.min(0.08, period * 0.18);
  const end = Math.min(0.2, period * 0.3);
  const home = period < 0.6 ? 0.5 : 0; // quick fighters stay in reach between blows
  const settled = mix(0.85, home, easeOut(clamp((b.since - hold - end) / 0.24)));

  if (b.since < hold) return { phase: 'strike', travel: 1, cut: mix(0.45, 0.8, b.since / hold) };
  if (b.since < hold + end) {
    const u = (b.since - hold) / end;
    return { phase: 'end', travel: mix(1, 0.85, u), cut: u < 0.5 ? mix(0.8, 1, u * 2) : null };
  }
  if (b.next < dash) {
    const u = 1 - b.next / dash;
    return { phase: u > 0.55 ? 'strike' : 'ready', travel: mix(settled - 0.2, 1, u * u), cut: u * 0.45 };
  }
  if (b.next < ready) return { phase: 'ready', travel: settled - 0.2 * easeOut(clamp((ready - b.next) / (ready - dash))), cut: null };
  return { phase: 'idle', travel: settled, cut: null };
}

/** A struck body rocks back and springs to rest: 1 at the hit, then a few shrinking swings around 0. */
export const recoil = (since: number) => Math.exp(-9 * since) * Math.cos(20 * since);
