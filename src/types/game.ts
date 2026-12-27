export type RaceId =
  | 'human'
  | 'dwarf'
  | 'elf'
  | 'goblin'
  | 'orc'
  | 'beastkin'
  | 'demon'
  | 'undead'
  | 'dragonkin';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export type BuildingId =
  | 'dock'
  | 'arcade'
  | 'hotel'
  | 'gatelab'
  | 'arena'
  | 'skytower'
  | 'palace'
  | 'shanty'
  | 'tavern'
  | 'forge'
  | 'alchemy'
  | 'bank'
  | 'spire'
  | 'citadel';

export type DungeonId = 'vault' | 'training' | 'quarry' | 'ruins' | 'barracks';
/** Where a dungeon fight stands. Waves count from 1; the last one is the boss. */
export interface DungeonRun {
  id: DungeonId;
  floor: number;
  wave: number;
}
export interface DungeonLog {
  best: number; // highest floor ever cleared
  day: string; // the day `used` counts for
  used: number;
  extra?: number; // entries bought with gems that day
}

export type LeaseId = 'stable' | 'greedy' | 'support';

/** Things buildings make for the hero. */
export type ConsumableId = 'food' | 'forgeStone' | 'highStone' | 'elixir' | 'goldTicket' | 'relicShard' | 'gateKey' | 'contract';

export type SkillId =
  | 'golden_slash'
  | 'crimson_meteor'
  | 'lords_blessing'
  | 'allied_frenzy'
  | 'class_ultimate';

export type EquipSlot = 'weapon' | 'armor' | 'helm' | 'boots' | 'ring' | 'cloak';

/** What the hero visibly wears: the rarity in each filled slot. */
export type Gear = Partial<Record<EquipSlot, Rarity>>;

export type ClassId = 'knight' | 'berserker' | 'mage' | 'shadow';

export type HeroStat = 'str' | 'vit' | 'agi' | 'int' | 'luk';

export type RelicId =
  | 'lighter'
  | 'coin'
  | 'lantern'
  | 'gauntlet'
  | 'deed'
  | 'mask'
  | 'blade'
  | 'safe'
  | 'scale'
  | 'throne'
  | 'spear'
  | 'halo'
  | 'seal'
  | 'grail'
  | 'apple'
  | 'ledger'
  | 'fang'
  | 'tome'
  | 'rabbit'
  | 'whetstone'
  | 'hourglass'
  | 'feather'
  | 'chalice'
  | 'prism'
  | 'crown'
  | 'eye'
  | 'heart'
  | 'orb'
  | 'fruit'
  | 'record'
  | 'goblet'
  | 'charm'
  | 'claw'
  | 'grimoire'
  | 'signet'
  | 'timesand';

export interface RelicPullResult {
  id: RelicId;
  prevLevel: number;
  newLevel: number;
  refunded?: boolean;
}

export type ElitePrefix = 'frenzied' | 'giant' | 'golden' | 'swift';

export type LegendPower = 'thunder' | 'thorns' | 'phoenix' | 'vampire' | 'execute' | 'midas';

export interface RaceInfo {
  id: RaceId;
  name: string;
  color: string;
  trait: string;
}

export interface NpcBonus {
  rentPct?: number;       // +X% to assigned building rent
  globalRentPct?: number; // +X% to all rent
  atkPct?: number;        // +X% hero ATK
  hpPct?: number;         // +X% hero Max HP
  hpRegen?: number;       // +X HP/sec
  critRate?: number;      // +X% crit rate
  critDmg?: number;       // +X% crit damage
  skillDmgPct?: number;   // +X% skill damage
  atkSpeedPct?: number;   // +X% attack speed
  goldGainPct?: number;   // +X% monster gold
  bossDmgPct?: number;    // +X% boss damage
  xpPct?: number;         // +X% experience
  dropPct?: number;       // +X% item drop chance
}

export interface Affix {
  stat: keyof NpcBonus;
  value: number;
}
export interface Item {
  id: string;
  slot: EquipSlot;
  name: string;
  rarity: Rarity;
  power: number; // 0-based strength of the world it dropped from (worldPower)
  atk: number;
  hp: number;
  affixes: Affix[];
  rolled?: Affix[]; // paid for, waiting for the player to take or leave
}

export interface ClassDef {
  id: ClassId;
  tierNames: [string, string, string, string, string];
  desc: string;
  bonus: NpcBonus;
  cooldownPct: number;
  ultName: string;
  ultDesc: string;
  color: string;
}

export type Goal =
  | 'kills'
  | 'elites'
  | 'bosses'
  | 'skills'
  | 'items'
  | 'goldEarned'
  | 'heroLevel'
  | 'buildingLevels'
  | 'ownedBuildings'
  | 'assigned'
  | 'recruited'
  | 'forgeLevels'
  | 'equipped'
  | 'class'
  | 'relicLevels'
  | 'worldIndex';

