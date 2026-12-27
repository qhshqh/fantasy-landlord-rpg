import { sfx } from '../utils/sound';

export type PlatformMode = 'web' | 'android';

const rawMode = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PLATFORM) || 'web';
export const PLATFORM_MODE: PlatformMode = rawMode === 'android' ? 'android' : 'web';
/** True for CrazyGames / Poki / web portals: cash IAP packs are hidden and replaced by rewarded ads / free progression. */
export const isWebPortal = PLATFORM_MODE === 'web';

interface CrazyGamesSDK {
  environment?: 'crazygames' | 'local' | 'disabled';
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

let initPromise: Promise<void> | null = null;
let cgReady = false;
let pokiReady = false;
let gameplayActive = false;
let lastMidgameAt = 0;
const MIDGAME_COOLDOWN_MS = 5 * 60 * 1000;

/** Wait briefly for external CrazyGames SDK script if it is still loading. */
async function waitForCG(maxWaitMs = 2500): Promise<CrazyGamesSDK | null> {
  const existing = getCG();
  if (existing) return existing;
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    await new Promise((r) => setTimeout(r, 50));
    const found = getCG();
    if (found) return found;
  }
  return null;
}

/**
 * Sandboxed-safe localStorage wrapper.
 * CrazyGames Automatic Progress Save syncs localStorage automatically without needing SDK.data before init().
 */
export const safeStorage = {
  getItem(key: string): string | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {
      /* incognito / sandboxed storage quota */
    }
  },
};

export function initPlatform(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const cg = await waitForCG();
      if (cg?.init) {
        await cg.init();
        cgReady = true;
        // Signal loading lifecycle so CrazyGames QA records Load size & Load time accurately
        try {
          cg.game?.loadingStart?.();
          cg.game?.loadingStop?.();
          if (gameplayActive) cg.game?.gameplayStart?.();
        } catch {
          /* ignore lifecycle hook errors outside CG host */
        }
      }
    } catch {
      /* Running outside CrazyGames (local dev, Netlify, Poki, etc.) */
    }

    try {
      const poki = getPoki();
      if (poki?.init) {
        await poki.init();
        pokiReady = true;
        poki.gameLoadingFinished?.();
        if (gameplayActive) poki.gameplayStart?.();
      }
    } catch {
      /* Running outside Poki */
    }
  })();

  return initPromise;
}

export function gameplayStart(): void {
  if (gameplayActive) return;
  gameplayActive = true;
  try {
    if (cgReady) getCG()?.game?.gameplayStart?.();
    if (pokiReady) getPoki()?.gameplayStart?.();
  } catch {
    /* ignore */
  }
}

export function gameplayStop(): void {
  if (!gameplayActive) return;
  gameplayActive = false;
  try {
    if (cgReady) getCG()?.game?.gameplayStop?.();
    if (pokiReady) getPoki()?.gameplayStop?.();
  } catch {
    /* ignore */
  }
}

export function happytime(): void {
  try {
    if (cgReady) getCG()?.game?.happytime?.();
  } catch {
    /* ignore */
  }
}

/**
 * Plays a rewarded video ad via CrazyGames SDK v3 or Poki SDK.
 * Automatically mutes SFX and pauses gameplay hooks during the ad.
 * Handles CrazyGames Basic Launch (`adsDisabled` / `disabled` environment) gracefully so buttons never stall.
 */
export async function requestRewardedAd(skipAd = false): Promise<boolean> {
  if (skipAd) return true;
  if (initPromise) await initPromise;

  const cg = cgReady ? getCG() : null;
  const poki = pokiReady ? getPoki() : null;
  const beforeAd = () => {
    gameplayStop();
    sfx.sleep(true);
  };
  const afterAd = () => {
    sfx.sleep(false);
    gameplayStart();
  };

  if (cg?.ad?.requestAd && cg.environment !== 'disabled') {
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
            // In Basic Launch / local dev / unfilled inventory, grant reward so buttons remain functional.
            const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
            done(code !== 'adblock');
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
export async function requestMidgameAd(skipAd = false): Promise<void> {
  if (skipAd || Date.now() - lastMidgameAt < MIDGAME_COOLDOWN_MS) return;
  if (initPromise) await initPromise;

  const cg = cgReady ? getCG() : null;
  const poki = pokiReady ? getPoki() : null;
  if ((!cg?.ad?.requestAd || cg.environment === 'disabled') && !poki?.commercialBreak) return;

  lastMidgameAt = Date.now();
  const beforeAd = () => {
    gameplayStop();
    sfx.sleep(true);
  };
  const afterAd = () => {
    sfx.sleep(false);
    gameplayStart();
  };

  if (cg?.ad?.requestAd && cg.environment !== 'disabled') {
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
}
