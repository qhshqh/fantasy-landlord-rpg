import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDINGS, createInitialState, NPCS } from '../src/data/gameData';
import * as D from '../src/data/estateData';
import { RARITY_ORDER } from '../src/data/rpgData';
import type { BuildingId, SaveState } from '../src/types/game';
import * as E from '../src/utils/estate';
import { computeDerivedStats } from '../src/utils/format';
import * as rpg from '../src/utils/rpg';
import { seededRng } from './simulate';

const NO_BUFFS = { blessing: false, goldRush: false, frenzy: false };
const HOUR = 3600_000;
const NOW = 100 * D.TRENDS.length * D.TREND_MS; // a moment when the first trend starts
const fresh = () => rpg.migrateSave(createInitialState());
const landlord = (levels: Partial<Record<BuildingId, number>>, patch: Partial<SaveState> = {}): SaveState => {
  const s = fresh();
  const buildings = { ...s.buildings };
  for (const [id, level] of Object.entries(levels) as [BuildingId, number][]) buildings[id] = { ...buildings[id], level };
  return { ...s, buildings, ...patch };
};
const rent = (s: SaveState, buffs = {}) => computeDerivedStats(s, { ...NO_BUFFS, ...buffs });

test('a box always pays exactly one prize and its item waits for the player', () => {
  const rng = seededRng(4);
  let s: SaveState = { ...fresh(), gateBoxes: 400 };
  const seen = new Set<string>();
  while (s.gateBoxes > 0) {
    const { state, prize } = E.openBox(s, rng);
    seen.add(prize!.kind);
    assert.equal(state.gateBoxes, s.gateBoxes - 1);
    if (prize!.kind === 'gold') assert.equal(state.gold - s.gold, prize!.amount);
    if (prize!.kind === 'item') {
      assert.equal(E.openBox(state, rng).state, state, 'no second box while one item waits');
      assert.deepEqual(rpg.migrateSave(JSON.parse(JSON.stringify(state))).boxItem, state.boxItem, 'and it survives a restart');
    }
    s = E.settleBox(state, 'sell');
  }
  assert.deepEqual([...seen].sort(), ['gems', 'gold', 'item']);
  assert.equal(s.boxesOpened, 400);
  assert.equal(E.openBox(s, rng).prize, null);
});

test('wearing a boxed item sends the old one to the bag, selling it pays', () => {
  const [old, found] = [1, 2].map((n) => ({ ...rpg.rollItem(0, 'rare', seededRng(n)), id: String(n), slot: 'helm' as const }));
  const s: SaveState = { ...fresh(), equipped: { helm: old }, boxItem: found };
  const worn = E.settleBox(s, 'equip');
  assert.deepEqual([worn.equipped.helm, worn.inventory, worn.boxItem], [found, [old], null]);
  assert.equal(E.settleBox(s, 'sell').gold, s.gold + rpg.sellPrice(found));
  assert.deepEqual(E.settleBox(s, 'keep').inventory, [found]);
  assert.equal(E.scoreGainPct({ ...s, equipped: {} }, found), null);
});

test('box levels only ever improve the odds and the weights stay a hundred', () => {
  for (let level = 1; level <= D.BOX_LEVELS.length; level++) {
    const w = E.boxWeights(level);
    assert.ok(RARITY_ORDER.every((r) => w[r] > 0));
    assert.equal(RARITY_ORDER.reduce((n, r) => n + w[r], 0), 100);
  }
  assert.deepEqual([0, 9, 10, 2000, 9999].map(E.boxLevel), [1, 1, 2, 10, 10]);
});

test('a raid needs two buildings, halves the rent of one and pays three times the loss', () => {
  assert.equal(E.startRaid(landlord({ shanty: 5 }), NOW).raid, null);
  const calm = landlord({ shanty: 5, tavern: 5 });
  const s = E.startRaid(calm, NOW, () => 0.99);
  assert.equal(s.raid?.buildingId, 'tavern');
  assert.equal(E.startRaid(s, NOW + 1), s, 'one raid at a time');
  const lost = rent(calm).totalRentPerSec - rent(s).totalRentPerSec;
  assert.equal(lost, rent(calm).buildingRents.tavern / 2);
  const paid = (ms: number) => E.winRaid(s, NOW + ms, seededRng(1))!;
  assert.equal(paid(0.5 * HOUR).reward.gold, Math.floor(lost * 1800 * 3));
  assert.equal(paid(9 * HOUR).reward.gold, paid(HOUR).reward.gold, 'waiting longer than an hour adds nothing');
  assert.equal(paid(HOUR).state.raid, null);
  assert.ok(paid(HOUR).reward.gems >= 10 && paid(HOUR).reward.gems <= 25);
  assert.equal(E.winRaid(calm, NOW), null);
});