export interface QuestDef {
  title: string;
  speaker: string;
  race: RaceId;
  story: string;
  goal: Goal;
  target: number;
  goalText: string;
  gems: number;
  item?: Rarity;
}

export interface Bounty {
  goal: Goal;
  target: number;
  start: number; // counter value when the bounty was posted
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  race: RaceId;
  rarity: Rarity;
  preferredBuilding: BuildingId;
  recruitCost: number;
  unlockZone: number; // worldPower the player must have reached to see/recruit
  quote: string;
  bonusDesc: string;
  bonus: NpcBonus;
  combatColor: string;
  combatRole: 'melee' | 'ranged' | 'magic';
}

export interface BuildingDef {
  id: BuildingId;
  name: string;
  subtitle: string;
  unlockZone: number; // worldPower the player must have reached; every 6 make a town
  baseCost: number;
  costScale: number;
  baseRent: number;
  passiveDesc: string;
  accentColor: string;
  maxSlots: number;
  // Passive per level
  passivePerLevel: Omit<NpcBonus, 'rentPct'> & {
    atk?: number;
    hp?: number;
    allStatPct?: number;
  };
}

export interface SkillDef {
  id: SkillId;
  hotkey: string;
  name: string;
  cooldown: number; // seconds
  desc: string;
  color: string;
}

export interface MonsterDef {
  name: string;
  type:
    | 'slime'
    | 'rat'
    | 'goblin'
    | 'wolf'
    | 'ent'
    | 'golem'
    | 'knight'
    | 'dragon'
    | 'bat'
    | 'skeleton'
    | 'mushroom'
    | 'spider'
    | 'wraith'
    | 'imp'
    | 'mimic';
  color: string;
  accent: string;
  weak: SkillId; // this skill deals 1.5x
  isBoss?: boolean;
}

export interface ZoneDef {
  id: number;
  name: string;
  subtitle: string;
  themeBgTop: string;
  themeBgBottom: string;
  groundColor: string;
  baseHp: number;
  baseAtk: number;
  baseGold: number;
  monsters: MonsterDef[];
  boss: MonsterDef;
}

export interface RankDef {
  name: string;
  power: number; // attack power
  progress: number; // most stages ever cleared
  rent: number; // rent collected so far
}

export interface FantasyEventChoice {
  label: string;
  effectText: string;
  goldMult?: number; // multiplier of current rent*20 or flat
  healPct?: number;
  buffSeconds?: number;
  buffType?: 'frenzy' | 'goldRush' | 'study';
  gems?: number;
  item?: boolean;
  elite?: boolean;
}

export interface FantasyEventDef {
  id: string;
  title: string;
  npcName: string;
  race: RaceId;
  desc: string;
  choices: [FantasyEventChoice, FantasyEventChoice];
}

export interface BuildingState {
  level: number;
  assignedNpcIds: string[];
  lease?: LeaseId; // 'stable' until the player picks another
}

/** A building held by raiders until the player wins it back. */
export interface Raid {
  buildingId: BuildingId;
  startedAt: number;
  bossPower: number; // the stageProgress the raid boss is measured on
}

export interface Dispatch {
  rivalId: string;
  npcIds: string[];
  endsAt: number;
}

export interface NpcState {
  recruited: boolean;
  level: number;
  assignedBuilding: BuildingId | null;
}

export type AdBoostKind = 'goldRush' | 'frenzy' | 'freeGems';
export type BmPackId = 'adFree' | 'monthlyPass' | 'starterPack';

export interface ShopState {
  adFree: boolean;
  monthlyUntil: number; // epoch ms when the monthly pass runs out
  lastMonthlyGemDay: string; // YYYY-MM-DD
  starterPack: boolean;
  growthPasses: number[]; // difficulties whose pass is owned
  growthClaimed: number[]; // worlds whose prize was taken
  adCooldowns: Record<AdBoostKind, number>; // epoch ms when available again
  gemPacksBought: number[]; // gem packs whose double first purchase was used
  daily: { day: string; bought: Record<string, number> }; // what was bought today, by good
}

export interface Settings {
  volume: number; // 0..1
  musicVolume: number; // 0..1, 0 is off
  vibrate: boolean;
  damageText: boolean;
  shake: boolean;
  simpleFx: boolean;
  saver: boolean; // half the frames
  tutorial: boolean;
}

/** How far the player is inside one difficulty. */
export type Place = Pick<SaveState, 'currentZone' | 'maxUnlockedZone' | 'stageInZone' | 'bossesDefeated' | 'bossFailed'>;

