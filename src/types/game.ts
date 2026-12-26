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
  | 'shanty'
  | 'tavern'
  | 'forge'
  | 'alchemy'
  | 'bank'
  | 'spire'
  | 'citadel';

export type SkillId = 'golden_slash' | 'crimson_meteor' | 'lords_blessing' | 'allied_frenzy';

export type EquipSlot = 'weapon' | 'armor' | 'ring' | 'cloak';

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
  goldGainPct?: number;   // +X% monster & click gold
  bossDmgPct?: number;    // +X% boss damage
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  race: RaceId;
  rarity: Rarity;
  preferredBuilding: BuildingId;
  recruitCost: number;
  unlockZone: number; // 0-indexed zone required to see/recruit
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
  unlockZone: number;
  baseCost: number;
  costScale: number;
  baseRent: number;
  passiveDesc: string;
  accentColor: string;
  maxSlots: number;
  // Passive per level
  passivePerLevel: {
    atk?: number;
    hp?: number;
    hpRegen?: number;
    skillDmgPct?: number;
    goldGainPct?: number;
    critRate?: number;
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
  type: 'slime' | 'rat' | 'goblin' | 'wolf' | 'ent' | 'golem' | 'knight' | 'dragon';
  color: string;
  accent: string;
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
  minGoldEarned: number;
  cloakColor: string;
  hasCrown?: boolean;
}

export interface FantasyEventChoice {
  label: string;
  effectText: string;
  goldMult?: number; // multiplier of current rent*20 or flat
  healPct?: number;
  buffSeconds?: number;
  buffType?: 'frenzy' | 'goldRush';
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
}

export interface NpcState {
  recruited: boolean;
  level: number;
  assignedBuilding: BuildingId | null;
}

export interface SaveState {
  gold: number;
  totalGoldEarned: number;
  gems: number;
  currentZone: number;
  maxUnlockedZone: number;
  stageInZone: number; // 1..5, or 6 = boss
  bossesDefeated: number[];
  buildings: Record<BuildingId, BuildingState>;
  npcs: Record<string, NpcState>;
  equipment: Record<EquipSlot, number>;
  autoSkill: boolean;
  muted: boolean;
  clicks: number;
  monstersKilled: number;
}

export interface DerivedStats {
  maxHp: number;
  atk: number;
  def: number;
  hpRegen: number;
  critRate: number;
  critDmg: number;
  atkSpeed: number; // attacks per second
  skillDmgMult: number;
  goldGainMult: number;
  bossDmgMult: number;
  clickGold: number;
  totalRentPerSec: number;
  buildingRents: Record<BuildingId, number>;
  buildingSynergies: Record<BuildingId, { uniqueRaces: number; raceBonusPct: number; matchCount: number }>;
  rankIndex: number;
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
  kind: 'slash' | 'meteor' | 'blessing' | 'frenzy' | 'hit' | 'coin';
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
  heroHurtAnim: number;
  enemyName: string;
  enemyType: MonsterDef['type'];
  enemyColor: string;
  enemyAccent: string;
  enemyIsBoss: boolean;
  enemyHp: number;
  enemyMaxHp: number;
  enemyAttackAnim: number;
  enemyHurtAnim: number;
  zoneId: number;
  stageInZone: number;
  rankIndex: number;
  allyNpcs: { id: string; race: RaceId; color: string; name: string; attackAnim: number }[];
  blessingActive: boolean;
  goldRushActive: boolean;
  floatingTexts: FloatingText[];
  vfx: VfxEffect[];
}
