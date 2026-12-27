import { NPCS, ZONES } from '../data/gameData';
import * as D from '../data/estateData';
import type { SpecialFight, TrendDef } from '../data/estateData';
import { RARITY_ORDER, TRIALS } from '../data/rpgData';
import type { BuildingId, ConsumableId, Item, NpcDef, Rarity, SaveState } from '../types/game';
import { computeDerivedStats } from './format';
import { addGold, addItem, createEnemy, isUpgrade, itemScore, ownedBuildings, pickWeighted, questReward, rollItem, sellPrice, stageAt, stageProgress, stow, trialReady, worldPower } from './rpg';
import type { Enemy } from './rpg';

type Rng = () => number;
const NO_BUFFS = { blessing: false, goldRush: false, frenzy: false };
const furthest = (s: SaveState) => worldPower(s.difficulty, s.maxUnlockedZone);

/* ---------- Gate boxes ---------- */

export type BoxPrize = { kind: 'item'; item: Item } | { kind: 'gold' | 'gems'; amount: number };

export const boxLevel = (opened: number): number => D.BOX_LEVELS.filter((n) => opened >= n).length;
export const boxWeights = (level: number): Record<Rarity, number> =>
  Object.fromEntries(RARITY_ORDER.map((r) => [r, D.BOX_BASE_WEIGHTS[r] + D.BOX_LEVEL_WEIGHTS[r] * (level - 1)])) as Record<Rarity, number>;

export function boxesFrom(foe: Pick<Enemy, 'isBoss' | 'elite'>, rng: Rng = Math.random): number {
  if (foe.isBoss) return D.BOX_DROPS.boss;
  return foe.elite ? D.BOX_DROPS.elite : Number(rng() < D.BOX_DROPS.normal);
}

/** Opens one box. An item waits in `boxItem` until the player decides, so closing the game never loses it. */
export function openBox(s: SaveState, rng: Rng = Math.random): { state: SaveState; prize: BoxPrize | null } {
  if (s.gateBoxes < 1 || s.boxItem) return { state: s, prize: null };
  const level = boxLevel(s.boxesOpened);
  const next = { ...s, gateBoxes: s.gateBoxes - 1, boxesOpened: s.boxesOpened + 1 };
  const roll = rng();
  if (roll < D.BOX_GOLD_CHANCE) {
    const amount = questReward(s, D.BOX_GOLD_SIZE).gold;
    return { state: addGold(next, amount), prize: { kind: 'gold', amount } };
  }
  if (roll < D.BOX_GOLD_CHANCE + D.BOX_GEM_CHANCE) {
    const amount = 1 + Math.floor(rng() * D.BOX_GEMS_MAX);
    return { state: { ...next, gems: next.gems + amount }, prize: { kind: 'gems', amount } };
  }
  const item = rollItem(furthest(s), pickWeighted(boxWeights(level), rng), rng);
  return { state: { ...next, itemsFound: next.itemsFound + 1, boxItem: item }, prize: { kind: 'item', item } };
}

/** Settles the item that came out of the last box. What the hero wore goes to the bag. */
export function settleBox(s: SaveState, choice: 'equip' | 'sell' | 'keep'): SaveState {
  const item = s.boxItem;
  if (!item) return s;
  const next = { ...s, boxItem: null };
  if (choice === 'sell') return addGold(next, sellPrice(item));
  if (choice === 'keep') return stow(next, item).state;
  const worn = s.equipped[item.slot];
  const dressed = { ...next, equipped: { ...s.equipped, [item.slot]: item } };
  return worn ? stow(dressed, worn).state : dressed;
}

/** Auto-open wears what is better, keeps other legendaries and sells the rest. */
export const autoChoice = (s: SaveState, item: Item): 'equip' | 'sell' | 'keep' =>
  isUpgrade(s, item) ? 'equip' : item.rarity === 'legendary' ? 'keep' : 'sell';

/** How much better or worse than the worn item, in percent; null when the slot is empty. */
export function scoreGainPct(s: SaveState, item: Item): number | null {
  const worn = s.equipped[item.slot];
  return worn ? (itemScore(item) / itemScore(worn) - 1) * 100 : null;
}

/* ---------- Raids and the gate key dungeon ---------- */

/** A gang occupies one of the player's buildings, if there are enough and none is occupied yet. */
export function startRaid(s: SaveState, now: number, rng: Rng = Math.random): SaveState {
  const owned = ownedBuildings(s);
  if (s.raid || owned.length < D.RAID_MIN_BUILDINGS) return s;
  const target = owned[Math.floor(rng() * owned.length)];
  return { ...s, raid: { buildingId: target.id, startedAt: now, bossPower: stageProgress(s) } };
}

