import { BUILDINGS, createInitialState, NPCS, SKILLS, ZONES } from '../data/gameData';
import {
  ACHIEVEMENTS,
  AFFIXES,
  BOUNTIES,
  BOUNTY_SLOTS,
  CLASS_LEVELS,
  difficultyName,
  DROP_WEIGHTS,
  ELITES,
  INVENTORY_MAX,
  ITEM_BASES,
  ITEM_MATERIALS,
  LEGENDS,
  OFFLINE_MAX_SEC,
  PARTY_MAX,
  QUESTS,
  RARITY_AFFIXES,
  RARITY_MULT,
  RARITY_ORDER,
  SLOT_MAIN,
  STAT_POINTS_PER_LEVEL,
  WEAPON_NAMES,
  ZONES_PER_DIFFICULTY,
} from '../data/rpgData';
import { WEAPON_KIND } from '../data/heroRig';
import type {
  Bounty,
  ClassId,
  DerivedStats,
  ElitePrefix,
  EquipSlot,
  Gear,
  Goal,
  Item,
  MonsterDef,
  Place,
  Rarity,
  SaveState,
} from '../types/game';

type Rng = () => number;

// Growth of one whole difficulty (6 zones), matching the per-zone growth inside ZONES.
const DIFFICULTY_HP = 12000;
const DIFFICULTY_ATK = 890;
const DIFFICULTY_GOLD = 10000;
// Heroes outgrow the zone table early on, so each of the first worlds adds this much on top.
// Levels come slower afterwards, so the extra growth stops there.
const RAMP_WORLDS = 8;
const HP_RAMP = 3;
const ATK_RAMP = 1.7;
export const KILLS_PER_STAGE = 8;
/** Stages before the zone boss, per difficulty; the last entry covers everything above. */
const STAGES = [30, 40, 50];
// How much stronger the last stage of a zone is than its first. Growth is even, so no stage is a wall.
const STAGE_HP = 14;
const STAGE_ATK = 2.5;
const STAGE_GOLD = 2;
const STAGE_XP = 1.5;
const HP_BASE = 3;
const ATK_BASE = 0.8;
const BOSS_HP = 330;
const BOSS_ATK = 3;
const ELITE_CHANCE = 0.12;
const XP_GROWTH = 2.3;
const BASE_DROP_CHANCE = 0.09;

export interface Enemy {
  def: MonsterDef;
  name: string;
  hp: number;
  maxHp: number;
  atk: number;
  gold: number;
  xp: number;
  isBoss: boolean;
  elite: ElitePrefix | null;
  speed: number;
  enraged: boolean;
  charge: number; // 0 = not charging, else 0..1
  attacks: number;
  burnTime: number;
  burnDps: number;
}

export const worldPower = (difficulty: number, zone: number) => difficulty * ZONES_PER_DIFFICULTY + zone;

export const isZoneUnlocked = (s: SaveState, zone: number) => zone <= s.maxUnlockedZone;
/** Buildings and guild members open by the furthest world ever reached, so going back never closes them. */
export const isContentUnlocked = (s: SaveState, world: number): boolean =>
  world <= Math.max(worldPower(s.difficulty, s.maxUnlockedZone), ...Object.entries(s.places).map(([d, p]) => worldPower(Number(d), p.maxUnlockedZone)));
/** e.g. "[어려움] 고블린 게이트", the place that opens a building. */
export const worldName = (world: number): string => {
  const difficulty = Math.floor(world / ZONES_PER_DIFFICULTY);
  return `${difficulty > 0 ? `[${difficultyName(difficulty)}] ` : ''}${ZONES[world % ZONES_PER_DIFFICULTY].name}`;
};

