import { BUILDINGS, EQUIPMENT_META, NPCS, RANKS } from '../data/gameData';
import type { BuildingId, DerivedStats, EquipSlot, SaveState } from '../types/game';

export function formatNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs < 1000) return Math.floor(n).toLocaleString('ko-KR');
  if (abs < 1_000_000) return `${(n / 1000).toFixed(abs < 10000 ? 2 : 1)}K`;
  if (abs < 1_000_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (abs < 1_000_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  return `${(n / 1_000_000_000_000).toFixed(2)}T`;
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

export function getNpcUpgradeCost(baseRecruitCost: number, level: number): number {
  return Math.floor(baseRecruitCost * 0.75 * Math.pow(1.45, level - 1));
}

export function computeDerivedStats(
  state: SaveState,
  buffs: { blessing: boolean; goldRush: boolean; frenzy: boolean }
): DerivedStats {
  // Base stats
  let flatAtk = 10 + state.equipment.weapon * 9 + Math.floor(Math.pow(state.equipment.weapon, 1.35) * 2.5);
  let flatHp = 110 + state.equipment.armor * 42 + Math.floor(Math.pow(state.equipment.armor, 1.3) * 10);
  let def = 2 + state.equipment.armor * 4;
  let hpRegen = 2;
  let critRate = 8 + state.equipment.ring * 1.6;
  let critDmg = 160 + state.equipment.ring * 7;
  let skillDmgPct = state.equipment.ring * 8;
  let atkSpeedPct = 0;
  let goldGainPct = state.equipment.cloak * 12;
  let bossDmgPct = 0;

  let atkPct = 0;
  let hpPct = 0;
  let globalRentPct = 0;
  let allStatPct = 0;

  // Building passives
  for (const b of BUILDINGS) {
    const lv = state.buildings[b.id]?.level ?? 0;
    if (lv <= 0) continue;
    const p = b.passivePerLevel;
    if (p.atk) flatAtk += p.atk * lv;
    if (p.hp) flatHp += p.hp * lv;
    if (p.hpRegen) hpRegen += p.hpRegen * lv;
    if (p.skillDmgPct) skillDmgPct += p.skillDmgPct * lv;
    if (p.goldGainPct) goldGainPct += p.goldGainPct * lv;
    if (p.critRate) critRate += p.critRate * lv;
    if (p.allStatPct) allStatPct += p.allStatPct * lv;
  }

  // NPC bonuses (active when recruited; 1.5x when assigned to preferred building; +25% per NPC level)
  const buildingRentBonusPct: Record<BuildingId, number> = {
    shanty: 0,
    tavern: 0,
    forge: 0,
    alchemy: 0,
    bank: 0,
    spire: 0,
    citadel: 0,
  };

  for (const def of NPCS) {
    const st = state.npcs[def.id];
    if (!st || !st.recruited) continue;
    const isAssigned = st.assignedBuilding !== null;
    const isMatched = st.assignedBuilding === def.preferredBuilding;
    // Unassigned NPCs still give 50% passive, assigned give 100%, preferred building gives 150%!
    const assignMult = isMatched ? 1.5 : isAssigned ? 1.0 : 0.5;
    const levelMult = 1 + (st.level - 1) * 0.25;
    const mult = assignMult * levelMult;

    const bn = def.bonus;
    if (bn.rentPct && st.assignedBuilding) {
      buildingRentBonusPct[st.assignedBuilding] += bn.rentPct * mult;
    }
    if (bn.globalRentPct) globalRentPct += bn.globalRentPct * mult;
    if (bn.atkPct) atkPct += bn.atkPct * mult;
    if (bn.hpPct) hpPct += bn.hpPct * mult;
    if (bn.hpRegen) hpRegen += bn.hpRegen * mult;
    if (bn.critRate) critRate += bn.critRate * mult;
    if (bn.critDmg) critDmg += bn.critDmg * mult;
    if (bn.skillDmgPct) skillDmgPct += bn.skillDmgPct * mult;
    if (bn.atkSpeedPct) atkSpeedPct += bn.atkSpeedPct * mult;
    if (bn.goldGainPct) goldGainPct += bn.goldGainPct * mult;
    if (bn.bossDmgPct) bossDmgPct += bn.bossDmgPct * mult;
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
      const globalMult = 1 + globalRentPct / 100;
      const rushMult = buffs.goldRush ? 2 : 1;
      const rent = base * localMult * globalMult * rushMult;
      buildingRents[b.id] = rent;
      totalRentPerSec += rent;
    }
  }

  // Apply temporary combat buffs
  if (buffs.blessing) {
    atkSpeedPct += 50;
    critRate += 25;
  }
  if (buffs.frenzy) {
    atkPct += 45;
    atkSpeedPct += 35;
  }

  const totalStatMult = 1 + allStatPct / 100;
  const atk = Math.floor(flatAtk * (1 + atkPct / 100) * totalStatMult);
  const maxHp = Math.floor(flatHp * (1 + hpPct / 100) * totalStatMult);
  const finalCritRate = Math.min(90, critRate);
  const atkSpeed = Math.min(3.5, 1.05 * (1 + atkSpeedPct / 100));
  const goldGainMult = (1 + goldGainPct / 100) * (buffs.goldRush ? 2 : 1);
  const clickGold = Math.max(
    4,
    Math.floor((4 + state.equipment.cloak * 7 + totalRentPerSec * 0.45) * goldGainMult)
  );

  // Determine rank index
  let rankIndex = 0;
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (state.totalGoldEarned >= RANKS[i].minGoldEarned) {
      rankIndex = i;
      break;
    }
  }

  return {
    maxHp,
    atk,
    def,
    hpRegen,
    critRate: finalCritRate,
    critDmg,
    atkSpeed,
    skillDmgMult: 1 + skillDmgPct / 100,
    goldGainMult,
    bossDmgMult: 1 + bossDmgPct / 100,
    clickGold,
    totalRentPerSec,
    buildingRents,
    buildingSynergies,
    rankIndex,
  };
}
