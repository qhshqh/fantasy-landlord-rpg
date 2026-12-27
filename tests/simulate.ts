import { BUILDINGS, createInitialState, EQUIPMENT_META, NPCS, ZONES } from '../src/data/gameData';
import { RELIC_DRAW_GEMS, RELICS, rollRelic } from '../src/data/rpgData';
import type { EquipSlot, HeroStat, RelicId, SaveState } from '../src/types/game';
import { computeDerivedStats, getBuildingCost, getBuildingUnlockedSlots, getEquipCost, getNpcMaxLevel, getNpcUpgradeCost } from '../src/utils/format';
import { autoChoice, boxesFrom, harvest, openBox, settleBox, startRaid, trialBoss, winRaid } from '../src/utils/estate';
import * as rpg from '../src/utils/rpg';

const RAID_EVERY_SEC = 750;
const CHORES_EVERY_SEC = 1800;
const NO_BUFFS = { blessing: false, goldRush: false, frenzy: false };

export function seededRng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** Always buys the cheapest thing it can afford, like a casual idle player. */
function spend(s: SaveState, relicRng: () => number): SaveState {
  for (let guard = 0; guard < 200; guard++) {
    const options: { cost: number; apply: (x: SaveState) => SaveState }[] = [];
    for (const slot of Object.keys(EQUIPMENT_META) as EquipSlot[]) {
      options.push({
        cost: getEquipCost(slot, s.equipment[slot]),
        apply: (x) => ({ ...x, equipment: { ...x.equipment, [slot]: x.equipment[slot] + 1 } }),
      });
    }
    for (const b of BUILDINGS.filter((d) => rpg.isContentUnlocked(s, d.unlockZone))) {
      const cur = s.buildings[b.id];
      options.push({
        cost: getBuildingCost(b.id, cur.level),
        apply: (x) => ({ ...x, buildings: { ...x.buildings, [b.id]: { ...cur, level: cur.level + 1 } } }),
      });
    }
    for (const n of NPCS.filter((d) => rpg.isContentUnlocked(s, d.unlockZone))) {
      const cur = s.npcs[n.id];
      const home = s.buildings[n.preferredBuilding];
      const canMove = !cur.assignedBuilding && home.assignedNpcIds.length < getBuildingUnlockedSlots(n.preferredBuilding, home.level);
      if (cur.recruited && canMove) {
        s = {
          ...s,
          npcs: { ...s.npcs, [n.id]: { ...cur, assignedBuilding: n.preferredBuilding } },
          buildings: { ...s.buildings, [n.preferredBuilding]: { ...home, assignedNpcIds: [...home.assignedNpcIds, n.id] } },
        };
      }
      if (cur.level >= getNpcMaxLevel(n)) continue;
      options.push({
        cost: cur.recruited ? getNpcUpgradeCost(n.recruitCost, cur.level) : n.recruitCost,
        apply: (x) => ({ ...x, npcs: { ...x.npcs, [n.id]: { ...x.npcs[n.id], recruited: true, level: cur.recruited ? cur.level + 1 : 1 } } }),
      });
    }
    const best = options.sort((a, b) => a.cost - b.cost)[0];
    if (best.cost > s.gold) break;
    s = best.apply({ ...s, gold: s.gold - best.cost });
  }
  const stats: HeroStat[] = ['str', 'vit', 'agi', 'int', 'luk'];
  while (s.statPoints > 0) {
    const key = stats[s.statPoints % 5];
    s = { ...s, statPoints: s.statPoints - 1, heroStats: { ...s.heroStats, [key]: s.heroStats[key] + 1 } };
  }
  while (s.gems >= RELIC_DRAW_GEMS) {
    const id = rollRelic(s.relics, 'common', relicRng);
    if (!id) break;
    s = { ...s, gems: s.gems - RELIC_DRAW_GEMS, relics: { ...s.relics, [id]: (s.relics[id] ?? 0) + 1 } };
  }
  if (s.heroLevel >= 10 && !s.heroClass) s = { ...s, heroClass: 'berserker' };
  return rpg.equipBest(s);
}

/** When each promotion trial was first winnable. */
export interface Trial {
  level: number;
  minutes: number;
  fightSec: number;
}

export interface Milestone {
  world: number;
  minutes: number;
  level: number;
  fightSec: number;
  atk: number;
  rent: number;
  progress: number;
}

