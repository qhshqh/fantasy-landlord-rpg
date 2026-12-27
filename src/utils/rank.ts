import { RANKS } from '../data/gameData';
import type { SaveState } from '../types/game';
import { formatNum } from './format';
import { stageLabel } from './rpg';

/** formatNum without idle zeros: 2.00만 reads as 2만. */
export const plainNum = (n: number): string => formatNum(n).replace(/\.0+(?=\D)|(\.\d*?[1-9])0+(?=\D)/, '$1');

type Standing = Pick<SaveState, 'bestProgress' | 'rentCollected'>;

/** The highest rank whose three conditions are all met. */
export function rankReached(s: Standing, atk: number): number {
  const missing = RANKS.findIndex((r) => atk < r.power || s.bestProgress < r.progress || s.rentCollected < r.rent);
  return missing === -1 ? RANKS.length - 1 : missing - 1;
}

export interface RankStep {
  label: string;
  now: string;
  need: string;
  ratio: number; // 0..1 of the way from the rank held to the next
}

/** What the next rank asks for; empty at the top. */
export function rankSteps(s: Standing & Pick<SaveState, 'rank'>, atk: number): RankStep[] {
  const next = RANKS[s.rank + 1];
  if (!next) return [];
  const from = RANKS[s.rank];
  // Power and rent multiply as the game goes on, so their bars run on a log scale
  const climb = (now: number, a: number, b: number) => (now >= b ? 1 : Math.max(0, Math.log(Math.max(1, now / Math.max(1, a))) / Math.log(b / Math.max(1, a))));
  return [
    { label: '전투력', now: formatNum(atk), need: plainNum(next.power), ratio: climb(atk, from.power, next.power) },
    {
      label: '스테이지',
      now: stageLabel(s.bestProgress),
      need: stageLabel(next.progress),
      ratio: Math.min(1, Math.max(0, (s.bestProgress - from.progress) / (next.progress - from.progress))),
    },
    { label: '월세 수납', now: `${formatNum(s.rentCollected)}G`, need: `${plainNum(next.rent)}G`, ratio: climb(s.rentCollected, from.rent, next.rent) },
  ];
}
