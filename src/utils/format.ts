import { BUILDINGS, EQUIPMENT_META, NPCS } from '../data/gameData';
import { ELIXIR_BOSS_MULT, LEASES, RAID_RENT_MULT, TREND_RENT_MULT, type TrendDef } from '../data/estateData';
import {
  CLASS_TIER_MULT,
  CLASSES,
  CODEX_STEPS,
  HERO_STATS,
  LEGENDS,
  NPC_MAX_LEVEL,
  RELICS,
} from '../data/rpgData';
import type {
  BuildingId,
  DerivedStats,
  EquipSlot,
  HeroStat,
  NpcBonus,
  NpcDef,
  RelicId,
  SaveState,
} from '../types/game';
import { isEn } from '../i18n/lang';

const FORGE_ITEM_BONUS = 0.04; // each forge level also strengthens the item worn in that slot

const KO_UNITS: [number, string][] = [
  [1e20, '해'],
  [1e16, '경'],
  [1e12, '조'],
  [1e8, '억'],
  [1e4, '만'],
];

const EN_UNITS: [number, string][] = [
  [1e18, 'Qi'],
  [1e15, 'Qa'],
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
];

export function formatNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1e24) return n.toExponential(2).replace('e+', 'e');
  const en = isEn();
  const units = en ? EN_UNITS : KO_UNITS;
  const unit = units.find(([size]) => n >= size);
  if (!unit) return Math.floor(n).toLocaleString(en ? 'en-US' : 'ko-KR');
  const value = n / unit[0];
  return `${value.toFixed(value < 10 ? 2 : value < 100 ? 1 : 0)}${unit[1]}`;
}

export function getBuildingCost(id: BuildingId, level: number): number {
  const def = BUILDINGS.find((b) => b.id === id)!;
  return Math.floor(def.baseCost * Math.pow(def.costScale, level));
}

export function getBuildingUnlockedSlots(id: BuildingId, level: number): number {
  const def = BUILDINGS.find((b) => b.id === id)!;
  if (level <= 0) return 0;
  if (level >= 10) return Math.min(def.maxSlots, 3);
  if (level >= 4) return Math.min(def.maxSlots, 2);
  return 1;
}

export function getEquipCost(slot: EquipSlot, level: number): number {
  const meta = EQUIPMENT_META[slot];
  return Math.floor(meta.baseCost * Math.pow(meta.costScale, level));
}

export function getEquipTierName(slot: EquipSlot, level: number): string {
  const tiers = EQUIPMENT_META[slot].tiers;
  const idx = Math.min(tiers.length - 1, Math.floor(level / 5));
  return tiers[idx];
}

/** Total price of the next levels bought in one go. */
export const bulkCost = (costAt: (level: number) => number, level: number, levels: number): number =>
  Array.from({ length: levels }, (_, i) => costAt(level + i)).reduce((sum, cost) => sum + cost, 0);

export function getNpcUpgradeCost(baseRecruitCost: number, level: number): number {
  return Math.floor(baseRecruitCost * 0.75 * Math.pow(1.45, level - 1));
}

const NPC_LEVEL_GROWTH = 0.25; // every level adds this share of the level 1 bonus
const npcLevelMult = (level: number) => 1 + (level - 1) * NPC_LEVEL_GROWTH;
export const getNpcMaxLevel = (npc: NpcDef): number => NPC_MAX_LEVEL[npc.rarity];