export const lastStage = (difficulty: number): number => STAGES[Math.min(difficulty, STAGES.length - 1)];
/** The boss waits right after the last stage. */
export const bossStage = (difficulty: number): number => lastStage(difficulty) + 1;
const canRaiseDifficulty = (s: SaveState): boolean => s.bossesDefeated.includes(ZONES.length - 1);
/** Every difficulty the player has reached, lowest first. */
export function openDifficulties(s: SaveState): number[] {
  const highest = Math.max(s.difficulty + (canRaiseDifficulty(s) ? 1 : 0), ...Object.keys(s.places).map(Number));
  return Array.from({ length: highest + 1 }, (_, d) => d);
}

export function createEnemy(
  zoneId: number,
  stage: number,
  difficulty: number,
  forceElite = false,
  rng: Rng = Math.random
): Enemy {
  const zone = ZONES[zoneId] ?? ZONES[0];
  const power = worldPower(difficulty, zoneId);
  const ramps = Math.min(power, RAMP_WORLDS);
  const isBoss = stage > lastStage(difficulty);
  const depth = Math.min(1, (stage - 1) / (lastStage(difficulty) - 1)); // 0 at the first stage, 1 at the last
  const def = isBoss ? zone.boss : zone.monsters[Math.floor(rng() * zone.monsters.length)];
  const prefixes = Object.keys(ELITES) as ElitePrefix[];
  const elite =
    !isBoss && (forceElite || (stage >= 2 && rng() < ELITE_CHANCE))
      ? prefixes[Math.floor(rng() * prefixes.length)]
      : null;
  const e = elite ? ELITES[elite] : { name: '', hp: 1, atk: 1, gold: 1, speed: 1 };
  const maxHp = Math.floor(
    zone.baseHp * HP_BASE * (isBoss ? BOSS_HP : STAGE_HP ** depth) * e.hp * Math.pow(DIFFICULTY_HP, difficulty) * Math.pow(HP_RAMP, ramps)
  );
  return {
    def,
    name: elite ? `${e.name} ${def.name}` : def.name,
    hp: maxHp,
    maxHp,
    atk: Math.floor(zone.baseAtk * ATK_BASE * (isBoss ? BOSS_ATK : STAGE_ATK ** depth) * e.atk * Math.pow(DIFFICULTY_ATK, difficulty) * Math.pow(ATK_RAMP, ramps)),
    gold: Math.floor(zone.baseGold * (isBoss ? 5.5 : STAGE_GOLD ** depth) * e.gold * Math.pow(DIFFICULTY_GOLD, difficulty)),
    xp: 6 * Math.pow(XP_GROWTH, power) * (isBoss ? 8 : elite ? 3 : STAGE_XP ** depth),
    isBoss,
    elite,
    speed: (isBoss ? 0.75 : 0.55) * e.speed,
    enraged: false,
    charge: 0,
    attacks: 0,
    burnTime: 0,
    burnDps: 0,
  };
}

/** Where the hunt goes once a stage is cleared. A lost boss fight waits for the player to ask for a rematch. */
export function nextStage(s: Pick<SaveState, 'stageInZone' | 'autoAdvance' | 'bossFailed' | 'difficulty'>): number {
  const last = lastStage(s.difficulty);
  if (!s.autoAdvance) return s.stageInZone;
  return s.stageInZone < last ? s.stageInZone + 1 : s.bossFailed ? last : bossStage(s.difficulty);
}

/** Where a beaten hero regroups: one stage back, so a stage that is too hard never traps the hunt. */
export const retreatStage = (s: Pick<SaveState, 'stageInZone' | 'difficulty'>): number =>
  Math.min(lastStage(s.difficulty), Math.max(1, s.stageInZone - 1));