export interface SaveState {
  nickname: string;
  gold: number;
  totalGoldEarned: number;
  rentCollected: number;
  rank: number; // highest rank reached; never lost again
  gems: number;
  currentZone: number;
  maxUnlockedZone: number;
  stageInZone: number; // 1..lastStage(difficulty), then the boss
  bossesDefeated: number[];
  buildings: Record<BuildingId, BuildingState>;
  npcs: Record<string, NpcState>;
  equipment: Record<EquipSlot, number>;
  autoSkill: boolean;
  muted: boolean;
  monstersKilled: number;
  // Hero growth
  heroLevel: number;
  heroXp: number;
  statPoints: number;
  heroStats: Record<HeroStat, number>;
  heroClass: ClassId | null;
  classTier: number; // promotions won, 0..4
  skillPoints: number;
  skillLevels: Record<SkillId, number>;
  // Loot
  inventory: Item[];
  equipped: Partial<Record<EquipSlot, Item>>;
  autoSell: 'off' | Rarity; // sells drops of this rarity and below
  // Party, relics, progress
  party: string[];
  relics: Record<RelicId, number>;
  wishRelic: RelicId | null; // the legendary picked for the limited summon
  codex: Record<string, number>; // monster name -> kills
  questIndex: number;
  bounties: Bounty[];
  achievements: Record<string, number>; // id -> claimed tiers
  autoAdvance: boolean;
  bestProgress: number; // most stages ever cleared; ranks the player
  bossFailed: boolean; // lost to this zone boss; hunt the last stage until a rematch
  difficulty: number;
  // Gate boxes
  gateBoxes: number;
  boxesOpened: number;
  boxItem: Item | null; // out of its box, waiting for the player to wear or sell it
  autoBox: boolean;
  // Town
  raid: Raid | null;
  harvest: Partial<Record<BuildingId, number>>; // when each building was last emptied
  consumables: Record<ConsumableId, number>;
  dispatch: Dispatch | null;
  rankPoints: number;
  dungeons: Partial<Record<DungeonId, DungeonLog>>;
  // Counters
  elitesKilled: number;
  bossKills: number;
  skillsCast: number;
  itemsFound: number;
  lastSeen: number; // epoch ms, for offline rewards
  shop: ShopState;
  settings: Settings;
  tutorials: string[]; // ids already shown or skipped
}

export interface DerivedStats {
  maxHp: number;
  atk: number;
  hpRegen: number;
  critRate: number;
  critDmg: number;
  atkSpeed: number; // attacks per second
  skillDmgMult: number;
  goldGainMult: number;
  bossDmgMult: number;
  totalRentPerSec: number;
  buildingRents: Record<BuildingId, number>;
  buildingSynergies: Record<BuildingId, { uniqueRaces: number; raceBonusPct: number; matchCount: number }>;
  rankIndex: number;
  xpMult: number;
  dropMult: number;
  cooldownMult: number;
  powers: LegendPower[];
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  vy: number;
}

export interface VfxEffect {
  id: number;
  kind:
    | 'slash'
    | 'meteor'
    | 'blessing'
    | 'frenzy'
    | 'hit'
    | 'coin'
    | 'death' // enemy bursts apart (x,y = enemy center)
    | 'loot' // item drops; color = rarity color
    | 'levelup' // pillar of light on the hero
    | 'thunder' // lightning bolt on the enemy
    | 'ult_knight'
    | 'ult_berserker'
    | 'ult_mage'
    | 'ult_shadow';
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface BattleSnapshot {
  heroHp: number;
  heroMaxHp: number;
  heroAttackAnim: number; // 0..1
  heroNext: number; // seconds until the hero's next blow
  heroHurtAnim: number;
  enemyName: string;
  enemyType: MonsterDef['type'];
  enemyColor: string;
  enemyAccent: string;
  enemyIsBoss: boolean;
  enemyHp: number;
  enemyMaxHp: number;
  enemyAttackAnim: number;
  enemyNext: number;
  enemyHurtAnim: number;
  zoneId: number;
  dungeon: DungeonId | null; // fought here instead of in the zone
  stageInZone: number;
  rankIndex: number;
  enemyElite: ElitePrefix | null;
  enemyCharge: number; // 0 = idle, rises to 1 while a heavy attack is being wound up
  enemyEnraged: boolean; // boss below 50% HP
  enemyBurning: boolean;
  enemySpawnAnim: number; // 1 right after spawn -> 0
  frenzyActive: boolean;
  heroClass: ClassId | null;
  heroTier: number; // class tier 0..4
  gear: Gear;
  shake: number; // 0..1 screen shake strength
  difficulty: number;
  allyNpcs: {
    id: string;
    race: RaceId;
    color: string;
    name: string;
    role: NpcDef['combatRole'];
    attackAnim: number;
    next: number;
  }[];
  blessingActive: boolean;
  goldRushActive: boolean;
  floatingTexts: FloatingText[];
  vfx: VfxEffect[];
}
