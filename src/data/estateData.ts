import type { BuildingId, ConsumableId, LeaseId, Rarity } from '../types/game';

/* ---------- Gate boxes ---------- */

export const START_BOXES = 5;
export const BOX_DROPS = { normal: 0.15, elite: 1, boss: 5 }; // boxes per kill; below 1 is a chance
/** Boxes opened in total to reach box level 1, 2, 3... */
export const BOX_LEVELS = [0, 10, 30, 70, 150, 300, 550, 900, 1400, 2000];
export const BOX_BASE_WEIGHTS: Record<Rarity, number> = { common: 64, rare: 28, epic: 7, legendary: 1 };
export const BOX_LEVEL_WEIGHTS: Record<Rarity, number> = { common: -6, rare: 2, epic: 3, legendary: 1 };
export const BOX_GOLD_CHANCE = 0.12;
export const BOX_GEM_CHANCE = 0.04;
export const BOX_GEMS_MAX = 3;
export const BOX_GOLD_SIZE = 8; // same scale as quest rewards
export const AUTO_BOX_SEC = 0.8;

/* ---------- Raids and the gate key dungeon ---------- */

export const RAID_MIN_BUILDINGS = 2;
export const RAID_GAP_SEC = 600; // every 10-15 minutes
export const RAID_GAP_RANDOM_SEC = 300;
export const RAID_AWAY_SEC = 1800;
export const RAID_RENT_MULT = 0.5;
export const RAID_PAYBACK = 3;
// The refund grows for an hour at most, so leaving a building occupied never beats winning it back
export const RAID_LOSS_MIN_SEC = 300;
export const RAID_LOSS_MAX_SEC = 3600;
export const RAID_GEMS = { min: 10, max: 25 };
export const SPECIAL_BOSSES = {
  raid: { title: '습격대장', hp: 12, atk: 1.5 },
  gate: { title: '균열의', hp: 25, atk: 1.8 },
  trial: { title: '승급 심사', hp: 100, atk: 2 },
};
export type SpecialFight = keyof typeof SPECIAL_BOSSES | 'dungeon';
export const GATE_BOXES = 10;
export const GATE_GEMS = 15;

/* ---------- City trends and lease policies ---------- */

export const TREND_MS = 30 * 60_000;
export const TREND_RENT_MULT = 3;
export interface TrendDef {
  name: string;
  desc: string;
  buildings: BuildingId[];
  harvestMult: number;
}
export const TRENDS: TrendDef[] = [
  { name: '헌터 야시장 개장', desc: '월세 3배', buildings: ['tavern', 'arcade', 'hotel'], harvestMult: 1 },
  { name: '게이트 폭주 경보', desc: '월세 3배 · 자원 생산 2배', buildings: ['forge', 'gatelab', 'arena'], harvestMult: 2 },
  { name: '황금 경매 시즌', desc: '월세 3배', buildings: ['bank', 'dock', 'skytower'], harvestMult: 1 },
  { name: '랜드마크 축제', desc: '월세 3배', buildings: ['spire', 'citadel', 'palace'], harvestMult: 1 },
];

export const LEASES: Record<LeaseId, { name: string; desc: string; rent: number; passive: number }> = {
  stable: { name: '안정 임대', desc: '월세 100% · 효과 100%', rent: 1, passive: 1 },
  greedy: { name: '공격적 세율', desc: '월세 135% · 효과 50%', rent: 1.35, passive: 0.5 },
  support: { name: '헌터 지원', desc: '월세 70% · 효과 150%', rent: 0.7, passive: 1.5 },
};

/* ---------- Building resources ---------- */

