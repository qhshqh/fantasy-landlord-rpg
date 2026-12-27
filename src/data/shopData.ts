import type { BmPackId, ConsumableId } from '../types/game';
import { ZONES_PER_DIFFICULTY } from './rpgData';

export interface GemPack {
  id: number;
  name: string;
  won: number;
  gems: number;
  bonus: number;
}

/**
 * The usual price steps of Korean app stores; MapleStory Idle's packs (about $1.09 to $109, seen 2026-12) were the reference.
 * About 15 won a gem, and bigger packs add a bonus of up to 15%.
 * The first purchase of each pack pays double.
 * A ten-draw of artifacts (90 gems) comes to about 1,350 won in the smallest pack.
 */
export const GEM_PACKS: GemPack[] = [
  { id: 1, name: '다이아 한 줌', won: 1200, gems: 80, bonus: 0 },
  { id: 2, name: '다이아 꾸러미', won: 5900, gems: 390, bonus: 20 },
  { id: 3, name: '다이아 주머니', won: 12000, gems: 800, bonus: 60 },
  { id: 4, name: '다이아 상자', won: 29000, gems: 1950, bonus: 200 },
  { id: 5, name: '다이아 보물함', won: 59000, gems: 3900, bonus: 520 },
  { id: 6, name: '다이아 금고', won: 119000, gems: 7900, bonus: 1200 },
];

/** Things sold for gems, a few times a day each. */
export interface Good {
  id: string;
  name: string;
  desc: string;
  icon: string;
  cost: number;
  limit: number; // a day
  gems?: number;
  boxes?: number;
  items?: Partial<Record<ConsumableId, number>>;
}
export const DAILY_GIFT: Good = { id: 'gift', name: '오늘의 선물', desc: '다이아 10 · 전리품 상자 5개', icon: 'goods-gift', cost: 0, limit: 1, gems: 10, boxes: 5 };
export const GOODS: Good[] = [
  { id: 'boxes', name: '전리품 상자 ×10', desc: '장비·골드·다이아가 나오는 상자', icon: 'ui-box', cost: 20, limit: 5, boxes: 10 },
  { id: 'stone', name: '제련석 ×3', desc: '골드 없이 단조 +1', icon: 'item-stone', cost: 15, limit: 3, items: { forgeStone: 3 } },
  { id: 'highStone', name: '상위 제련석 ×1', desc: '골드 없이 단조 +3', icon: 'item-highstone', cost: 15, limit: 3, items: { highStone: 1 } },
  { id: 'gateKey', name: '게이트 열쇠 ×1', desc: '균열 보스에게 도전', icon: 'item-key', cost: 40, limit: 1, items: { gateKey: 1 } },
  { id: 'elixir', name: '광폭 비약 ×3', desc: '60초간 보스 피해 +50%', icon: 'item-elixir', cost: 10, limit: 3, items: { elixir: 3 } },
  { id: 'food', name: '회복 도시락 ×3', desc: '5분간 HP 회복 2배', icon: 'item-food', cost: 5, limit: 3, items: { food: 3 } },
];

export const MONTHLY_DAYS = 30;
export const MONTHLY_RENEW_DAYS = 5; // it can be bought again this long before it runs out
export const MONTHLY_GEMS = 120;
export const MONTHLY_DAILY_GEMS = 30;

export const PACKS: { id: BmPackId; name: string; won: number; color: string; perks: string[] }[] = [
  { id: 'monthlyPass', name: '건물주 편의 정액권', won: 5900, color: '#6ee7b7', perks: ['모든 던전 매일 입장 +1회', '자동 스킬 · 상자 자동 개봉', `즉시 다이아 +${MONTHLY_GEMS}, 매일 +${MONTHLY_DAILY_GEMS}`, '월세 +10% · 경험치 +15%'] },
  { id: 'starterPack', name: '초보 건물주 스타터 팩', won: 2900, color: '#fdba74', perks: ['다이아 +300', '초기 자금 지원', '영구 공격력 +20%'] },
  { id: 'adFree', name: '광고 제거 영구 패스', won: 6900, color: '#fde047', perks: ['모든 광고 보상 바로 받기', '영구 월세 +15%', '다이아 +100'] },
];

/** One growth pass for each difficulty; `gems` come at once and `mult` scales the prizes along the way. */
export const GROWTH_PASSES = [
  { won: 5900, gems: 150, mult: 1, tint: '#a7f3b5' },
  { won: 9900, gems: 250, mult: 1.7, tint: '#a5d8ff' },
  { won: 14900, gems: 350, mult: 2.4, tint: '#ffc59b' },
  { won: 19900, gems: 450, mult: 3.2, tint: '#dcbcff' },
];

/** What a growth pass pays for beating the boss of a world. */
export const growthGems = (world: number): number =>
  Math.round((60 + (world % ZONES_PER_DIFFICULTY) * 25) * GROWTH_PASSES[Math.floor(world / ZONES_PER_DIFFICULTY)].mult);
