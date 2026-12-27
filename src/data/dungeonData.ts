import type { ConsumableId, DungeonId, MonsterDef } from '../types/game';

export const DUNGEON_ENTRIES = 2; // per dungeon and day, spent on winning
export const PASS_ENTRIES = 1; // more of them with the monthly pass
export const EXTRA_ENTRIES = 1; // more that gems can buy, per dungeon and day
export const EXTRA_ENTRY_GEMS = 15;
export const DUNGEON_WAVES = 4; // three guards, then the boss
export const FLOOR_STAGES = 10; // each floor is as strong as this many more stages of the main hunt
export const SKIP_SHARE = 0.85; // floors below this share of the player's own progress are skipped
export const FIRST_CLEAR_GEMS = 3;
export const DUNGEON_BOSS = { hp: 10, atk: 1.4 };
export const DUNGEON_GUARD_HP = 1.5;
export const GOLD_RENT_SEC = 900; // the vault never pays less than this much rent

export interface DungeonDef {
  id: DungeonId;
  name: string;
  desc: string;
  icon: string;
  unlockWorld: number; // zones opened since the start of the game
  guardZone: number; // whose monsters stand guard
  boss: MonsterDef;
  /** What one win on a floor pays. Sizes use the scale of quest rewards. */
  reward: (floor: number) => { goldSize?: number; xpSize?: number; items?: Partial<Record<ConsumableId, number>> };
}

export const DUNGEONS: DungeonDef[] = [
  {
    id: 'vault',
    name: '황금 금고',
    desc: '게이트에 삼켜진 은행 금고. 골드가 쏟아집니다.',
    icon: 'ui-gold',
    unlockWorld: 0,
    guardZone: 1,
    boss: { name: '금고지기 볼트', type: 'golem', color: '#a16207', accent: '#fde047', isBoss: true, weak: 'golden_slash' },
    reward: (floor) => ({ goldSize: 30 + floor }),
  },
  {
    id: 'training',
    name: '헌터 훈련장',
    desc: '전투 교관과 겨루며 경험치를 쌓습니다.',
    icon: 'item-xp',
    unlockWorld: 1,
    guardZone: 0,
    boss: { name: '훈련교관 제로', type: 'knight', color: '#cbd5e1', accent: '#22d3ee', isBoss: true, weak: 'allied_frenzy' },
    reward: (floor) => ({ xpSize: 15 + floor * 0.3 }),
  },
  {
    id: 'quarry',
    name: '제련석 광산',
    desc: '골드 없이 장비를 단조하는 제련석이 나옵니다.',
    icon: 'item-stone',
    unlockWorld: 2,
    guardZone: 3,
    boss: { name: '원석거인 그라드', type: 'golem', color: '#475569', accent: '#38bdf8', isBoss: true, weak: 'crimson_meteor' },
    reward: (floor) => ({ items: { forgeStone: 3 + Math.floor(floor / 5), highStone: Math.floor(floor / 8) } }),
  },
  {
    id: 'ruins',
    name: '아티팩트 유적',
    desc: '지하철역 아래 유적에서 아티팩트 파편을 캡니다.',
    icon: 'item-shard',
    unlockWorld: 3,
    guardZone: 2,
    boss: { name: '유물지기 아누', type: 'golem', color: '#b08d57', accent: '#5eead4', isBoss: true, weak: 'crimson_meteor' },
    reward: (floor) => ({ items: { relicShard: 8 + Math.floor(floor / 2) } }),
  },
  {
    id: 'barracks',
    name: '용병 요새',
    desc: '용병대장을 꺾고 길드원 계약 조각을 얻습니다.',
    icon: 'item-contract',
    unlockWorld: 4,
    guardZone: 4,
    boss: { name: '용병대장 타우로스', type: 'knight', color: '#7f1d1d', accent: '#fbbf24', isBoss: true, weak: 'golden_slash' },
    reward: (floor) => ({ items: { contract: 3 + Math.floor(floor / 6) } }),
  },
];
