import type { WeaponKind } from './heroRig';
import type {
  ClassDef,
  ClassId,
  ElitePrefix,
  EquipSlot,
  Goal,
  HeroStat,
  LegendPower,
  MonsterDef,
  NpcBonus,
  QuestDef,
  Rarity,
  RelicId,
} from '../types/game';

export const CLASS_LEVELS = [10, 25, 40, 70, 100]; // hero level for picking a class, then for each promotion trial
export const CLASS_TIER_MULT = [1, 1.8, 2.6, 3.4, 4.2];
export const CLASS_CHANGE_GEMS = 30;
export const STAT_RESET_GEMS = 10;
export const CHEST_GEMS = 25;
export const STAT_POINTS_PER_LEVEL = 3;
export const MAX_SKILL_LEVEL = 20;
export const SKILL_DMG_PER_LEVEL = 0.12;
export const INVENTORY_MAX = 40;
export const PARTY_MAX = 3;
export const OFFLINE_MAX_SEC = 8 * 3600;
export const CODEX_STEPS = [10, 50, 200];
export const ZONES_PER_DIFFICULTY = 6;

export const DIFFICULTY_NAMES = ['쉬움', '보통', '어려움', '악몽'];
export const difficultyName = (d: number) =>
  DIFFICULTY_NAMES[d] ?? `악몽+${d - DIFFICULTY_NAMES.length + 1}`;

export const HERO_STATS: Record<HeroStat, { name: string; color: string; desc: string; bonus: NpcBonus }> = {
  str: { name: '힘', color: '#fb7185', desc: '공격력 +1.5%', bonus: { atkPct: 1.5 } },
  vit: { name: '체력', color: '#4ade80', desc: '최대 HP +2%, HP 회복 +1', bonus: { hpPct: 2, hpRegen: 1 } },
  agi: { name: '민첩', color: '#38bdf8', desc: '공격속도 +0.6%, 치명타율 +0.05%', bonus: { atkSpeedPct: 0.6, critRate: 0.05 } },
  int: { name: '지능', color: '#c084fc', desc: '스킬 피해 +2.2%', bonus: { skillDmgPct: 2.2 } },
  luk: { name: '행운', color: '#facc15', desc: '골드 +1.5%, 장비 드롭 +1%, 치명타 피해 +1%', bonus: { goldGainPct: 1.5, dropPct: 1, critDmg: 1 } },
};

export const CLASSES: Record<ClassId, ClassDef> = {
  knight: {
    id: 'knight',
    tierNames: ['기사', '성기사', '왕국의 수호신', '여명의 군주', '천상의 검성'],
    desc: '최대 HP +40%, HP 회복 +10',
    bonus: { hpPct: 40, hpRegen: 10 },
    cooldownPct: 0,
    ultName: '성검 강림',
    ultDesc: '공격력 750% 피해 + HP 30% 회복',
    color: '#60a5fa',
  },
  berserker: {
    id: 'berserker',
    tierNames: ['광전사', '피의 군주', '전쟁의 화신', '붉은 재앙', '종말의 투신'],
    desc: '공격력 +20%, 치명타 피해 +30%',
    bonus: { atkPct: 20, critDmg: 30 },
    cooldownPct: 0,
    ultName: '피의 난무',
    ultDesc: '공격력 170% 피해를 6번 연속으로',
    color: '#ef4444',
  },
  mage: {
    id: 'mage',
    tierNames: ['마법사', '대마도사', '별을 읽는 현자', '차원의 지배자', '영원의 대현자'],
    desc: '스킬 피해 +35%, 재사용 대기시간 -8%',
    bonus: { skillDmgPct: 35 },
    cooldownPct: 8,
    ultName: '아케인 폭풍',
    ultDesc: '공격력 900% 마법 피해 + 화상',
    color: '#a855f7',
  },
  shadow: {
    id: 'shadow',
    tierNames: ['도적', '그림자 암살자', '황금의 지배자', '밤의 제왕', '심연의 군주'],
    desc: '골드 +30%, 공격속도 +12%, 장비 드롭 +20%',
    bonus: { goldGainPct: 30, atkSpeedPct: 12, dropPct: 20 },
    cooldownPct: 0,
    ultName: '황금 암살',
    ultDesc: '반드시 치명타로 공격력 450% 피해 + 적이 가진 골드 3배 강탈',
    color: '#facc15',
  },
};

