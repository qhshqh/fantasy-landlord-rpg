import { sfx } from '../utils/sound';

export type PlatformMode = 'web' | 'android';

const rawMode = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PLATFORM) || 'web';
export const PLATFORM_MODE: PlatformMode = rawMode === 'android' ? 'android' : 'web';
/** True for CrazyGames / Poki / web portals: cash IAP packs are hidden and replaced by rewarded ads / free progression. */
export const isWebPortal = PLATFORM_MODE === 'web';

interface CrazyGamesSDK {
  init?: () => Promise<void>;
  game?: {
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
    loadingStart?: () => void;
    loadingStop?: () => void;
  };
  ad?: {
    requestAd?: (
      type: 'midgame' | 'rewarded',
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      }
    ) => void;
  };
  data?: {
    getItem?: (key: string) => string | null;
    setItem?: (key: string, value: string) => void;
  };
}

interface PokiSDK {
  init?: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  commercialBreak?: () => Promise<void>;
  rewardedBreak?: () => Promise<boolean>;
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazyGamesSDK };
    PokiSDK?: PokiSDK;
  }
}

const getCG = (): CrazyGamesSDK | null => (typeof window !== 'undefined' ? window.CrazyGames?.SDK ?? null : null);
const getPoki = (): PokiSDK | null => (typeof window !== 'undefined' ? window.PokiSDK ?? null : null);

let initialized = false;
let gameplayActive = false;
let lastMidgameAt = 0;
const MIDGAME_COOLDOWN_MS = 5 * 60 * 1000;

export const safeStorage = {
  getItem(key: string): string | null {
    try {
      const cgVal = getCG()?.data?.getItem?.(key);
      if (typeof cgVal === 'string' && cgVal.length > 0) return cgVal;
    } catch {
      /* ignore CG data errors */
    }
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      getCG()?.data?.setItem?.(key, value);
    } catch {
      /* ignore CG data errors */
    }
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {
      /* incognito / sandboxed storage quota */
    }
  },
};

export async function initPlatform(): Promise<void> {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  try {
    await getCG()?.init?.();
  } catch {
    /* Running outside CrazyGames (local dev, Netlify, Poki, etc.) */
  }
  try {
    await getPoki()?.init?.();
    getPoki()?.gameLoadingFinished?.();
  } catch {
    /* Running outside Poki */
  }
}

export function gameplayStart(): void {
  if (gameplayActive) return;
  gameplayActive = true;
  try {
    getCG()?.game?.gameplayStart?.();
    getPoki()?.gameplayStart?.();
  } catch {
    /* ignore */
  }
}

export function gameplayStop(): void {
  if (!gameplayActive) return;
  gameplayActive = false;
  try {
    getCG()?.game?.gameplayStop?.();
    getPoki()?.gameplayStop?.();
  } catch {
    /* ignore */
  }
}

export function happytime(): void {
  try {
    getCG()?.game?.happytime?.();
  } catch {
    /* ignore */
  }
}

/**
 * Plays a rewarded video ad via CrazyGames SDK v3 or Poki SDK.
 * Automatically mutes SFX and pauses gameplay hooks during the ad.
 * Falls back cleanly in local dev / CrazyGames Basic Launch (where ads are disabled by portal).
 */
export function requestRewardedAd(skipAd = false): Promise<boolean> {
  if (skipAd) return Promise.resolve(true);

  const cg = getCG();
  const poki = getPoki();
  const beforeAd = () => {
    gameplayStop();
    sfx.sleep(true);
  };
  const afterAd = () => {
    sfx.sleep(false);
    gameplayStart();
  };

  if (cg?.ad?.requestAd) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        afterAd();
        resolve(ok);
      };
      try {
        cg.ad!.requestAd!('rewarded', {
          adStarted: beforeAd,
          adFinished: () => done(true),
          adError: (err) => {
            // In Basic Launch / local dev / adblock, CrazyGames returns 'adblock' or 'unfilled' / 'disabled'.
            // Keep game playable per portal guidelines: grant fallback reward only outside live adblock denial.
            const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
            done(code === 'unfilled' || code === 'other' || code === '');
          },
        });
      } catch {
        done(true);
      }
    });
  }

  if (poki?.rewardedBreak) {
    beforeAd();
    return poki
      .rewardedBreak()
      .then((granted) => {
        afterAd();
        return Boolean(granted);
      })
      .catch(() => {
        afterAd();
        return true;
      });
  }

  // Local / preview / Basic Launch fallback (short visual delay)
  return new Promise((resolve) => {
    setTimeout(() => resolve(true), 600);
  });
}

/**
 * Optional non-intrusive midgame ad (max once every 5 minutes, e.g. after boss victory).
 */
export function requestMidgameAd(skipAd = false): Promise<void> {
  if (skipAd || Date.now() - lastMidgameAt < MIDGAME_COOLDOWN_MS) return Promise.resolve();
  const cg = getCG();
  const poki = getPoki();
  if (!cg?.ad?.requestAd && !poki?.commercialBreak) return Promise.resolve();

  lastMidgameAt = Date.now();
  const beforeAd = () => {
    gameplayStop();
    sfx.sleep(true);
  };
  const afterAd = () => {
    sfx.sleep(false);
    gameplayStart();
  };

  if (cg?.ad?.requestAd) {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        afterAd();
        resolve();
      };
      try {
        cg.ad!.requestAd!('midgame', {
          adStarted: beforeAd,
          adFinished: done,
          adError: done,
        });
      } catch {
        done();
      }
    });
  }

  if (poki?.commercialBreak) {
    beforeAd();
    return poki
      .commercialBreak()
      .then(afterAd)
      .catch(afterAd);
  }
  return Promise.resolve();
}
