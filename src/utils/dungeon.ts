import { ZONES } from '../data/gameData';
import { DUNGEON_BOSS, DUNGEON_ENTRIES, DUNGEON_GUARD_HP, DUNGEON_WAVES, DUNGEONS, EXTRA_ENTRIES, EXTRA_ENTRY_GEMS, FIRST_CLEAR_GEMS, FLOOR_STAGES, GOLD_RENT_SEC, PASS_ENTRIES, SKIP_SHARE, type DungeonDef } from '../data/dungeonData';
import type { ConsumableId, DungeonId, DungeonLog, DungeonRun, SaveState } from '../types/game';
import { computeDerivedStats, hasMonthlyPass } from './format';
import type { Enemy } from './rpg';
import { addGold, createEnemy, gainXp, questReward, stageAt, worldPower } from './rpg';

export interface DungeonReward {
  gold: number;
  xp: number;
  gems: number;
  items: Partial<Record<ConsumableId, number>>;
}

export const dungeonDef = (id: DungeonId): DungeonDef => DUNGEONS.find((d) => d.id === id)!;
/** Entries come back at the player's own midnight. */
export const dayKey = (now: number): string => new Date(now).toLocaleDateString('sv-SE');
export const bestFloor = (s: SaveState, id: DungeonId): number => s.dungeons[id]?.best ?? 0;
/** The floor to fight next. Entries are few, so floors far too easy for the player are passed over. */
export const nextFloor = (s: SaveState, id: DungeonId): number => Math.max(bestFloor(s, id) + 1, Math.floor((s.bestProgress / FLOOR_STAGES) * SKIP_SHARE));
/** The dungeon's log as it stands today: yesterday's entries no longer count. */
const today = (s: SaveState, id: DungeonId, now: number): Required<DungeonLog> => {
  const day = dayKey(now);
  const log = s.dungeons[id];
  return log?.day === day ? { extra: 0, ...log } : { best: log?.best ?? 0, day, used: 0, extra: 0 };
};
export const entriesMax = (s: SaveState, id: DungeonId, now: number): number =>
  DUNGEON_ENTRIES + (hasMonthlyPass(s, now) ? PASS_ENTRIES : 0) + today(s, id, now).extra;
export const entriesLeft = (s: SaveState, id: DungeonId, now: number): number => Math.max(0, entriesMax(s, id, now) - today(s, id, now).used);
/** One more entry can be bought once the free ones are gone. */
export const extraLeft = (s: SaveState, id: DungeonId, now: number): boolean =>
  isDungeonOpen(s, id) && entriesLeft(s, id, now) < 1 && today(s, id, now).extra < EXTRA_ENTRIES;
export function buyEntry(s: SaveState, id: DungeonId, now: number): SaveState | null {
  if (!extraLeft(s, id, now) || s.gems < EXTRA_ENTRY_GEMS) return null;
  const log = today(s, id, now);
  // A pass that ran out today leaves more entries used than there are; the paid one must still count
  const used = Math.min(log.used, entriesMax(s, id, now));
  return { ...s, gems: s.gems - EXTRA_ENTRY_GEMS, dungeons: { ...s.dungeons, [id]: { ...log, used, extra: log.extra + 1 } } };
}
export const isDungeonOpen = (s: SaveState, id: DungeonId): boolean => worldPower(s.difficulty, s.maxUnlockedZone) >= dungeonDef(id).unlockWorld;

export function dungeonFoe(run: DungeonRun, rng: () => number = Math.random): Enemy {
  const { boss, guardZone } = dungeonDef(run.id);
  const { difficulty, zone, stage } = stageAt((run.floor - 1) * FLOOR_STAGES + FLOOR_STAGES / 2);
  const mob = createEnemy(zone, stage, difficulty, false, () => 0.99);
  const isBoss = run.wave >= DUNGEON_WAVES;
  const guards = ZONES[guardZone].monsters;
  const def = isBoss ? boss : guards[Math.floor(rng() * guards.length)];
  const maxHp = Math.floor(mob.maxHp * (isBoss ? DUNGEON_BOSS.hp : DUNGEON_GUARD_HP));
  return { ...mob, def, name: def.name, hp: maxHp, maxHp, atk: Math.floor(mob.atk * (isBoss ? DUNGEON_BOSS.atk : 1)), speed: isBoss ? 0.75 : mob.speed, isBoss, special: 'dungeon', run };
}

export function dungeonReward(s: SaveState, id: DungeonId, floor: number): DungeonReward {
  const { goldSize = 0, xpSize = 0, items = {} } = dungeonDef(id).reward(floor);
  // Late in the game rent dwarfs what monsters carry, so the vault keeps up with it
  const rent = goldSize > 0 ? computeDerivedStats(s, { blessing: false, goldRush: false, frenzy: false }).totalRentPerSec * GOLD_RENT_SEC : 0;
  return { gold: Math.floor(Math.max(questReward(s, goldSize).gold, rent)), xp: questReward(s, xpSize).xp, gems: floor > bestFloor(s, id) ? FIRST_CLEAR_GEMS : 0, items };
}

/** Pays for a floor, by fight or by sweep, and spends one of today's entries. Null when nothing may be claimed. */
export function winDungeon(s: SaveState, id: DungeonId, floor: number, now: number): { state: SaveState; reward: DungeonReward } | null {
  const best = bestFloor(s, id);
  if (entriesLeft(s, id, now) < 1 || floor < 1 || (floor > best && floor !== nextFloor(s, id)) || !isDungeonOpen(s, id)) return null;
  const reward = dungeonReward(s, id, floor);
  const consumables = { ...s.consumables };
  for (const [item, n] of Object.entries(reward.items) as [ConsumableId, number][]) consumables[item] += n;
  const before = today(s, id, now);
  const log = { ...before, best: Math.max(best, floor), used: before.used + 1 };
  const paid = { ...addGold(s, reward.gold), gems: s.gems + reward.gems, consumables, dungeons: { ...s.dungeons, [id]: log } };
  return { state: gainXp(paid, reward.xp), reward };
}