export const HARVEST_MAX_SEC = 8 * 3600;
export const CONSUMABLES: Record<ConsumableId, { name: string; icon: string; desc: string }> = {
  food: { name: '회복 도시락', icon: 'item-food', desc: '5분간 HP 회복 2배' },
  forgeStone: { name: '제련석', icon: 'item-stone', desc: '골드 없이 단조 +1' },
  highStone: { name: '상위 제련석', icon: 'item-highstone', desc: '골드 없이 단조 +3' },
  elixir: { name: '광폭 비약', icon: 'item-elixir', desc: '60초간 보스 피해 +50%' },
  goldTicket: { name: '황금 티켓', icon: 'item-ticket', desc: '월세 10분치 즉시 수령' },
  relicShard: { name: '아티팩트 파편', icon: 'item-shard', desc: '10개로 아티팩트 1회 소환' },
  gateKey: { name: '게이트 열쇠', icon: 'item-key', desc: '균열 보스에게 도전' },
  contract: { name: '계약 조각', icon: 'item-contract', desc: '10개로 길드원 영입·강화' },
};
/** What each building makes and how long one takes. */
export const PRODUCE: Record<BuildingId, { item: ConsumableId | 'gems'; minutes: number }> = {
  shanty: { item: 'food', minutes: 60 },
  tavern: { item: 'food', minutes: 60 },
  forge: { item: 'forgeStone', minutes: 60 },
  alchemy: { item: 'elixir', minutes: 60 },
  bank: { item: 'goldTicket', minutes: 60 },
  spire: { item: 'relicShard', minutes: 20 },
  citadel: { item: 'gems', minutes: 20 },
  dock: { item: 'gateKey', minutes: 240 },
  arcade: { item: 'contract', minutes: 120 },
  hotel: { item: 'contract', minutes: 120 },
  gatelab: { item: 'highStone', minutes: 120 },
  arena: { item: 'gateKey', minutes: 240 },
  skytower: { item: 'highStone', minutes: 120 },
  palace: { item: 'contract', minutes: 120 },
};
export const STONE_LEVELS = { forgeStone: 1, highStone: 3 };
export const SHARDS_PER_DRAW = 10;
export const PIECES_PER_CONTRACT = 10;
export const FOOD_SEC = 300;
export const ELIXIR_SEC = 60;
export const ELIXIR_BOSS_MULT = 1.5;
export const TICKET_SEC = 600;

/* ---------- Dispatch to rival districts ---------- */

export const DISPATCH_MAX = 3;
export const DISPATCH_MS = 2 * 3600_000;
export const RUSH_MS_PER_GEM = 180_000; // 40 gems for a whole trip, well above the 20 or so it can bring back
export const RARITY_POWER: Record<Rarity, number> = { common: 1, rare: 1.5, epic: 2.3, legendary: 3.5 };

export interface RivalLord {
  id: string;
  name: string;
  title: string;
  progress: number; // stages cleared since the start of the game
  power: number;
  points: number;
}
/** Strongest first. */
export const RIVAL_LORDS: RivalLord[] = [
  { id: 'r1', name: '황금황제 아우렐', title: '도시 황제', progress: 440, power: 18_000_000_000, points: 2900 },
  { id: 'r2', name: '적룡대공 카르마', title: '황금 대공', progress: 370, power: 2_500_000_000, points: 2500 },
  { id: 'r3', name: '흑요석 여왕 벨라', title: '황금 대공', progress: 305, power: 300_000_000, points: 2150 },
  { id: 'r4', name: '은행장 골드핑거', title: '황금 대공', progress: 250, power: 140_000_000, points: 1800 },
  { id: 'r5', name: '마탑주 세라핀', title: '변경 건물주', progress: 205, power: 28_000_000, points: 1500 },
  { id: 'r6', name: '드워프왕 바린', title: '변경 건물주', progress: 165, power: 5_000_000, points: 1200 },
  { id: 'r7', name: '숲의 건물주 리아', title: '변경 건물주', progress: 128, power: 900_000, points: 950 },
  { id: 'r8', name: '상단주 마르코', title: '상가 건물주', progress: 104, power: 260_000, points: 720 },
  { id: 'r9', name: '여우주모 하린', title: '상가 건물주', progress: 83, power: 90_000, points: 530 },
  { id: 'r10', name: '대장장이 브람', title: '펍 주인', progress: 62, power: 14_000, points: 360 },
  { id: 'r11', name: '고블린 팁스', title: '펍 주인', progress: 41, power: 3_200, points: 230 },
  { id: 'r12', name: '골목상인 피터', title: '골목 노점상', progress: 23, power: 900, points: 130 },
  { id: 'r13', name: '폐지왕 춘배', title: '골목 노점상', progress: 11, power: 120, points: 60 },
  { id: 'r14', name: '백수 톰', title: '무일푼 백수', progress: 3, power: 20, points: 20 },
];