/** What changes when the hunt moves to another difficulty, or null when that is not open. Each one keeps its own progress. */
export function switchDifficulty(s: SaveState, next: number): (Place & Pick<SaveState, 'difficulty' | 'places'>) | null {
  if (next === s.difficulty || !openDifficulties(s).includes(next)) return null;
  const { currentZone, maxUnlockedZone, stageInZone, bossesDefeated, bossFailed } = s;
  const isNew = next > s.difficulty;
  const zone = isNew ? 0 : ZONES.length - 1;
  // Saves from before progress was kept have no place for a lower difficulty, but it was cleared
  const start: Place = {
    currentZone: zone,
    maxUnlockedZone: zone,
    stageInZone: 1,
    bossesDefeated: isNew ? [] : ZONES.map((z) => z.id),
    bossFailed: false,
  };
  const places = { ...s.places, [s.difficulty]: { currentZone, maxUnlockedZone, stageInZone, bossesDefeated, bossFailed } };
  return { ...(s.places[next] ?? start), difficulty: next, places };
}

/** Stages in all the difficulties before this one. */
const stagesBefore = (difficulty: number): number =>
  ZONES_PER_DIFFICULTY *
  (STAGES.slice(0, difficulty).reduce((sum, n) => sum + n, 0) + Math.max(0, difficulty - STAGES.length) * STAGES[STAGES.length - 1]);

/** Stages cleared from the very start of the game up to where the player stands: the ranking score. */
export function stageProgress(s: SaveState): number {
  const last = lastStage(s.difficulty);
  const zones = Math.max(s.maxUnlockedZone, ...s.bossesDefeated.map((z) => z + 1));
  return stagesBefore(s.difficulty) + Math.max(zones * last, s.currentZone * last + Math.min(last, s.stageInZone - 1));
}

/** Reads a stageProgress number back as the stage being played, e.g. "악몽 3-12" for zone 3, stage 12. */
export function stageLabel(progress: number): string {
  let difficulty = 0;
  while (stagesBefore(difficulty + 1) <= progress) difficulty++;
  const at = progress - stagesBefore(difficulty);
  const last = lastStage(difficulty);
  return `${difficultyName(difficulty)} ${Math.floor(at / last) + 1}-${(at % last) + 1}`;
}

/* ---------- Experience ---------- */

export const xpNeeded = (level: number) => Math.floor(30 * Math.pow(1.22, level - 1));

export function gainXp(s: SaveState, amount: number): SaveState {
  let { heroLevel, heroXp } = s;
  heroXp += amount;
  let levels = 0;
  while (heroXp >= xpNeeded(heroLevel)) {
    heroXp -= xpNeeded(heroLevel);
    heroLevel++;
    levels++;
  }
  return {
    ...s,
    heroLevel,
    heroXp,
    statPoints: s.statPoints + levels * STAT_POINTS_PER_LEVEL,
    skillPoints: s.skillPoints + levels,
  };
}

/** Class tier 0..2 (only meaningful once a class was picked). */
export const classTier = (level: number) => Math.max(0, CLASS_LEVELS.filter((l) => level >= l).length - 1);

export const addGold = (s: SaveState, gold: number): SaveState => ({
  ...s,
  gold: s.gold + gold,
  totalGoldEarned: s.totalGoldEarned + gold,
});

/* ---------- Items ---------- */

function rollRarity(source: keyof typeof DROP_WEIGHTS, rng: Rng): Rarity {
  const weights = DROP_WEIGHTS[source];
  let r = rng() * RARITY_ORDER.reduce((sum, k) => sum + weights[k], 0);
  for (const k of RARITY_ORDER) {
    r -= weights[k];
    if (r < 0) return k;
  }
  return 'legendary';
}