/**
 * Who judges the promotion to class tier 1..4. Each is set at a fixed stage (its stageProgress),
 * so a hero who cannot win yet only has to grow.
 */
export const TRIALS: { boss: MonsterDef; progress: number }[] = [
  { boss: { name: '강철의 심사관', type: 'knight', color: '#3b82f6', accent: '#bfdbfe', isBoss: true, weak: 'crimson_meteor' }, progress: 75 },
  { boss: { name: '선혈의 재판관', type: 'knight', color: '#b91c1c', accent: '#fca5a5', isBoss: true, weak: 'golden_slash' }, progress: 150 },
  { boss: { name: '차원의 문지기', type: 'golem', color: '#0e7490', accent: '#67e8f9', isBoss: true, weak: 'allied_frenzy' }, progress: 360 },
  { boss: { name: '왕좌의 수호자', type: 'knight', color: '#ca8a04', accent: '#fef08a', isBoss: true, weak: 'crimson_meteor' }, progress: 760 },
];

export const RELIC_DRAW_GEMS = 10;
export const RELIC_DRAW10_GEMS = 90;
export const LIMITED_DRAW_GEMS = 12;
export const LIMITED_DRAW10_GEMS = 110;
/** How many times likelier the picked legendary gets in the limited summon. */
export const WISH_MULT = 3;
export const relicDrawCost = (count: 1 | 10, limited: boolean): number =>
  limited ? (count === 10 ? LIMITED_DRAW10_GEMS : LIMITED_DRAW_GEMS) : count === 10 ? RELIC_DRAW10_GEMS : RELIC_DRAW_GEMS;
export const RELIC_RARITY_WEIGHTS: Record<Rarity, number> = {
  common: 52,
  rare: 30,
  epic: 14,
  legendary: 4,
};

export interface RelicDef {
  name: string;
  rarity: Rarity;
  icon: string;
  desc: string;
  bonus: NpcBonus;
  max: number;
}