/** Plays with averaged damage instead of the real-time loop. Returns when each zone boss first fell. */
export function simulate(maxMinutes: number, targetWorld: number, seed = 7): { milestones: Milestone[]; trials: Trial[]; state: SaveState } {
  const rng = seededRng(seed);
  const relicRng = seededRng(seed + 1);
  let s = rpg.migrateSave(createInitialState());
  let t = 0;
  let stage = 1;
  let kills = 0;
  let farm = 0;
  let nextRaid = RAID_EVERY_SEC;
  let nextChores = CHORES_EVERY_SEC;
  const milestones: Milestone[] = [];
  const trials: Trial[] = [];
  while (t < maxMinutes * 60 && milestones.length < targetWorld) {
    s = spend(s, relicRng);
    const stats = computeDerivedStats(s, NO_BUFFS);
    const foe = rpg.createEnemy(s.currentZone, stage, s.difficulty, false, rng);
    const crit = 1 + (stats.critRate / 100) * (stats.critDmg / 100 - 1);
    const recruited = rpg.goalValue(s, 'recruited');
    const skillRate = (2.8 / 5 + 5 / 9 + (2.2 + 0.95 * recruited) / 18 + (s.heroClass ? 10 / 30 : 0)) / stats.cooldownMult;
    const partyRate = Math.min(3, recruited) * 0.19;
    const skillLevel = 1 + Math.min(19, s.heroLevel / 5) * 0.12;
    const duel = (e: rpg.Enemy) => {
      const dps = stats.atk * crit * (stats.atkSpeed + partyRate + skillRate * stats.skillDmgMult * skillLevel) * (e.isBoss ? stats.bossDmgMult : 1);
      const fight = Math.max(0.5, e.maxHp / dps);
      const taken = e.atk * e.speed * (e.isBoss ? 1.5 : 1) * fight;
      return { fight, lost: taken > stats.maxHp + (stats.hpRegen + (stats.maxHp * 0.45) / 14) * fight };
    };
    const judge = trialBoss(s);
    const trial = judge && duel(judge);
    if (trial && !trial.lost) {
      s = rpg.promote(s);
      t += trial.fight;
      trials.push({ level: s.heroLevel, minutes: Math.round(t / 6) / 10, fightSec: Math.round(trial.fight) });
    }
    const { fight, lost } = duel(foe);
    t += fight + 0.6;
    s = rpg.addRent(s, stats.totalRentPerSec * (fight + 0.6));
    if (lost) {
      stage = rpg.retreatStage({ ...s, stageInZone: stage });
      farm = 15;
      t += 2;
      continue;
    }
    s = rpg.gainXp(rpg.addGold(s, foe.gold * stats.goldGainMult), foe.xp * stats.xpMult);
    s = { ...s, monstersKilled: s.monstersKilled + 1, elitesKilled: s.elitesKilled + (foe.elite ? 1 : 0), bossKills: s.bossKills + (foe.isBoss ? 1 : 0) };
    if (rng() < rpg.dropChance(foe, stats.dropMult)) {
      const source = foe.isBoss ? 'boss' : foe.elite ? 'elite' : 'normal';
      s = rpg.addItem(s, rpg.rollItem(rpg.worldPower(s.difficulty, s.currentZone), source, rng)).state;
      s = rpg.equipBest(s);
      if (s.inventory.length > 30) s = rpg.sellItems(s, s.inventory.map((i) => i.id));
    }
    s = { ...s, gateBoxes: s.gateBoxes + boxesFrom(foe, rng) };
    while (s.gateBoxes > 0) {
      s = openBox(s, rng).state;
      if (s.boxItem) s = settleBox(s, autoChoice(s, s.boxItem));
    }
    if (t >= nextRaid) {
      nextRaid = t + RAID_EVERY_SEC;
      s = startRaid({ ...s, stageInZone: stage }, 0, rng);
      s = winRaid(s, 60_000, rng)?.state ?? s;
    }
    if (t >= nextChores) {
      nextChores = t + CHORES_EVERY_SEC;
      s = harvest(s, BUILDINGS.map((b) => b.id), t * 1000).state;
      // Free forging goes to the piece that would cost the most
      const slots = Object.keys(EQUIPMENT_META) as EquipSlot[];
      const dearest = slots.reduce((a, b) => (getEquipCost(b, s.equipment[b]) > getEquipCost(a, s.equipment[a]) ? b : a));
      const free = s.consumables.forgeStone + s.consumables.highStone * 3;
      s = { ...s, equipment: { ...s.equipment, [dearest]: s.equipment[dearest] + free }, consumables: { ...s.consumables, forgeStone: 0, highStone: 0 } };
    }
    s = rpg.claimQuest(s, rng).state;
    if (foe.isBoss) {
      milestones.push({ world: rpg.worldPower(s.difficulty, s.currentZone) + 1, minutes: Math.round(t / 6) / 10, level: s.heroLevel, fightSec: Math.round(fight), atk: stats.atk, rent: s.rentCollected, progress: rpg.stageProgress({ ...s, stageInZone: stage }) });
      s = { ...s, gems: s.gems + 10, bossesDefeated: [...s.bossesDefeated, s.currentZone] };
      stage = 1;
      if (s.currentZone + 1 < ZONES.length) s = { ...s, currentZone: s.currentZone + 1, maxUnlockedZone: s.currentZone + 1 };
      else s = { ...s, difficulty: s.difficulty + 1, currentZone: 0, maxUnlockedZone: 0, bossesDefeated: [] };
    } else {
      farm--;
      kills = (kills + 1) % rpg.KILLS_PER_STAGE;
      if (kills === 0) stage = rpg.nextStage({ ...s, stageInZone: stage, bossFailed: farm > 0 });
    }
  }
  return { milestones, trials, state: s };
}