test('special bosses are measured on the stage they were set at', () => {
  const at = rpg.stageProgress({ ...fresh(), difficulty: 1, currentZone: 2, maxUnlockedZone: 2, stageInZone: 7 });
  const boss = E.specialBoss('raid', at);
  const mob = rpg.createEnemy(2, 7, 1, false, () => 0.99);
  assert.equal(boss.maxHp, mob.maxHp * D.SPECIAL_BOSSES.raid.hp);
  assert.ok(boss.isBoss && boss.special === 'raid');
  assert.ok(E.specialBoss('gate', at).maxHp > boss.maxHp);
});

test('the gate key is spent on winning', () => {
  const s = fresh();
  assert.equal(E.winGate(s), null);
  const won = E.winGate({ ...s, consumables: { ...s.consumables, gateKey: 1 } }, seededRng(1))!.state;
  assert.deepEqual([won.consumables.gateKey, won.gems, won.gateBoxes], [0, D.GATE_GEMS, s.gateBoxes + D.GATE_BOXES]);
});

test('trends triple the rent of their buildings only, and turn every half hour', () => {
  const s = landlord({ tavern: 3, forge: 3 });
  const trend = E.trendOf(E.trendSlot(NOW));
  assert.ok(trend.buildings.includes('tavern'));
  const [plain, hot] = [rent(s), rent(s, { trend })];
  assert.equal(hot.buildingRents.tavern, plain.buildingRents.tavern * 3);
  assert.equal(hot.buildingRents.forge, plain.buildingRents.forge);
  assert.notEqual(E.trendOf(E.trendSlot(NOW + D.TREND_MS)), trend);
});

test('lease policies trade rent for the building effect', () => {
  const as = (lease?: 'stable' | 'greedy' | 'support') => rent({ ...landlord({}), buildings: { ...fresh().buildings, forge: { level: 10, assignedNpcIds: [], lease } } });
  assert.deepEqual(as(), as('stable'));
  assert.ok(as('greedy').totalRentPerSec > as().totalRentPerSec && as('greedy').atk < as().atk);
  assert.ok(as('support').totalRentPerSec < as().totalRentPerSec && as('support').atk > as().atk);
});

test('buildings fill their store over eight hours and a harvest empties it once', () => {
  const s = landlord({ shanty: 1, citadel: 1 }, { harvest: { shanty: NOW, citadel: NOW } });
  assert.deepEqual([0.5, 1, 3.5, 8, 30].map((h) => E.harvestReady(s, 'shanty', NOW + h * HOUR)), [0, 1, 3, 8, 8]);
  assert.equal(E.harvestReady(s, 'forge', NOW), 0, 'only owned buildings work');
  const later = NOW + 3.5 * HOUR;
  const { state, gains } = E.harvest(s, ['shanty', 'citadel', 'forge'], later);
  assert.deepEqual(gains, { food: 3, gems: 10 });
  assert.deepEqual([state.consumables.food, state.gems], [3, s.gems + 10]);
  assert.equal(E.harvest(state, ['shanty', 'citadel'], later).state, state);
  assert.equal(E.harvestReady(state, 'shanty', later + 0.5 * HOUR), 1, 'work already begun is kept');
  assert.equal(E.harvestReady(s, 'shanty', NOW - HOUR), 0, 'a clock set back makes nothing');
});

test('the gate trend doubles production, without a free unit after harvesting', () => {
  const start = NOW + D.TREND_MS; // the gate trend
  const s = landlord({ forge: 1, tavern: 1 }, { harvest: { forge: start, tavern: start } });
  assert.equal(E.workedSec('forge', start, start + D.TREND_MS), 3600);
  assert.equal(E.workedSec('tavern', start, start + D.TREND_MS), 1800);
  const early = { ...s, harvest: { forge: start - 0.9 * HOUR } };
  const { state } = E.harvest(early, ['forge'], start + 0.45 * HOUR);
  assert.equal(E.harvest(state, ['forge'], start + 0.45 * HOUR).state, state);
});

test('a dispatch takes idle members only, returns after two hours and pays once', () => {
  const s0 = fresh();
  const npcs = { ...s0.npcs };
  for (const id of ['leo', 'luna', 'vex', 'mina', 'brok']) npcs[id] = { ...npcs[id], recruited: true };
  npcs.mina = { ...npcs.mina, assignedBuilding: 'tavern' };
  const s: SaveState = { ...s0, npcs, party: ['brok'] };
  assert.deepEqual(E.idleMembers(s).map((n) => n.id).sort(), ['leo', 'luna', 'vex']);
  assert.equal(E.sendDispatch(s, 'r14', ['mina', 'brok'], NOW), s);
  const sent = E.sendDispatch(s, 'r14', ['leo', 'mina', 'vex'], NOW);
  assert.deepEqual(sent.dispatch?.npcIds, ['leo', 'vex']);
  assert.ok(E.isAway(sent, 'leo') && !E.isAway(sent, 'luna'));
  assert.equal(E.sendDispatch(sent, 'r13', ['luna'], NOW), sent, 'one trip at a time');
  assert.equal(E.claimDispatch(sent, NOW + HOUR), null);
  const [win, loss] = [0, 0.99].map((roll) => E.claimDispatch(sent, NOW + 2 * HOUR, () => roll)!);
  assert.ok(win.report.won && win.report.defended && !loss.report.won);
  assert.ok(win.report.gold > loss.report.gold && loss.report.gold > 0 && win.state.rankPoints > loss.state.rankPoints);
  assert.equal(E.claimDispatch(win.state, NOW + 9 * HOUR), null);
  assert.ok(E.winChance(s, ['leo', 'luna', 'vex'], 'r14') > 0.6 && E.winChance(s, ['leo', 'luna', 'vex'], 'r1') < 0.05);
});