/** A boss measured on the monsters of one stage, given as a stageProgress number. */
export function specialBoss(kind: Exclude<SpecialFight, 'dungeon'>, progress: number): Enemy {
  const { title, hp, atk } = D.SPECIAL_BOSSES[kind];
  const { difficulty, zone, stage } = stageAt(progress);
  const mob = createEnemy(zone, stage, difficulty, false, () => 0.99);
  const def = ZONES[zone].boss;
  const maxHp = mob.maxHp * hp;
  return { ...mob, def, name: `${title} ${def.name}`, hp: maxHp, maxHp, atk: Math.floor(mob.atk * atk), gold: mob.gold * 5, xp: mob.xp * 8, speed: 0.75, isBoss: true, special: kind };
}

/** The judge of the hero's next promotion, or null while there is none to take. */
export function trialBoss(s: SaveState): Enemy | null {
  if (!trialReady(s)) return null;
  const { boss, progress } = TRIALS[s.classTier];
  return { ...specialBoss('trial', progress), def: boss, name: boss.name };
}

export interface FightReward {
  gold: number;
  gems: number;
  boxes: number;
  item: Item;
}

/** What winning the occupied building back pays: three times the rent it lost, gems and good gear. */
export function winRaid(s: SaveState, now: number, rng: Rng = Math.random): { state: SaveState; reward: FightReward } | null {
  if (!s.raid) return null;
  // The building earns half while occupied, so what it still earns equals what it lost
  const lostPerSec = computeDerivedStats(s, NO_BUFFS).buildingRents[s.raid.buildingId];
  const seconds = Math.min(D.RAID_LOSS_MAX_SEC, Math.max(D.RAID_LOSS_MIN_SEC, (now - s.raid.startedAt) / 1000));
  const gold = Math.floor(lostPerSec * seconds * D.RAID_PAYBACK);
  const gems = D.RAID_GEMS.min + Math.floor(rng() * (D.RAID_GEMS.max - D.RAID_GEMS.min + 1));
  return pay({ ...s, raid: null }, { gold, gems, boxes: 0, item: rollItem(furthest(s), 'chest', rng) });
}

/** The key is spent on winning, so a lost fight can be tried again. */
export function winGate(s: SaveState, rng: Rng = Math.random): { state: SaveState; reward: FightReward } | null {
  if (s.consumables.gateKey < 1) return null;
  return pay(spend(s, 'gateKey', 1), { gold: 0, gems: D.GATE_GEMS, boxes: D.GATE_BOXES, item: rollItem(furthest(s), 'chest', rng) });
}

const pay = (s: SaveState, reward: FightReward) => ({
  state: addItem({ ...addGold(s, reward.gold), gems: s.gems + reward.gems, gateBoxes: s.gateBoxes + reward.boxes }, reward.item).state,
  reward,
});

/* ---------- City trends ---------- */

export const trendSlot = (now: number): number => Math.floor(now / D.TREND_MS);
/** The clock decides, so every player sees the same trend and nothing has to be saved. */
export const trendOf = (slot: number): TrendDef => D.TRENDS[((slot % D.TRENDS.length) + D.TRENDS.length) % D.TRENDS.length];

/* ---------- Building resources ---------- */

export type Harvest = Partial<Record<ConsumableId | 'gems', number>>;

const paceAt = (id: BuildingId, slot: number): number => {
  const trend = trendOf(slot);
  return trend.buildings.includes(id) ? trend.harvestMult : 1;
};

/** Work done since the last harvest, in seconds; a trend can make some half hours count double. */
export function workedSec(id: BuildingId, since: number, now: number): number {
  const from = Math.max(since, now - D.HARVEST_MAX_SEC * 1000);
  let work = 0;
  for (let slot = trendSlot(from); slot * D.TREND_MS < now; slot++) {
    const start = Math.max(from, slot * D.TREND_MS);
    const end = Math.min(now, (slot + 1) * D.TREND_MS);
    work += Math.max(0, end - start) * paceAt(id, slot);
  }
  return Math.min(D.HARVEST_MAX_SEC, work / 1000);
}

/** Units waiting in a building. One never harvested before has a full store. */
export const harvestReady = (s: SaveState, id: BuildingId, now: number): number =>
  s.buildings[id].level > 0 ? Math.floor(workedSec(id, s.harvest[id] ?? 0, now) / (D.PRODUCE[id].minutes * 60)) : 0;