export const RELICS: Record<RelicId, RelicDef> = {
  // Common
  seal: { name: '건물주 인감도장', rarity: 'common', icon: 'relic-seal', desc: '공격력 +3%', bonus: { atkPct: 3 }, max: 50 },
  grail: { name: '생명의 텀블러', rarity: 'common', icon: 'relic-grail', desc: '최대 HP +3%', bonus: { hpPct: 3 }, max: 50 },
  apple: { name: '황금 회로 사과', rarity: 'common', icon: 'relic-apple', desc: '골드 획득 +4%', bonus: { goldGainPct: 4 }, max: 50 },
  ledger: { name: '황금 태블릿 장부', rarity: 'common', icon: 'relic-ledger', desc: '전체 월세 +4%', bonus: { globalRentPct: 4 }, max: 50 },
  fruit: { name: '세계수의 열매', rarity: 'common', icon: 'relic-fruit', desc: '초당 HP 회복 +3', bonus: { hpRegen: 3 }, max: 50 },
  record: { name: '이계 상인의 장부', rarity: 'common', icon: 'relic-record', desc: '골드 획득 +3%', bonus: { goldGainPct: 3 }, max: 50 },
  lighter: { name: '화룡의 라이터', rarity: 'common', icon: 'relic-lighter', desc: '치명타 피해 +3%', bonus: { critDmg: 3 }, max: 50 },
  coin: { name: '쌍두룡 금화', rarity: 'common', icon: 'relic-coin', desc: '장비 드롭 +1.5%', bonus: { dropPct: 1.5 }, max: 30 },
  lantern: { name: '심연 탐사등', rarity: 'common', icon: 'relic-lantern', desc: '경험치 +3%', bonus: { xpPct: 3 }, max: 50 },
  // Rare
  fang: { name: '용사냥꾼의 군번줄', rarity: 'rare', icon: 'relic-fang', desc: '보스 피해 +4%', bonus: { bossDmgPct: 4 }, max: 50 },
  tome: { name: '각성자 지침서', rarity: 'rare', icon: 'relic-tome', desc: '경험치 +4%', bonus: { xpPct: 4 }, max: 50 },
  rabbit: { name: '행운의 토끼발 키링', rarity: 'rare', icon: 'relic-rabbit', desc: '장비 드롭 +2.5%', bonus: { dropPct: 2.5 }, max: 30 },
  whetstone: { name: '룬 연마석', rarity: 'rare', icon: 'relic-whetstone', desc: '치명타 피해 +5%', bonus: { critDmg: 5 }, max: 50 },
  goblet: { name: '균열의 성배', rarity: 'rare', icon: 'relic-goblet', desc: '최대 HP +4%', bonus: { hpPct: 4 }, max: 50 },
  charm: { name: '이계의 토끼발', rarity: 'rare', icon: 'relic-charm', desc: '치명타율 +0.2%', bonus: { critRate: 0.2 }, max: 30 },
  gauntlet: { name: '코어 건틀릿', rarity: 'rare', icon: 'relic-gauntlet', desc: '공격력 +4%', bonus: { atkPct: 4 }, max: 50 },
  deed: { name: '황금 등기권리증', rarity: 'rare', icon: 'relic-deed', desc: '전체 월세 +5%', bonus: { globalRentPct: 5 }, max: 50 },
  mask: { name: '무음의 가면', rarity: 'rare', icon: 'relic-mask', desc: '공격속도 +1.5%', bonus: { atkSpeedPct: 1.5 }, max: 30 },
  // Epic
  hourglass: { name: '시간의 손목시계', rarity: 'epic', icon: 'relic-hourglass', desc: '재사용 대기시간 -1%', bonus: {}, max: 25 },
  feather: { name: '질풍의 깃털', rarity: 'epic', icon: 'relic-feather', desc: '공격속도 +2%', bonus: { atkSpeedPct: 2 }, max: 30 },
  chalice: { name: '치유 앰플', rarity: 'epic', icon: 'relic-chalice', desc: '초당 HP 회복 +6', bonus: { hpRegen: 6 }, max: 50 },
  prism: { name: '게이트 프리즘', rarity: 'epic', icon: 'relic-prism', desc: '스킬 피해 +5%', bonus: { skillDmgPct: 5 }, max: 50 },
  claw: { name: '마수왕의 송곳니', rarity: 'epic', icon: 'relic-claw', desc: '보스 피해 +5%', bonus: { bossDmgPct: 5 }, max: 50 },
  grimoire: { name: '금단의 마도서', rarity: 'epic', icon: 'relic-grimoire', desc: '경험치 +5%', bonus: { xpPct: 5 }, max: 50 },
  blade: { name: '부러진 성검의 조각', rarity: 'epic', icon: 'relic-blade', desc: '공격력 +5%', bonus: { atkPct: 5 }, max: 50 },
  safe: { name: '차원 금고', rarity: 'epic', icon: 'relic-safe', desc: '골드 획득 +6%', bonus: { goldGainPct: 6 }, max: 50 },
  scale: { name: '수호룡의 비늘', rarity: 'epic', icon: 'relic-scale', desc: '최대 HP +5%', bonus: { hpPct: 5 }, max: 50 },
  // Legendary
  crown: { name: '길드장의 왕관', rarity: 'legendary', icon: 'relic-crown', desc: '전체 월세 +6%, 골드 +6%', bonus: { globalRentPct: 6, goldGainPct: 6 }, max: 30 },
  eye: { name: '심연의 렌즈', rarity: 'legendary', icon: 'relic-eye', desc: '치명타율 +0.4%, 치명 피해 +6%', bonus: { critRate: 0.4, critDmg: 6 }, max: 30 },
  heart: { name: '고룡의 심장', rarity: 'legendary', icon: 'relic-heart', desc: '공격력 +5%, 최대 HP +5%', bonus: { atkPct: 5, hpPct: 5 }, max: 30 },
  orb: { name: 'S급 별빛 마석', rarity: 'legendary', icon: 'relic-orb', desc: '스킬 피해 +6%, 보스 피해 +5%', bonus: { skillDmgPct: 6, bossDmgPct: 5 }, max: 30 },
  signet: { name: '이세계 황제의 인장', rarity: 'legendary', icon: 'relic-signet', desc: '공격력 +5%, 보스 피해 +4%', bonus: { atkPct: 5, bossDmgPct: 4 }, max: 30 },
  timesand: { name: '멈춘 시간의 모래시계', rarity: 'legendary', icon: 'relic-timesand', desc: '공격속도 +3%, 스킬 피해 +4%', bonus: { atkSpeedPct: 3, skillDmgPct: 4 }, max: 30 },
  throne: { name: '마천루의 옥좌', rarity: 'legendary', icon: 'relic-throne', desc: '전체 월세 +8%, 최대 HP +4%', bonus: { globalRentPct: 8, hpPct: 4 }, max: 30 },
  spear: { name: '뇌신의 창끝', rarity: 'legendary', icon: 'relic-spear', desc: '공격력 +6%, 치명 피해 +5%', bonus: { atkPct: 6, critDmg: 5 }, max: 30 },
  halo: { name: '새벽의 광륜', rarity: 'legendary', icon: 'relic-halo', desc: '경험치 +6%, 장비 드롭 +3%', bonus: { xpPct: 6, dropPct: 3 }, max: 30 },
};