export function rollItem(power: number, source: keyof typeof DROP_WEIGHTS | Rarity, rng: Rng = Math.random): Item {
  const rarity = source in DROP_WEIGHTS ? rollRarity(source as keyof typeof DROP_WEIGHTS, rng) : (source as Rarity);
  const slots = Object.keys(SLOT_MAIN) as EquipSlot[];
  const slot = slots[Math.floor(rng() * slots.length)];
  const main = SLOT_MAIN[slot];
  const roll = RARITY_MULT[rarity] * (0.9 + rng() * 0.2);

  const pool = [...AFFIXES];
  const affixes = Array.from({ length: RARITY_AFFIXES[rarity] }, () => {
    const a = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const quality = 1 + RARITY_ORDER.indexOf(rarity) * 0.25;
    return { stat: a.stat, value: Math.round((a.min + rng() * (a.max - a.min)) * quality * 10) / 10 };
  });

  const prefix = AFFIXES.find((a) => a.stat === affixes[0].stat)!.prefix;
  const material = ITEM_MATERIALS[power % ITEM_MATERIALS.length];
  const base = ITEM_BASES[slot][Math.min(2, RARITY_ORDER.indexOf(rarity))];

  return {
    id: `${Date.now().toString(36)}-${Math.floor(rng() * 1e9).toString(36)}`,
    slot,
    rarity,
    power,
    name: rarity === 'legendary' ? LEGENDS[slot].name : `${prefix} ${material} ${base}`,
    atk: Math.ceil(5 * Math.pow(2.9, power) * main.atk * roll),
    hp: Math.ceil(45 * Math.pow(2.7, power) * main.hp * roll),
    affixes,
  };
}

export const dropChance = (foe: Enemy, dropMult: number) =>
  foe.isBoss || foe.elite ? 1 : Math.min(0.6, BASE_DROP_CHANCE * dropMult);

/** The save stores sword names; other classes read the same item as their own weapon. */
export function itemName(item: Item, heroClass: ClassId | null): string {
  if (item.slot !== 'weapon') return item.name;
  const at = ITEM_BASES.weapon.findIndex((base) => item.name.endsWith(base));
  if (at < 0) return item.name;
  return item.name.slice(0, -ITEM_BASES.weapon[at].length) + WEAPON_NAMES[WEAPON_KIND[heroClass ?? 'novice']][at];
}

export const gearLook = (equipped: SaveState['equipped']): Gear =>
  Object.fromEntries(Object.entries(equipped).map(([slot, item]) => [slot, item.rarity]));

/** One comparable number per item; slots share the same scale so it reads as "전투력". */
export function itemScore(item: Item): number {
  const affixScore = item.affixes.reduce((sum, a) => {
    const def = AFFIXES.find((d) => d.stat === a.stat);
    return sum + (def ? a.value / def.max : 0) * 0.08;
  }, 0);
  const legend = item.rarity === 'legendary' ? 0.25 : 0;
  const main = SLOT_MAIN[item.slot];
  // Normalise by the slot's own share, so this is the rarity roll scaled by world power.
  const roll =
    main.atk >= main.hp
      ? item.atk / (5 * main.atk * Math.pow(2.9, item.power))
      : item.hp / (45 * main.hp * Math.pow(2.7, item.power));
  return Math.round(10 * Math.pow(2.8, item.power) * roll * (1 + affixScore + legend));
}

export const sellPrice = (item: Item) =>
  Math.floor(10 * Math.pow(4.66, item.power) * RARITY_MULT[item.rarity] * 3);

export const isUpgrade = (s: SaveState, item: Item) => {
  const worn = s.equipped[item.slot];
  return !worn || itemScore(item) > itemScore(worn);
};

/** Adds a found item; sells it instead when auto-sell applies or the bag is full. */
export function addItem(s: SaveState, item: Item): { state: SaveState; sold: 'auto' | 'full' | null } {
  const next = { ...s, itemsFound: s.itemsFound + 1 };
  const limit = RARITY_ORDER.indexOf(s.autoSell as Rarity); // -1 when off
  const auto = RARITY_ORDER.indexOf(item.rarity) <= limit && !isUpgrade(s, item);
  const full = s.inventory.length >= INVENTORY_MAX;
  if (auto || full) return { state: addGold(next, sellPrice(item)), sold: auto ? 'auto' : 'full' };
  return { state: { ...next, inventory: [item, ...s.inventory] }, sold: null };
}

