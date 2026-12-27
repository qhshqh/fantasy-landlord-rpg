import { ZONES } from '../data/gameData';
import { MONTHLY_DAILY_GEMS, MONTHLY_DAYS, MONTHLY_GEMS, MONTHLY_RENEW_DAYS, type GemPack, type Good } from '../data/shopData';
import type { ConsumableId, SaveState } from '../types/game';
import { dayKey } from './dungeon';
import { hasMonthlyPass } from './format';
import { isWorldCleared, worldPower } from './rpg';

/** The first purchase of each pack pays double. */
export function buyGems(s: SaveState, pack: GemPack): { state: SaveState; gems: number } {
  const first = !s.shop.gemPacksBought.includes(pack.id);
  const gems = (pack.gems + pack.bonus) * (first ? 2 : 1);
  const shop = first ? { ...s.shop, gemPacksBought: [...s.shop.gemPacksBought, pack.id] } : s.shop;
  return { state: { ...s, gems: s.gems + gems, shop }, gems };
}

const DAY_MS = 86_400_000;
export const monthlyDaysLeft = (s: SaveState, now: number): number => Math.max(0, Math.ceil((s.shop.monthlyUntil - now) / DAY_MS));
/** Thirty days from now, or on top of what is left. Null while more than a few days remain. */
export function buyMonthly(s: SaveState, now: number): SaveState | null {
  const active = hasMonthlyPass(s, now);
  if (monthlyDaysLeft(s, now) > MONTHLY_RENEW_DAYS) return null;
  return {
    ...s,
    gems: s.gems + MONTHLY_GEMS,
    autoSkill: true,
    shop: {
      ...s.shop,
      monthlyUntil: (active ? s.shop.monthlyUntil : now) + MONTHLY_DAYS * DAY_MS,
      // The first day is part of what comes at once; a renewal leaves today's gems to be claimed
      lastMonthlyGemDay: active ? s.shop.lastMonthlyGemDay : dayKey(now),
    },
  };
}
export const monthlyGemsReady = (s: SaveState, now: number): boolean => hasMonthlyPass(s, now) && s.shop.lastMonthlyGemDay !== dayKey(now);
export const claimMonthly = (s: SaveState, now: number): SaveState | null =>
  monthlyGemsReady(s, now) ? { ...s, gems: s.gems + MONTHLY_DAILY_GEMS, shop: { ...s.shop, lastMonthlyGemDay: dayKey(now) } } : null;

/** Worlds of this difficulty whose growth pass prize is waiting. */
export const passClaims = (s: SaveState, difficulty: number): number[] =>
  s.shop.growthPasses.includes(difficulty)
    ? ZONES.map((z) => worldPower(difficulty, z.id)).filter((w) => isWorldCleared(s, w) && !s.shop.growthClaimed.includes(w))
    : [];

export const goodsLeft = (s: SaveState, good: Good, now: number): number => {
  const { day, bought } = s.shop.daily;
  return Math.max(0, good.limit - (day === dayKey(now) ? (bought[good.id] ?? 0) : 0));
};

/** Null when it is sold out for today or too dear. */
export function buyGood(s: SaveState, good: Good, now: number): SaveState | null {
  if (goodsLeft(s, good, now) < 1 || s.gems < good.cost) return null;
  const day = dayKey(now);
  const bought = s.shop.daily.day === day ? s.shop.daily.bought : {};
  const consumables = { ...s.consumables };
  for (const [id, n] of Object.entries(good.items ?? {}) as [ConsumableId, number][]) consumables[id] += n;
  return {
    ...s,
    gems: s.gems - good.cost + (good.gems ?? 0),
    gateBoxes: s.gateBoxes + (good.boxes ?? 0),
    consumables,
    shop: { ...s.shop, daily: { day, bought: { ...bought, [good.id]: (bought[good.id] ?? 0) + 1 } } },
  };
}