/** Relic groups shown as filters, by what the relic improves. */
export const RELIC_KINDS: { name: string; stats: (keyof NpcBonus)[] }[] = [
  { name: '공격', stats: ['atkPct', 'critRate', 'critDmg', 'atkSpeedPct', 'skillDmgPct', 'bossDmgPct'] },
  { name: '생존', stats: ['hpPct', 'hpRegen'] },
  { name: '재화·성장', stats: ['goldGainPct', 'globalRentPct', 'dropPct', 'xpPct'] },
];

const relicWeight = (id: RelicId, wish: RelicId | null): number => RELIC_RARITY_WEIGHTS[RELICS[id].rarity] * (id === wish ? WISH_MULT : 1);

/** The real chance of every relic in percent; those at their highest level are out. */
export function relicOdds(current: Record<RelicId, number>, wish: RelicId | null = null): Partial<Record<RelicId, number>> {
  const open = (Object.keys(RELICS) as RelicId[]).filter((id) => (current[id] ?? 0) < RELICS[id].max);
  const total = open.reduce((sum, id) => sum + relicWeight(id, wish), 0);
  return Object.fromEntries(open.map((id) => [id, (relicWeight(id, wish) / total) * 100]));
}

/** Weighted relic gacha roll; avoids already-maxed relics when possible. */
export function rollRelic(
  current: Record<RelicId, number>,
  minRarity: Rarity = 'common',
  rng: () => number = Math.random,
  wish: RelicId | null = null
): RelicId | null {
  const minIdx = RARITY_ORDER.indexOf(minRarity);
  const allIds = Object.keys(RELICS) as RelicId[];
  const available = allIds.filter((id) => (current[id] ?? 0) < RELICS[id].max);
  if (available.length === 0) return null;

  const eligible = available.filter((id) => RARITY_ORDER.indexOf(RELICS[id].rarity) >= minIdx);
  const pool = eligible.length > 0 ? eligible : available;

  const weights = pool.map((id) => relicWeight(id, wish));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export const ELITES: Record<ElitePrefix, { name: string; color: string; hp: number; atk: number; gold: number; speed: number }> = {
  frenzied: { name: '광폭한', color: '#ef4444', hp: 1.8, atk: 1.6, gold: 2, speed: 1 },
  giant: { name: '거대한', color: '#a3e635', hp: 3.2, atk: 1.2, gold: 2.5, speed: 0.8 },
  golden: { name: '황금의', color: '#facc15', hp: 1.8, atk: 1.1, gold: 7, speed: 1 },
  swift: { name: '재빠른', color: '#38bdf8', hp: 1.6, atk: 1, gold: 2, speed: 1.8 },
};

export const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
export const RARITY_MULT: Record<Rarity, number> = { common: 1, rare: 1.35, epic: 1.8, legendary: 2.5 };
/** Rarer guild members can be trained further. */
export const NPC_MAX_LEVEL: Record<Rarity, number> = { common: 30, rare: 40, epic: 50, legendary: 60 };
/** Gems to roll new affixes for a worn item. */
export const REROLL_GEMS: Record<Rarity, number> = { common: 3, rare: 6, epic: 10, legendary: 15 };
export const RARITY_AFFIXES: Record<Rarity, number> = { common: 1, rare: 2, epic: 3, legendary: 4 };
export const DROP_WEIGHTS: Record<'normal' | 'elite' | 'boss' | 'chest', Record<Rarity, number>> = {
  normal: { common: 64, rare: 28, epic: 7, legendary: 1 },
  elite: { common: 38, rare: 44, epic: 16, legendary: 2 },
  boss: { common: 0, rare: 62, epic: 31, legendary: 7 },
  chest: { common: 0, rare: 0, epic: 85, legendary: 15 },
};

// Share of each main stat a slot carries.
export const SLOT_MAIN: Record<EquipSlot, { atk: number; hp: number }> = {
  weapon: { atk: 1, hp: 0 },
  armor: { atk: 0, hp: 1 },
  helm: { atk: 0, hp: 0.5 },
  boots: { atk: 0.1, hp: 0.3 },
  ring: { atk: 0.4, hp: 0 },
  cloak: { atk: 0.1, hp: 0.4 },
};

/** One per world, so better gear also sounds better. */
export const ITEM_MATERIALS = [
  '흑철', '청강', '월광', '흑요', '심연', '용린',
  '적월', '뇌운', '성은', '혈정', '명왕', '천룡',
  '백야', '천공', '성좌', '멸망', '영겁', '신룡',
  '나락', '종언', '혼돈', '태초', '절멸', '창세',
];
export const ITEM_BASES: Record<EquipSlot, [string, string, string]> = {
  weapon: ['장검', '명검', '마검'],
  armor: ['전투복', '강화코트', '마갑'],
  helm: ['비니', '전투투구', '영웅관'],
  boots: ['전투화', '돌격부츠', '비상부츠'],
  ring: ['반지', '각인반지', '마력반지'],
  cloak: ['망토', '전투망토', '군주망토'],
};

export const WEAPON_NAMES: Record<WeaponKind, [string, string, string]> = {
  sword: ITEM_BASES.weapon,
  axe: ['전투도끼', '파쇄도끼', '참마도끼'],
  staff: ['지팡이', '수정장', '마도장'],
  dagger: ['단도', '비수', '암영검'],
};

export const LEGENDS: Record<EquipSlot, { name: string; power: LegendPower }> = {
  weapon: { name: '뇌제의 심판', power: 'thunder' },
  armor: { name: '역린의 성갑', power: 'thorns' },
  helm: { name: '영겁의 불사관', power: 'phoenix' },
  boots: { name: '혈월의 추적자', power: 'vampire' },
  ring: { name: '단죄의 낙인', power: 'execute' },
  cloak: { name: '황금왕의 장막', power: 'midas' },
};
export const POWER_DESC: Record<LegendPower, string> = {
  thunder: '공격 시 20% 확률로 벼락이 떨어져 150% 추가 피해',
  thorns: '맞을 때마다 공격력의 120%를 되돌려줌',
  phoenix: '쓰러지면 HP 50%로 부활 (60초마다)',
  vampire: '공격할 때마다 최대 HP의 2% 회복',
  execute: 'HP 30% 아래인 적에게 피해 +60%',
  midas: '처치 시 10% 확률로 골드 5배',
};

export const AFFIXES: { stat: keyof NpcBonus; name: string; prefix: string; min: number; max: number }[] = [
  { stat: 'atkPct', name: '공격력', prefix: '파멸의', min: 3, max: 8 },
  { stat: 'hpPct', name: '최대 HP', prefix: '불굴의', min: 3, max: 8 },
  { stat: 'critRate', name: '치명타율', prefix: '섬광의', min: 0.4, max: 1.2 },
  { stat: 'critDmg', name: '치명타 피해', prefix: '처형의', min: 6, max: 15 },
  { stat: 'atkSpeedPct', name: '공격속도', prefix: '질풍의', min: 2, max: 5 },
  { stat: 'skillDmgPct', name: '스킬 피해', prefix: '비전의', min: 5, max: 12 },
  { stat: 'bossDmgPct', name: '보스 피해', prefix: '용살의', min: 5, max: 12 },
  { stat: 'goldGainPct', name: '골드 획득', prefix: '황금의', min: 5, max: 12 },
  { stat: 'xpPct', name: '경험치', prefix: '현자의', min: 4, max: 10 },
  { stat: 'dropPct', name: '장비 드롭', prefix: '행운의', min: 4, max: 10 },
];

export const QUESTS: QuestDef[] = [
  { title: '첫 사냥', speaker: '노숙자 톰', race: 'human', story: '여기선 약하면 자리도 못 지켜. 저 끈적한 놈들부터 치워 보게.', goal: 'kills', target: 5, goalText: '몬스터 5마리 처치', gems: 5 },
  { title: '내 집 마련', speaker: '노숙자 톰', race: 'human', story: '바람만 막아도 집이지. 저 고시원, 자네가 사는 게 어떤가?', goal: 'ownedBuildings', target: 1, goalText: '건물 1채 매입', gems: 5 },
  { title: '몽둥이를 갈아라', speaker: '떠돌이 대장장이', race: 'dwarf', story: '그 몽둥이로 쥐나 잡겠나! 손 좀 봐주지.', goal: 'forgeLevels', target: 3, goalText: '장비 강화 합계 3회', gems: 5, item: 'rare' },
  { title: '새 옷 입기', speaker: '떠돌이 대장장이', race: 'dwarf', story: '주운 장비를 가방에 썩히지 말고 몸에 걸치게. 그게 모험가야.', goal: 'equipped', target: 2, goalText: '장비 2부위 착용', gems: 5 },
  { title: '첫 길드원', speaker: '강이현', race: 'human', story: '사장님! 저 월급은 나중에 받아도 됩니다. 정말로요!', goal: 'recruited', target: 1, goalText: '길드원 1명 영입', gems: 5 },
  { title: '골목의 주인', speaker: '노숙자 톰', race: 'human', story: '빅랫 놈이 통행세를 걷고 있어. 장비와 길드원을 갖추고 혼내 주게!', goal: 'worldIndex', target: 1, goalText: '골목대장 빅랫 격파', gems: 10, item: 'rare' },
  { title: '적재적소', speaker: '강이현', race: 'human', story: '사람마다 맞는 자리가 있죠. 저를 가게에 세워 주세요!', goal: 'assigned', target: 1, goalText: '건물에 길드원 1명 배치', gems: 5 },
  { title: '길을 고르다', speaker: '은퇴한 용병 가웬', race: 'human', story: '검을 오래 쥔 자에겐 자기만의 길이 생기지. 이제 자네 차례군.', goal: 'class', target: 1, goalText: '영웅 레벨 10 달성 후 전직', gems: 15, item: 'epic' },
  { title: '습격대 소탕', speaker: '상단주 릭스', race: 'goblin', story: '동족이라고 봐주지 마십쇼. 저놈들은 제 마차도 털었습니다!', goal: 'worldIndex', target: 2, goalText: '황금 이빨 족장 격파', gems: 10, item: 'rare' },
  { title: '이름난 강적', speaker: '정찰병 에린', race: 'elf', story: '빛나는 기운을 두른 정예가 숲에 나타났어요. 전리품도 특별하답니다.', goal: 'elites', target: 10, goalText: '정예 몬스터 10마리 처치', gems: 10 },
  { title: '상가의 꿈', speaker: '골드릭', race: 'goblin', story: '건물은 높이 올릴수록 돈이 되지. 히히, 계산은 내가 하지.', goal: 'buildingLevels', target: 30, goalText: '건물 레벨 합계 30', gems: 10 },
  { title: '숲의 눈물', speaker: '정찰병 에린', race: 'elf', story: '고대 트렌트께서 미쳐 버리셨어요. 부디… 편히 잠들게 해 주세요.', goal: 'worldIndex', target: 3, goalText: '타락한 고대 트렌트 격파', gems: 15, item: 'epic' },
  { title: '아티팩트의 부름', speaker: '세리아', race: 'elf', story: '다이아에는 옛 왕들의 힘이 깃들어 있죠. 아티팩트를 깨워 보시겠어요?', goal: 'relicLevels', target: 5, goalText: '아티팩트 레벨 합계 5', gems: 10 },
  { title: '든든한 식구들', speaker: '홍연', race: 'beastkin', story: '식탁이 북적여야 집이죠! 식구를 더 데려와요~', goal: 'recruited', target: 6, goalText: '길드원 6명 영입', gems: 15 },
  { title: '갱도의 불길', speaker: '브란도르', race: 'dwarf', story: '우리 조상의 갱도를 골렘이 차지했네. 망치를 함께 들어 주겠나!', goal: 'worldIndex', target: 4, goalText: '흑요석 골렘 로드 격파', gems: 15, item: 'epic' },
  { title: '백전노장', speaker: '은퇴한 용병 가웬', race: 'human', story: '눈빛이 달라졌군. 더 높은 경지가 자네를 기다리네.', goal: 'heroLevel', target: 25, goalText: '영웅 레벨 25 (2차 전직)', gems: 20 },
  { title: '마왕군의 그림자', speaker: '릴리스', race: 'demon', story: '옛 직장 상사를 치는 기분이라… 아주 좋네요. 계약서는 제가 쓸게요.', goal: 'worldIndex', target: 5, goalText: '심연의 기사단장 격파', gems: 20, item: 'epic' },
  { title: '명장의 손길', speaker: '브란도르', race: 'dwarf', story: '용의 비늘을 가르려면 이 정도 담금질로는 어림없지.', goal: 'forgeLevels', target: 120, goalText: '장비 강화 합계 120회', gems: 20 },
  { title: '탐욕의 고룡', speaker: '이그니스', race: 'dragonkin', story: '파프니르는 황금에 눈이 먼 내 형제다. 끝을 내 다오, 건물주여.', goal: 'worldIndex', target: 6, goalText: '탐욕의 고룡 파프니르 격파', gems: 50, item: 'legendary' },
  { title: '더 깊은 문', speaker: '이그니스', race: 'dragonkin', story: '형제의 피가 더 깊은 문을 열었다. 이제부터 만날 놈들은 지금까지와 다르다.', goal: 'worldIndex', target: 9, goalText: '보통 3구역 정복', gems: 50, item: 'legendary' },
  { title: '도시의 전설', speaker: '노숙자 톰', race: 'human', story: '백수였던 자네가… 허허. 이제 아이들이 자네 노래를 부른다네.', goal: 'worldIndex', target: 12, goalText: '보통 6구역 정복', gems: 100, item: 'legendary' },
];

export const BOUNTIES: { goal: Goal; target: number; text: string }[] = [
  { goal: 'kills', target: 40, text: '몬스터 40마리 처치' },
  { goal: 'elites', target: 5, text: '정예 5마리 처치' },
  { goal: 'skills', target: 30, text: '스킬 30번 사용' },
  { goal: 'items', target: 8, text: '장비 8개 획득' },
  { goal: 'bosses', target: 3, text: '보스 3번 처치' },
];
export const BOUNTY_SLOTS = 3;
export const BOUNTY_GEMS = 2;

export const ACHIEVEMENTS: { id: Goal; name: string; unit: string; tiers: number[] }[] = [
  { id: 'kills', name: '몬스터 사냥꾼', unit: '마리 처치', tiers: [50, 300, 1500, 6000, 25000] },
  { id: 'elites', name: '정예 사냥꾼', unit: '정예 처치', tiers: [5, 50, 250, 1000] },
  { id: 'bosses', name: '왕을 베는 자', unit: '보스 처치', tiers: [1, 10, 50, 200] },
  { id: 'heroLevel', name: '끝없는 수련', unit: '레벨 달성', tiers: [10, 25, 40, 60, 100] },
  { id: 'goldEarned', name: '황금의 손', unit: 'G 누적 획득', tiers: [1e4, 1e6, 1e8, 1e10, 1e12] },
  { id: 'items', name: '전리품 수집가', unit: '개 획득', tiers: [10, 50, 250, 1000] },
  { id: 'buildingLevels', name: '부동산 재벌', unit: '건물 레벨 합계', tiers: [10, 40, 80, 150] },
  { id: 'recruited', name: '만인의 건물주', unit: '명 영입', tiers: [3, 6, 9, 12, 24, 42] },
  { id: 'forgeLevels', name: '전설의 대장장이', unit: '장비 강화 합계', tiers: [10, 50, 120, 250] },
  { id: 'skills', name: '전장의 지배자', unit: '스킬 사용', tiers: [100, 1000, 5000] },
];