export function equipItem(s: SaveState, id: string): SaveState {
  const item = s.inventory.find((i) => i.id === id);
  if (!item) return s;
  const worn = s.equipped[item.slot];
  const rest = s.inventory.filter((i) => i.id !== id);
  return {
    ...s,
    inventory: worn ? [worn, ...rest] : rest,
    equipped: { ...s.equipped, [item.slot]: item },
  };
}

export function equipBest(s: SaveState): SaveState {
  return (Object.keys(SLOT_MAIN) as EquipSlot[]).reduce((cur, slot) => {
    const best = cur.inventory
      .filter((i) => i.slot === slot)
      .sort((a, b) => itemScore(b) - itemScore(a))[0];
    return best && isUpgrade(cur, best) ? equipItem(cur, best.id) : cur;
  }, s);
}

export function sellItems(s: SaveState, ids: string[]): SaveState {
  const sold = s.inventory.filter((i) => ids.includes(i.id));
  const gold = sold.reduce((sum, i) => sum + sellPrice(i), 0);
  return { ...addGold(s, gold), inventory: s.inventory.filter((i) => !ids.includes(i.id)) };
}

/* ---------- Quests, bounties, achievements ---------- */

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function goalValue(s: SaveState, goal: Goal): number {
  switch (goal) {
    case 'kills': return s.monstersKilled;
    case 'elites': return s.elitesKilled;
    case 'bosses': return s.bossKills;
    case 'skills': return s.skillsCast;
    case 'items': return s.itemsFound;
    case 'goldEarned': return s.totalGoldEarned;
    case 'heroLevel': return s.heroLevel;
    case 'buildingLevels': return sum(Object.values(s.buildings).map((b) => b.level));
    case 'ownedBuildings': return Object.values(s.buildings).filter((b) => b.level > 0).length;
    case 'assigned': return Object.values(s.npcs).filter((n) => n.assignedBuilding).length;
    case 'recruited': return Object.values(s.npcs).filter((n) => n.recruited).length;
    case 'forgeLevels': return sum(Object.values(s.equipment));
    case 'equipped': return Object.keys(s.equipped).length;
    case 'class': return s.heroClass ? 1 : 0;
    case 'relicLevels': return sum(Object.values(s.relics));
    case 'worldIndex': return worldPower(s.difficulty, s.bossesDefeated.length);
  }
}

/** Gold and XP that a quest pays, scaled to how far the player has come. */
export function questReward(s: SaveState, size: number): { gold: number; xp: number } {
  const zone = ZONES[s.maxUnlockedZone];
  return {
    gold: Math.floor(zone.baseGold * Math.pow(DIFFICULTY_GOLD, s.difficulty) * size),
    xp: Math.floor(xpNeeded(s.heroLevel) * 0.02 * size),
  };
}

const MAIN_QUEST_SIZE = 8;
const BOUNTY_SIZE = 6;
export const mainQuestReward = (s: SaveState) => questReward(s, MAIN_QUEST_SIZE);
export const bountyReward = (s: SaveState) => questReward(s, BOUNTY_SIZE);

export function claimQuest(s: SaveState, rng: Rng = Math.random): { state: SaveState; item: Item | null } {
  const q = QUESTS[s.questIndex];
  if (!q || goalValue(s, q.goal) < q.target) return { state: s, item: null };
  const reward = mainQuestReward(s);
  let next = gainXp(addGold({ ...s, questIndex: s.questIndex + 1, gems: s.gems + q.gems }, reward.gold), reward.xp);
  const item = q.item ? rollItem(worldPower(s.difficulty, s.maxUnlockedZone), q.item, rng) : null;
  if (item) next = addItem(next, item).state;
  return { state: next, item };
}

export const bountyProgress = (s: SaveState, b: Bounty) => Math.min(b.target, goalValue(s, b.goal) - b.start);