export function harvest(s: SaveState, ids: BuildingId[], now: number): { state: SaveState; gains: Harvest } {
  const gains: Harvest = {};
  const times = { ...s.harvest };
  for (const id of ids) {
    const units = harvestReady(s, id, now);
    if (units < 1) continue;
    const { item, minutes } = D.PRODUCE[id];
    const rest = workedSec(id, s.harvest[id] ?? 0, now) - units * minutes * 60;
    times[id] = now - (rest * 1000) / paceAt(id, trendSlot(now));
    gains[item] = (gains[item] ?? 0) + units;
  }
  if (Object.keys(gains).length === 0) return { state: s, gains };
  const { gems = 0, ...items } = gains;
  const consumables = { ...s.consumables };
  for (const [item, n] of Object.entries(items) as [ConsumableId, number][]) consumables[item] += n;
  return { state: { ...s, harvest: times, consumables, gems: s.gems + gems }, gains };
}

export const spend = (s: SaveState, item: ConsumableId, n: number): SaveState => ({
  ...s,
  consumables: { ...s.consumables, [item]: s.consumables[item] - n },
});

/* ---------- Dispatch ---------- */

export const isAway = (s: SaveState, npcId: string): boolean => s.dispatch?.npcIds.includes(npcId) ?? false;
/** Recruited, with no building, party seat or trip to hold them. */
export const idleMembers = (s: SaveState): NpcDef[] =>
  NPCS.filter((n) => s.npcs[n.id].recruited && !s.npcs[n.id].assignedBuilding && !s.party.includes(n.id) && !isAway(s, n.id)).sort(
    (a, b) => memberPower(s, b.id) - memberPower(s, a.id)
  );

export const memberPower = (s: SaveState, npcId: string): number =>
  D.RARITY_POWER[NPCS.find((n) => n.id === npcId)!.rarity] * (1 + (s.npcs[npcId].level - 1) * 0.25);

/** 0 for the weakest rival, counting up to the strongest. */
const rivalTier = (rivalId: string): number => D.RIVAL_LORDS.length - 1 - D.RIVAL_LORDS.findIndex((r) => r.id === rivalId);
// Three fresh commons match the weakest rival; three maxed legendaries match the strongest
const rivalStrength = (rivalId: string): number => 3 * 1.36 ** rivalTier(rivalId);
export const winChance = (s: SaveState, npcIds: string[], rivalId: string): number =>
  Math.min(0.95, (0.65 * npcIds.reduce((sum, id) => sum + memberPower(s, id), 0)) / rivalStrength(rivalId));

export function sendDispatch(s: SaveState, rivalId: string, npcIds: string[], now: number): SaveState {
  const idle = idleMembers(s).map((n) => n.id);
  const team = npcIds.filter((id) => idle.includes(id)).slice(0, D.DISPATCH_MAX);
  if (s.dispatch || team.length === 0 || rivalTier(rivalId) >= D.RIVAL_LORDS.length) return s;
  return { ...s, dispatch: { rivalId, npcIds: team, endsAt: now + D.DISPATCH_MS } };
}

/** Gems to bring the team home at once. */
export const rushCost = (s: SaveState, now: number): number => (s.dispatch ? Math.max(0, Math.ceil((s.dispatch.endsAt - now) / D.RUSH_MS_PER_GEM)) : 0);
export function rushDispatch(s: SaveState, now: number): SaveState | null {
  const cost = rushCost(s, now);
  if (!s.dispatch || cost < 1 || s.gems < cost) return null;
  return { ...s, gems: s.gems - cost, dispatch: { ...s.dispatch, endsAt: now } };
}

export interface DispatchReport {
  won: boolean;
  defended: boolean; // the rival strikes back and meets the battle party
  gold: number;
  gems: number;
  points: number;
}

export function claimDispatch(s: SaveState, now: number, rng: Rng = Math.random): { state: SaveState; report: DispatchReport } | null {
  if (!s.dispatch || now < s.dispatch.endsAt) return null;
  const { rivalId, npcIds } = s.dispatch;
  const tier = rivalTier(rivalId);
  const won = rng() < winChance(s, npcIds, rivalId);
  const defended = rng() < winChance(s, s.party, rivalId);
  const full = Math.max(computeDerivedStats(s, NO_BUFFS).totalRentPerSec * 900 * (1 + tier * 0.15), questReward(s, 6).gold);
  const report = {
    won,
    defended,
    gold: Math.floor(full * (won ? 1 : 0.3)),
    gems: (won ? 4 + tier : 1) + (defended ? 3 : 0),
    points: (won ? 10 + tier * 5 : 2) + (defended ? 5 : 0),
  };
  return { state: { ...addGold(s, report.gold), gems: s.gems + report.gems, rankPoints: s.rankPoints + report.points, dispatch: null }, report };
}