/** The guild member's bonus line with the numbers it has grown to at this level. */
/** 299.2 -> "5:00" */
export const clock = (seconds: number): string => {
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const npcBonusText = (npc: NpcDef, level: number): string =>
  npc.bonusDesc.replace(/[\d.]+/g, (n) => String(Math.round(Number(n) * npcLevelMult(level) * 10) / 10));

export const hasMonthlyPass = (s: SaveState, now = Date.now()): boolean => (s.shop?.monthlyUntil ?? 0) > now;

export function computeDerivedStats(
  state: SaveState,
  buffs: { blessing: boolean; goldRush: boolean; frenzy: boolean; elixir?: boolean; food?: boolean; study?: boolean; trend?: TrendDef }
): DerivedStats {
  const forge = state.equipment;
  const codexSteps = Object.values(state.codex).reduce(
    (n, kills) => n + CODEX_STEPS.filter((step) => kills >= step).length,
    0
  );
  const achievementTiers = Object.values(state.achievements).reduce((a, b) => a + b, 0);

  // Every percentage-style bonus in the game lands in this one table.
  const pct: Required<NpcBonus> = {
    rentPct: 0,
    globalRentPct: 0,
    atkPct: codexSteps * 0.5 + achievementTiers,
    hpPct: achievementTiers,
    hpRegen: 2 + forge.helm * 2,
    critRate: 5 + forge.ring * 0.1,
    critDmg: 160 + forge.ring * 7 + forge.boots * 3,
    skillDmgPct: forge.ring * 8,
    atkSpeedPct: forge.boots * 1.2,
    goldGainPct: forge.cloak * 12 + codexSteps,
    bossDmgPct: 0,
    xpPct: 0,
    dropPct: 0,
  };
  const addBonus = (bonus: NpcBonus, mult = 1) => {
    for (const key of Object.keys(bonus) as (keyof NpcBonus)[]) pct[key] += (bonus[key] ?? 0) * mult;
  };

  let flatAtk = 10 + (state.heroLevel - 1) * 2 + forge.weapon * 9 + Math.floor(Math.pow(forge.weapon, 1.35) * 2.5);
  let flatHp = 110 + (state.heroLevel - 1) * 12 + forge.armor * 50 + forge.helm * 20 + Math.floor(Math.pow(forge.armor, 1.3) * 10);
  let allStatPct = 0;

  // Worn items
  for (const [slot, item] of Object.entries(state.equipped) as [EquipSlot, SaveState['inventory'][number]][]) {
    const mult = 1 + forge[slot] * FORGE_ITEM_BONUS;
    flatAtk += item.atk * mult;
    flatHp += item.hp * mult;
    for (const a of item.affixes) addBonus({ [a.stat]: a.value });
  }

  // Hero stats, class, relics, and permanent BM pass bonuses
  for (const key of Object.keys(HERO_STATS) as HeroStat[]) addBonus(HERO_STATS[key].bonus, state.heroStats[key]);
  for (const key of Object.keys(RELICS) as RelicId[]) addBonus(RELICS[key].bonus, state.relics[key]);
  if (state.shop?.adFree) pct.globalRentPct += 15;
  if (hasMonthlyPass(state)) {
    pct.globalRentPct += 10;
    pct.xpPct += 15;
  }
  if (state.shop?.starterPack) pct.atkPct += 20;
  const heroClass = state.heroClass ? CLASSES[state.heroClass] : null;
  const tierMult = CLASS_TIER_MULT[state.classTier];
  if (heroClass) addBonus(heroClass.bonus, tierMult);

  // Building passives
  for (const b of BUILDINGS) {
    // A lease policy scales the whole passive, so it can stand in for the level
    const lv = (state.buildings[b.id]?.level ?? 0) * LEASES[state.buildings[b.id]?.lease ?? 'stable'].passive;
    if (lv <= 0) continue;
    const { atk = 0, hp = 0, allStatPct: all = 0, ...rest } = b.passivePerLevel;
    flatAtk += atk * lv;
    flatHp += hp * lv;
    allStatPct += all * lv;
    addBonus(rest, lv);
  }

  // NPC bonuses (active when recruited; 1.5x when assigned to preferred building; grows with NPC level)
  const buildingRentBonusPct = Object.fromEntries(BUILDINGS.map((b) => [b.id, 0])) as Record<BuildingId, number>;

  for (const npc of NPCS) {
    const st = state.npcs[npc.id];
    if (!st || !st.recruited) continue;
    // Unassigned NPCs still give 50% passive, assigned give 100%, preferred building gives 150%!
    const assignMult = st.assignedBuilding === npc.preferredBuilding ? 1.5 : st.assignedBuilding ? 1.0 : 0.5;
    const mult = assignMult * npcLevelMult(st.level);
    const { rentPct = 0, ...rest } = npc.bonus;
    if (st.assignedBuilding) buildingRentBonusPct[st.assignedBuilding] += rentPct * mult;
    addBonus(rest, mult);
  }

  // Calculate per-building rent & multi-race synergy
  const buildingRents = {} as Record<BuildingId, number>;
  const buildingSynergies = {} as Record<
    BuildingId,
    { uniqueRaces: number; raceBonusPct: number; matchCount: number }
  >;

  let totalRentPerSec = 0;

  for (const b of BUILDINGS) {
    const bState = state.buildings[b.id];
    const lv = bState?.level ?? 0;
    const assigned = bState?.assignedNpcIds ?? [];
    const raceSet = new Set<string>();
    let matchCount = 0;

    for (const npcId of assigned) {
      const def = NPCS.find((n) => n.id === npcId);
      if (def) {
        raceSet.add(def.race);
        if (def.preferredBuilding === b.id) matchCount++;
      }
    }

    const uniqueRaces = raceSet.size;
    // Multi-race cosmopolitan synergy: 2+ unique races -> +20% per unique race!
    const raceBonusPct = uniqueRaces >= 2 ? uniqueRaces * 20 : 0;
    buildingSynergies[b.id] = { uniqueRaces, raceBonusPct, matchCount };

    if (lv <= 0) {
      buildingRents[b.id] = 0;
    } else {
      const base = b.baseRent * lv * (1 + Math.floor(lv / 5) * 0.25);
      const localMult = 1 + (buildingRentBonusPct[b.id] + raceBonusPct) / 100;
      const globalMult = 1 + pct.globalRentPct / 100;
      const rushMult = buffs.goldRush ? 2 : 1;
      const trendMult = buffs.trend?.buildings.includes(b.id) ? TREND_RENT_MULT : 1;
      const raidMult = state.raid?.buildingId === b.id ? RAID_RENT_MULT : 1;
      const rent = base * localMult * globalMult * rushMult * trendMult * raidMult * LEASES[bState.lease ?? 'stable'].rent;
      buildingRents[b.id] = rent;
      totalRentPerSec += rent;
    }
  }

  // Apply temporary combat buffs
  if (buffs.blessing) {
    pct.atkSpeedPct += 50;
    pct.critRate += 10;
  }
  if (buffs.frenzy) {
    pct.atkPct += 45;
    pct.atkSpeedPct += 35;
  }

  const totalStatMult = 1 + allStatPct / 100;
  const atk = Math.floor(flatAtk * (1 + pct.atkPct / 100) * totalStatMult);
  const maxHp = Math.floor(flatHp * (1 + pct.hpPct / 100) * totalStatMult);
  const finalCritRate = Math.min(90, pct.critRate);
  const atkSpeed = Math.min(3.5, 1.05 * (1 + pct.atkSpeedPct / 100));
  const goldGainMult = (1 + pct.goldGainPct / 100) * (buffs.goldRush ? 2 : 1);

  return {
    maxHp,
    atk,
    hpRegen: pct.hpRegen * (buffs.food ? 2 : 1),
    critRate: finalCritRate,
    critDmg: pct.critDmg,
    atkSpeed,
    skillDmgMult: 1 + pct.skillDmgPct / 100,
    goldGainMult,
    bossDmgMult: (1 + pct.bossDmgPct / 100) * (buffs.elixir ? ELIXIR_BOSS_MULT : 1),
    totalRentPerSec,
    buildingRents,
    buildingSynergies,
    rankIndex: state.rank,
    xpMult: (1 + pct.xpPct / 100) * (buffs.study ? 2 : 1),
    dropMult: 1 + pct.dropPct / 100,
    cooldownMult: (1 - (state.relics.hourglass ?? 0) * 0.01) * (1 - (heroClass?.cooldownPct ?? 0) / 100),
    powers: (Object.keys(LEGENDS) as EquipSlot[])
      .filter((slot) => state.equipped[slot]?.rarity === 'legendary')
      .map((slot) => LEGENDS[slot].power),
  };
}