export function fillBounties(s: SaveState, rng: Rng = Math.random): SaveState {
  const bounties = [...s.bounties];
  while (bounties.length < BOUNTY_SLOTS) {
    const free = BOUNTIES.filter((t) => !bounties.some((b) => b.goal === t.goal));
    const t = free[Math.floor(rng() * free.length)];
    bounties.push({ goal: t.goal, target: t.target, start: goalValue(s, t.goal) });
  }
  return { ...s, bounties };
}

export function claimBounty(s: SaveState, goal: Goal, gems: number, rng: Rng = Math.random): SaveState {
  const b = s.bounties.find((x) => x.goal === goal);
  if (!b || bountyProgress(s, b) < b.target) return s;
  const reward = bountyReward(s);
  const paid = gainXp(addGold({ ...s, gems: s.gems + gems }, reward.gold), reward.xp);
  return fillBounties({ ...paid, bounties: s.bounties.filter((x) => x !== b) }, rng);
}

export const achievementGems = (tier: number) => 5 * (tier + 1);
export function nextAchievementTier(s: SaveState, id: Goal): { target: number; tier: number; ready: boolean } | null {
  const def = ACHIEVEMENTS.find((a) => a.id === id)!;
  const tier = s.achievements[id] ?? 0;
  if (tier >= def.tiers.length) return null;
  return { target: def.tiers[tier], tier, ready: goalValue(s, id) >= def.tiers[tier] };
}

export function claimAchievement(s: SaveState, id: Goal): SaveState {
  const next = nextAchievementTier(s, id);
  if (!next?.ready) return s;
  return { ...s, gems: s.gems + achievementGems(next.tier), achievements: { ...s.achievements, [id]: next.tier + 1 } };
}

export function claimableCount(s: SaveState): number {
  const q = QUESTS[s.questIndex];
  return (
    (q && goalValue(s, q.goal) >= q.target ? 1 : 0) +
    s.bounties.filter((b) => bountyProgress(s, b) >= b.target).length +
    ACHIEVEMENTS.filter((a) => nextAchievementTier(s, a.id)?.ready).length
  );
}

/* ---------- Offline rewards & saves ---------- */

export interface OfflineReward {
  seconds: number;
  gold: number;
  xp: number;
}

export function offlineReward(s: SaveState, stats: DerivedStats, now: number): OfflineReward | null {
  if (!s.lastSeen) return null;
  const seconds = Math.min(OFFLINE_MAX_SEC, (now - s.lastSeen) / 1000);
  if (seconds < 60) return null;
  // Nobody advances while the player is away: the party keeps hunting the stage it was left on.
  const foe = createEnemy(s.currentZone, Math.min(lastStage(s.difficulty), s.stageInZone), s.difficulty, false, () => 0.5);
  const dps = stats.atk * stats.atkSpeed * (1 + (stats.critRate / 100) * (stats.critDmg / 100 - 1));
  // Half speed while away; 2s between fights keeps strong heroes from farming thousands per minute.
  const kills = (seconds / (foe.maxHp / dps + 2)) * 0.5;
  return {
    seconds,
    gold: Math.floor(stats.totalRentPerSec * seconds * 0.5 + kills * foe.gold * stats.goldGainMult),
    xp: Math.floor(kills * foe.xp * stats.xpMult),
  };
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);

const isItem = (i: unknown): i is Item => {
  const it = i as Item;
  return (
    !!it &&
    typeof it.id === 'string' &&
    it.slot in SLOT_MAIN &&
    RARITY_ORDER.includes(it.rarity) &&
    [it.power, it.atk, it.hp].every(Number.isFinite) &&
    Array.isArray(it.affixes)
  );
};