test('every building has three own trades of three races', () => {
  assert.equal(NPCS.length, 42);
  assert.equal(new Set(NPCS.map((n) => n.id)).size, 42);
  for (const b of BUILDINGS) {
    const own = NPCS.filter((n) => n.preferredBuilding === b.id);
    assert.deepEqual([own.length, new Set(own.map((n) => n.race)).size, b.maxSlots], [3, 3, 3], b.name);
  }
});

test('guild members open through hard, never more than the open buildings can seat', () => {
  const home = (id: string) => BUILDINGS.find((b) => b.id === id)!;
  for (const n of NPCS) assert.ok(n.unlockZone >= home(n.preferredBuilding).unlockZone, `${n.name} would have nowhere to work`);
  const openAt = (world: number) => NPCS.filter((n) => n.unlockZone <= world).length;
  const seats = (world: number) => BUILDINGS.filter((b) => b.unlockZone <= world).reduce((sum, b) => sum + b.maxSlots, 0);
  for (let world = 0; world < 18; world++) {
    assert.ok(openAt(world) <= seats(world), `world ${world}`);
    assert.ok(NPCS.some((n) => n.unlockZone === world), `somebody new in world ${world}`);
  }
  assert.deepEqual([5, 11, 17].map(openAt), [17, 29, 42]);
  assert.equal(new Set(NPCS.map((n) => n.name)).size, NPCS.length);
});

test('a contract only brings members whose world is open', () => {
  const s = rpg.migrateSave(createInitialState());
  assert.ok(rpg.contractPool(s).length === 3 && rpg.contractPool(s).every((n) => n.unlockZone === 0));
  const hired = { ...s, npcs: Object.fromEntries(NPCS.map((n) => [n.id, { ...s.npcs[n.id], recruited: n.unlockZone === 0, level: 1 }])) };
  assert.deepEqual(rpg.contractPool(hired).map((n) => n.id), ['leo', 'luna', 'mina'], 'then it trains those already hired');
});

test('older and damaged saves load with sound town data', () => {
  const old = rpg.migrateSave({ gold: 1, buildings: { shanty: { level: 3, assignedNpcIds: [] } } as never });
  assert.deepEqual([old.gateBoxes, old.raid, old.dispatch, old.rankPoints], [D.START_BOXES, null, null, 0]);
  assert.equal(E.harvestReady(old, 'shanty', NOW), 8, 'a first harvest is waiting');
  const broken = rpg.migrateSave({
    gold: 1,
    gateBoxes: 'x',
    boxItem: { id: 1 },
    raid: { buildingId: 'moon' },
    harvest: { shanty: null, moon: 5 },
    consumables: { elixir: -3, junk: 9 },
    dispatch: { rivalId: 'r1', npcIds: ['nobody'] },
    buildings: { shanty: { level: 1, assignedNpcIds: [], lease: 'free' } },
  } as never);
  assert.deepEqual([broken.gateBoxes, broken.boxItem, broken.raid, broken.harvest, broken.dispatch], [0, null, null, {}, null]);
  assert.deepEqual(broken.consumables, createInitialState().consumables);
  assert.ok(Number.isFinite(rent(broken).totalRentPerSec));
});

test('gems bring a team home at once, for more than the trip can pay in gems', () => {
  const base = rpg.migrateSave(createInitialState());
  const s: SaveState = { ...base, gems: 100, npcs: { ...base.npcs, leo: { ...base.npcs.leo, recruited: true } } };
  assert.equal(E.rushDispatch(s, NOW), null, 'nobody is away');
  const sent = E.sendDispatch(s, 'r1', ['leo'], NOW);
  const full = E.rushCost(sent, NOW);
  assert.deepEqual([full, E.rushCost(sent, NOW + HOUR), E.rushCost(sent, NOW + 2 * HOUR)], [40, 20, 0]);
  assert.equal(E.rushDispatch({ ...sent, gems: full - 1 }, NOW), null);
  const home = E.rushDispatch(sent, NOW)!;
  assert.equal(home.gems, 60);
  const best = E.claimDispatch(home, NOW, () => 0)!;
  assert.ok(best.report.won && best.report.gems < full);
});