function readPlace(raw: Partial<Place>, difficulty: number): Place {
  const maxUnlockedZone = Math.min(ZONES.length - 1, Math.floor(num(raw.maxUnlockedZone, 0)));
  const stageInZone = Math.min(bossStage(difficulty), Math.max(1, Math.floor(num(raw.stageInZone, 1))));
  return {
    maxUnlockedZone,
    currentZone: Math.min(maxUnlockedZone, Math.floor(num(raw.currentZone, 0))),
    stageInZone,
    bossesDefeated: Array.isArray(raw.bossesDefeated) ? raw.bossesDefeated.filter((z) => ZONES.some((d) => d.id === z)) : [],
    // Saves from when a zone had only 5 stages may stop mid-zone with a lost boss
    bossFailed: raw.bossFailed === true && stageInZone === lastStage(difficulty),
  };
}

/** Merges any older or damaged save with today's defaults. Saves from before hero levels get a head start. */
export function migrateSave(raw: Partial<SaveState>): SaveState {
  const init = createInitialState();
  const s: SaveState = {
    ...init,
    ...raw,
    buildings: { ...init.buildings, ...raw.buildings },
    npcs: { ...init.npcs, ...raw.npcs },
    equipment: { ...init.equipment, ...raw.equipment },
    heroStats: { ...init.heroStats, ...raw.heroStats },
    skillLevels: { ...init.skillLevels, ...raw.skillLevels },
    relics: { ...init.relics, ...raw.relics },
    codex: { ...raw.codex },
    achievements: { ...raw.achievements },
    bounties: Array.isArray(raw.bounties) ? raw.bounties.filter((b) => BOUNTIES.some((t) => t.goal === b?.goal)) : [],
    inventory: Array.isArray(raw.inventory) ? raw.inventory.filter(isItem) : [],
    equipped: Object.fromEntries(Object.entries(raw.equipped ?? {}).filter(([, i]) => isItem(i))),
    nickname: typeof raw.nickname === 'string' && raw.nickname.trim() ? raw.nickname.trim().slice(0, 14) : init.nickname,
    shop: {
      adFree: Boolean(raw.shop?.adFree),
      monthlyPass: Boolean(raw.shop?.monthlyPass),
      lastMonthlyGemDay: typeof raw.shop?.lastMonthlyGemDay === 'string' ? raw.shop.lastMonthlyGemDay : '',
      starterPack: Boolean(raw.shop?.starterPack),
      growthPass: Boolean(raw.shop?.growthPass),
      growthClaimed: Array.isArray(raw.shop?.growthClaimed) ? raw.shop.growthClaimed : [],
      adCooldowns: { ...init.shop.adCooldowns, ...(raw.shop?.adCooldowns ?? {}) },
    },
  };
  s.gold = num(raw.gold, init.gold);
  s.totalGoldEarned = num(raw.totalGoldEarned, s.gold);
  s.gems = num(raw.gems, 0);
  s.heroXp = num(raw.heroXp, 0);
  s.difficulty = Math.floor(num(raw.difficulty, 0));
  Object.assign(s, readPlace(raw, s.difficulty));
  s.places = Object.fromEntries(
    Object.entries(raw.places ?? {}).flatMap(([d, p]) => (p && num(Number(d), -1) >= 0 ? [[d, readPlace(p, Number(d))]] : []))
  );
  s.bestProgress = Math.max(Math.floor(num(raw.bestProgress, 0)), stageProgress(s));

  if (raw.heroLevel === undefined) {
    const levels = s.maxUnlockedZone * 8;
    s.heroLevel = 1 + levels;
    s.statPoints = levels * STAT_POINTS_PER_LEVEL;
    s.skillPoints = levels;
    s.bossKills = s.bossesDefeated.length;
    s.party = NPCS.filter((n) => s.npcs[n.id]?.recruited).slice(0, PARTY_MAX).map((n) => n.id);
  }
  return fillBounties(s);
}

export const knownSkill = (s: SaveState, id: string) => id !== 'class_ultimate' || s.heroClass !== null;
export const autoSkills = (s: SaveState) => SKILLS.filter((k) => knownSkill(s, k.id));
export const ownedBuildings = (s: SaveState) => BUILDINGS.filter((b) => s.buildings[b.id].level > 0);
