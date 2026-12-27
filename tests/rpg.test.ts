import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { BUILDINGS, createInitialState, FANTASY_EVENTS, NPCS, SKILLS, ZONES } from '../src/data/gameData';
import { ACHIEVEMENTS, CLASS_LEVELS, CLASSES, difficultyName, INVENTORY_MAX, LEGENDS, QUESTS, RARITY_AFFIXES, RARITY_ORDER, REROLL_GEMS, RELIC_KINDS, relicDrawCost, relicOdds, RELICS, rollRelic, TRIALS } from '../src/data/rpgData';
import { cameraFor } from '../src/components/battle/camera';
import { advance, swingOf } from '../src/components/battle/motion';
import { HERO_RIG, type HeroPose } from '../src/data/heroRig';
import { WEAPON_KIND } from '../src/data/heroRig';
import { art, isTownOpen, skillIcon, townOf, TOWNS } from '../src/data/townData';
import { SHEETS } from '../src/components/battle/effects';
import type { ClassId, Item, SaveState } from '../src/types/game';
import { bulkCost, computeDerivedStats, formatNum, getEquipCost, getNpcMaxLevel, npcBonusText } from '../src/utils/format';
import { trialBoss } from '../src/utils/estate';
import * as rpg from '../src/utils/rpg';
import './estate.test';
import './dungeon.test';
import './polish.test';
import { CONSUMABLES } from '../src/data/estateData';
import { DUNGEONS } from '../src/data/dungeonData';
import { GEM_PACKS } from '../src/data/shopData';
import { seededRng, simulate } from './simulate';

const NO_BUFFS = { blessing: false, goldRush: false, frenzy: false };
const fresh = () => rpg.migrateSave(createInitialState());
const statsOf = (s: SaveState) => computeDerivedStats(s, NO_BUFFS);

test('gainXp carries overflow through several levels and grants points', () => {
  const xp = rpg.xpNeeded(1) + rpg.xpNeeded(2) + 5;
  const s = rpg.gainXp(createInitialState(), xp);
  assert.equal(s.heroLevel, 3);
  assert.equal(Math.round(s.heroXp), 5);
  assert.equal(s.statPoints, 6);
  assert.equal(s.skillPoints, 2);
});

test('a promotion takes the level and a won trial, one tier at a time', () => {
  const hero = (heroLevel: number, classTier: number, heroClass: ClassId | null = 'knight'): SaveState => ({ ...fresh(), heroLevel, classTier, heroClass });
  assert.equal(trialBoss(hero(24, 0)), null, 'level too low');
  assert.equal(trialBoss(hero(99, 0, null)), null, 'no class yet');
  assert.equal(trialBoss(hero(200, 4)), null, 'nothing above the top');
  assert.deepEqual([[25, 0], [40, 1], [70, 2], [100, 3]].map(([level, tier]) => trialBoss(hero(level, tier))?.name), TRIALS.map((t) => t.boss.name));
  assert.equal(rpg.promote(hero(100, 0)).classTier, 1);
  assert.equal(rpg.promote(hero(24, 0)).classTier, 0);
  assert.ok(statsOf(hero(100, 4)).maxHp > statsOf(hero(100, 3)).maxHp);
});

test('saves from before the trials keep the promotions their level gave', () => {
  const old = (heroLevel: number, heroClass: ClassId | null) => {
    const { classTier: _, ...rest } = fresh();
    return rpg.migrateSave({ ...rest, heroLevel, heroClass }).classTier;
  };
  assert.deepEqual([old(24, 'mage'), old(25, 'mage'), old(120, 'mage'), old(120, null)], [0, 1, 2, 0]);
  assert.equal(rpg.migrateSave({ ...fresh(), heroClass: 'mage', classTier: 99 }).classTier, 4);
});

test('trials are a real fight soon after their level', () => {
  const { trials } = simulate(3000, 24);
  assert.equal(trials.length, 4);
  trials.forEach((t, i) => assert.ok(t.level <= CLASS_LEVELS[i + 1] + 8 && t.fightSec >= 8 && t.fightSec <= 90, JSON.stringify(trials)));
});

test('visitors and quests never hand out a big slice of a late level', () => {
  for (const c of FANTASY_EVENTS.flatMap((e) => e.choices)) assert.ok(!c.buffType || c.buffSeconds === 300, c.label);
  assert.equal(computeDerivedStats(fresh(), { ...NO_BUFFS, study: true }).xpMult, statsOf(fresh()).xpMult * 2);
  const share = (heroLevel: number, difficulty: number) => rpg.bountyReward({ ...fresh(), heroLevel, difficulty }).xp / rpg.xpNeeded(heroLevel);
  assert.ok(share(10, 0) > 0.1, 'early levels are unchanged');
  assert.ok(share(100, 2) < 0.05, String(share(100, 2)));
});

test('rolled items have the affix count of their rarity and no duplicate affixes', () => {
  const rng = seededRng(1);
  for (let i = 0; i < 300; i++) {
    const item = rpg.rollItem(i % 14, 'elite', rng);
    assert.equal(item.affixes.length, RARITY_AFFIXES[item.rarity]);
    assert.equal(new Set(item.affixes.map((a) => a.stat)).size, item.affixes.length);
    assert.ok(Number.isFinite(rpg.itemScore(item)) && rpg.itemScore(item) > 0);
  }
});

test('equipping swaps the worn item back into the bag and raises stats', () => {
  const rng = seededRng(3);
  const items = Array.from({ length: 40 }, () => rpg.rollItem(2, 'boss', rng)).filter((i) => i.slot === 'weapon');
  assert.ok(items.length >= 2);
  let s: SaveState = { ...fresh(), inventory: items.slice(0, 2) };
  const before = statsOf(s).atk;
  s = rpg.equipItem(s, items[0].id);
  assert.ok(statsOf(s).atk > before);
  s = rpg.equipItem(s, items[1].id);
  assert.equal(s.equipped.weapon?.id, items[1].id);
  assert.deepEqual(s.inventory.map((i) => i.id), [items[0].id]);
});

test('gear is named after what it is, and a weapon after what the class swings', () => {
  const item: Item = { ...rpg.rollItem(2, 'epic', seededRng(3)), slot: 'weapon', name: '옛 이름', affixes: [{ stat: 'atkPct', value: 5 }] };
  assert.equal(rpg.itemName(item, 'knight'), '파멸의 월광 마검');
  assert.equal(rpg.itemName(item, 'mage'), '파멸의 월광 마도장');
  assert.equal(rpg.itemName({ ...item, rarity: 'legendary' }, 'mage'), LEGENDS.weapon.name);
  assert.equal(rpg.itemName({ ...item, slot: 'helm', rarity: 'common', power: 26 }, 'mage'), '파멸의 월광 비니', 'names start over after the last world');
  assert.equal(rpg.itemName({ ...item, affixes: [] }, null), '월광 마검');
});

test('bigger gem packs never give less per won', () => {
  const rate = GEM_PACKS.map((p) => (p.gems + p.bonus) / p.won);
  assert.ok(rate.every((r, i) => i === 0 || r > rate[i - 1]), rate.join());
});

test('a worn legendary turns its power on', () => {
  const rng = seededRng(9);
  const item = rpg.rollItem(0, 'legendary', rng);
  const s = rpg.equipItem({ ...fresh(), inventory: [item] }, item.id);
  assert.deepEqual(statsOf(s).powers, [LEGENDS[item.slot].power]);
});

test('a full bag sells the drop instead of losing it', () => {
  const rng = seededRng(5);
  const bag = Array.from({ length: INVENTORY_MAX }, () => rpg.rollItem(0, 'common', rng));
  const s: SaveState = { ...fresh(), inventory: bag };
  const drop = rpg.rollItem(0, 'epic', rng);
  const res = rpg.addItem(s, drop);
  assert.equal(res.sold, 'full');
  assert.equal(res.state.inventory.length, INVENTORY_MAX);
  assert.equal(res.state.gold, s.gold + rpg.sellPrice(drop));
});

test('auto-sell keeps an item that beats the worn one', () => {
  const s: SaveState = { ...fresh(), autoSell: 'rare' };
  const res = rpg.addItem(s, rpg.rollItem(0, 'common', seededRng(2)));
  assert.equal(res.sold, null);
  assert.equal(res.state.inventory.length, 1);
});

test('auto-sell takes the chosen rarity and below, up to legendary', () => {
  const worn = Object.fromEntries((['weapon', 'armor', 'helm', 'boots', 'ring', 'cloak'] as const).map((slot) => [slot, { ...rpg.rollItem(9, 'legendary', seededRng(1)), slot, atk: 1e12, hp: 1e12 }]));
  const soldAt = (autoSell: SaveState['autoSell']) =>
    RARITY_ORDER.filter((r) => rpg.addItem({ ...fresh(), equipped: worn, autoSell }, rpg.rollItem(0, r, seededRng(3))).sold === 'auto');
  assert.deepEqual(soldAt('off'), []);
  for (const [i, r] of RARITY_ORDER.entries()) assert.deepEqual(soldAt(r), RARITY_ORDER.slice(0, i + 1));
});

test('quests pay once and only when the goal is met', () => {
  const s = fresh();
  assert.equal(rpg.claimQuest(s).state, s);
  const ready = { ...s, monstersKilled: QUESTS[0].target };
  const paid = rpg.claimQuest(ready).state;
  assert.equal(paid.questIndex, 1);
  assert.equal(paid.gems, QUESTS[0].gems);
  assert.equal(rpg.claimQuest(paid).state, paid);
});

test('bounties count from the moment they are posted and refill to three', () => {
  const s = rpg.fillBounties({ ...createInitialState(), monstersKilled: 500, elitesKilled: 50, bossKills: 50, skillsCast: 500, itemsFound: 50 });
  assert.equal(s.bounties.length, 3);
  assert.ok(s.bounties.every((b) => rpg.bountyProgress(s, b) === 0));
  const done = { ...s, monstersKilled: 9999, elitesKilled: 9999, bossKills: 9999, skillsCast: 9999, itemsFound: 9999 };
  const paid = rpg.claimBounty(done, done.bounties[0].goal, 2);
  assert.equal(paid.gems, 2);
  assert.equal(paid.bounties.length, 3);
  assert.equal(new Set(paid.bounties.map((b) => b.goal)).size, 3);
});

test('achievements pay each tier once', () => {
  let s: SaveState = { ...fresh(), monstersKilled: 300 };
  s = rpg.claimAchievement(rpg.claimAchievement(rpg.claimAchievement(s, 'kills'), 'kills'), 'kills');
  assert.equal(s.achievements.kills, 2);
  assert.equal(s.gems, 5 + 10);
  assert.ok(ACHIEVEMENTS.every((a) => a.tiers.every((t, i) => i === 0 || t > a.tiers[i - 1])));
});

test('a save from the first version keeps its progress and gets a hero head start', () => {
  const old = JSON.parse(
    JSON.stringify({ gold: 5000, totalGoldEarned: 90000, gems: 15, maxUnlockedZone: 3, currentZone: 3, bossesDefeated: [0, 1, 2], equipment: { weapon: 12, armor: 9, ring: 4, cloak: 6 }, monstersKilled: 321 })
  );
  const s = rpg.migrateSave(old);
  assert.equal(s.gold, 5000);
  assert.equal(s.equipment.weapon, 12);
  assert.equal(s.equipment.helm, 0);
  assert.equal(s.heroLevel, 25);
  assert.equal(s.statPoints, 72);
  assert.ok(Object.values(statsOf(s)).every((v) => typeof v !== 'number' || Number.isFinite(v)));
});

test('damaged save fields fall back instead of breaking the game', () => {
  const s = rpg.migrateSave({ gold: null, heroLevel: 3, currentZone: 99, inventory: [{ id: 1 }, null], equipped: { weapon: {} } } as never);
  assert.equal(s.currentZone, 0);
  assert.deepEqual(s.inventory, []);
  assert.deepEqual(s.equipped, {});
  assert.ok(Number.isFinite(s.gold) && Number.isFinite(statsOf(s).atk));
});

test('offline rewards need a minute away and stop growing after eight hours', () => {
  const s: SaveState = { ...fresh(), lastSeen: 1_000_000 };
  const after = (sec: number) => rpg.offlineReward(s, statsOf(s), s.lastSeen + sec * 1000);
  assert.equal(after(30), null);
  assert.ok(after(600)!.gold > 0);
  assert.equal(after(8 * 3600)!.gold, after(48 * 3600)!.gold);
});

test('stages lead to the boss, and a lost boss fight keeps the party on the last stage', () => {
  for (const difficulty of [0, 1, 2, 5]) {
    const last = rpg.lastStage(difficulty);
    const at = (stageInZone: number, extra = {}) => rpg.nextStage({ stageInZone, difficulty, autoAdvance: true, bossFailed: false, ...extra });
    assert.deepEqual([1, last - 1, last].map((n) => at(n)), [2, last, rpg.bossStage(difficulty)]);
    assert.equal(at(last, { bossFailed: true }), last);
    assert.deepEqual([1, last].map((n) => at(n, { autoAdvance: false })), [1, last], 'auto advance off repeats the stage');
  }
  assert.deepEqual([rpg.bossStage(0), 7, 1].map((stageInZone) => rpg.retreatStage({ stageInZone, difficulty: 0 })), [rpg.lastStage(0), 6, 1]);
  assert.equal(rpg.migrateSave({ gold: 1 }).bossFailed, false);
});

test('time away pays for the stage the player left, never the boss', () => {
  const reward = (stageInZone: number) => {
    const s: SaveState = { ...fresh(), heroLevel: 40, currentZone: 1, maxUnlockedZone: 1, stageInZone, lastSeen: 1_000_000 };
    return rpg.offlineReward(s, statsOf(s), s.lastSeen + 3_600_000)!.gold;
  };
  assert.notEqual(reward(rpg.lastStage(0)), reward(1));
  assert.equal(reward(rpg.bossStage(0)), reward(rpg.lastStage(0)));
});

test('every zone and difficulty is harder than the one before', () => {
  const hp = (d: number, zone: number, stage = 1) => rpg.createEnemy(zone, stage, d, false, () => 0.99).maxHp;
  for (let d = 0; d < 4; d++) {
    for (const z of ZONES.slice(1)) assert.ok(hp(d, z.id) > hp(d, z.id - 1), `difficulty ${d} zone ${z.id}`);
    assert.ok(hp(d + 1, 0) > hp(d, ZONES.length - 1), `difficulty ${d + 1} is harder than what opened it`);
    for (let stage = 2; stage <= rpg.bossStage(d); stage++) assert.ok(hp(d, 0, stage) > hp(d, 0, stage - 1), `stage ${stage}`);
  }
});

test('the stages run through easy, normal, hard and nightmare, and on from there', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(difficultyName), ['쉬움', '보통', '어려움', '악몽', '악몽+1']);
  assert.deepEqual([0, 1, 2, 3, 4].map(rpg.lastStage), [30, 40, 50, 60, 60]);
  assert.deepEqual(rpg.nextDifficulty(1), { difficulty: 2, currentZone: 0, maxUnlockedZone: 0, stageInZone: 1, bossesDefeated: [], bossFailed: false });
});

test('a save parked on a lower difficulty goes on from the furthest one', () => {
  const far = { currentZone: 2, maxUnlockedZone: 2, stageInZone: 17, bossesDefeated: [0, 1], bossFailed: false };
  const load = (difficulty: number, places: object) => rpg.migrateSave({ ...fresh(), difficulty, currentZone: 1, maxUnlockedZone: 5, stageInZone: 4, places } as never);
  const at = (s: SaveState) => [s.difficulty, s.currentZone, s.maxUnlockedZone, s.stageInZone];
  assert.deepEqual(at(load(0, { 0: { stageInZone: 9 }, 1: far })), [1, 2, 2, 17]);
  assert.deepEqual(at(load(1, { 0: far, 1: far })), [1, 1, 5, 4], 'where the player stands beats an older note of the same one');
  assert.deepEqual(at(load(0, { 0: null, x: {}, 1: { stageInZone: 999 } })), [1, 0, 0, rpg.bossStage(1)]);
  assert.ok(!('places' in load(0, {})));
});

test('the second town opens after the first difficulty', () => {
  const second = BUILDINGS.filter((b) => townOf(b) === 1);
  assert.equal(second.length, BUILDINGS.length - second.length, 'one building for each lot');
  const cleared: SaveState = { ...fresh(), currentZone: 5, maxUnlockedZone: 5, bossesDefeated: [0, 1, 2, 3, 4, 5] };
  const isOpen = (s: SaveState) => second.filter((b) => rpg.isContentUnlocked(s, b.unlockZone)).map((b) => b.id);
  assert.deepEqual(isOpen(cleared), []);
  const hard = { ...cleared, ...rpg.nextDifficulty(0) };
  assert.deepEqual(isOpen(hard), ['dock']);
  assert.deepEqual([isTownOpen(cleared, 1), isTownOpen(hard, 1)], [false, true]);
  assert.ok(isTownOpen({ ...cleared, buildings: { ...cleared.buildings, dock: { level: 1, assignedNpcIds: [] } } }, 1), 'a lot bought before the limit stays reachable');
  const { palace, ...old } = fresh().buildings;
  assert.equal(rpg.migrateSave({ gold: 1, buildings: old as never }).buildings.palace.level, palace.level, 'older saves gain the new lots');
  assert.ok(statsOf({ ...hard, buildings: { ...hard.buildings, dock: { level: 1, assignedNpcIds: [] } } }).totalRentPerSec >= 1e6);
});

test('five levels at once cost the same as five single ones', () => {
  const costAt = (level: number) => getEquipCost('weapon', level);
  assert.equal(bulkCost(costAt, 7, 1), costAt(7));
  assert.equal(bulkCost(costAt, 7, 5), [7, 8, 9, 10, 11].map(costAt).reduce((a, b) => a + b));
});

test('stage progress counts up over the whole game and reads back as a stage', () => {
  const at = (patch: Partial<SaveState>) => rpg.stageProgress({ ...fresh(), ...patch });
  assert.equal(at({}), 0);
  assert.equal(at({ maxUnlockedZone: 2, currentZone: 2, stageInZone: 12, bossesDefeated: [0, 1] }), 71);
  assert.equal(at({ maxUnlockedZone: 2, currentZone: 0, stageInZone: 12, bossesDefeated: [0, 1] }), 60, 'going back does not lower it');
  assert.equal(at({ maxUnlockedZone: 5, bossesDefeated: [0, 1, 2, 3, 4, 5] }), at({ difficulty: 1 }));
  assert.equal(rpg.stageLabel(71), '쉬움 3-12');
  assert.equal(rpg.stageLabel(at({ difficulty: 5, maxUnlockedZone: 1, currentZone: 1, stageInZone: 40 })), '악몽+2 2-40');
  assert.equal(rpg.migrateSave({ gold: 1, difficulty: 1, maxUnlockedZone: 1, currentZone: 1 }).bestProgress, 220);
});

test('a save from the five-stage days keeps its zone and drops the old boss fight', () => {
  const s = rpg.migrateSave({ gold: 1, maxUnlockedZone: 2, currentZone: 2, stageInZone: 5, bossFailed: true });
  assert.deepEqual([s.currentZone, s.stageInZone, s.bossFailed], [2, 5, false]);
  assert.equal(rpg.migrateSave({ gold: 1, stageInZone: 999 }).stageInZone, rpg.bossStage(0));
});

test('every monster weakness is a damaging skill', () => {
  const skills = SKILLS.map((k) => k.id).filter((id) => id !== 'lords_blessing' && id !== 'class_ultimate');
  for (const z of ZONES) for (const m of [...z.monsters, z.boss]) assert.ok(skills.includes(m.weak), m.name);
});

test('pacing: the first difficulty takes a sitting, not seconds and not days', () => {
  const { milestones } = simulate(240, 6);
  assert.equal(milestones.length, 6);
  assert.ok(milestones[0].minutes >= 0.5 && milestones[0].minutes <= 7, `first boss at ${milestones[0].minutes}m`);
  assert.ok(milestones[5].minutes >= 25 && milestones[5].minutes <= 120, `final boss at ${milestones[5].minutes}m`);
  assert.ok(milestones.every((m) => m.fightSec >= 3 && m.fightSec <= 120));
});

test('all four difficulties can be played through without a wall or a walkover', () => {
  const { milestones } = simulate(3000, 24);
  assert.equal(milestones.length, 24);
  assert.ok(milestones.every((m, i) => i === 0 || m.minutes - milestones[i - 1].minutes < 400), JSON.stringify(milestones));
  assert.ok(milestones.slice(6).every((m) => m.fightSec >= 4 && m.fightSec <= 120), JSON.stringify(milestones));
});

test('a guild member gets stronger every level and says so with the real numbers', () => {
  for (const n of NPCS) {
    assert.deepEqual(n.bonusDesc.match(/[\d.]+/g)?.map(Number).sort(), Object.values(n.bonus).sort(), `${n.name} line matches its bonus`);
  }
  const brok = NPCS.find((n) => n.id === 'brok')!;
  assert.equal(npcBonusText(brok, 1), brok.bonusDesc);
  assert.equal(npcBonusText(brok, 5), '최대 HP +60%, 공격력 +30%');
  const at = (level: number) => statsOf({ ...fresh(), heroLevel: 30, npcs: { ...fresh().npcs, brok: { recruited: true, level, assignedBuilding: null } } });
  assert.ok(at(2).maxHp > at(1).maxHp && at(20).atk > at(19).atk);
});

test('rarer guild members have a higher level cap', () => {
  const caps = RARITY_ORDER.map((r) => getNpcMaxLevel(NPCS.find((n) => n.rarity === r)!));
  assert.ok(caps.every((c, i) => i === 0 || c > caps[i - 1]), caps.join());
});

test('large numbers read in Korean units', () => {
  assert.deepEqual([0, 999.9, 9999, 12345, 1234567, 3.3e8, 5e24].map(formatNum), ['0', '999', '9,999', '1.23만', '123만', '3.30억', '5.00e24']);
});

test('every building, person, monster, zone, piece of gear and icon has its picture', () => {
  const classes = [null, ...Object.keys(CLASSES)] as (ClassId | null)[];
  const urls = [
    ...TOWNS.map((_, town) => art.map(town)),
    ...NPCS.map((n) => art.npcStrike(n.id)),
    ...BUILDINGS.map((b) => art.building(b.id)),
    ...NPCS.map((n) => art.npc(n.id)),
    ...RARITY_ORDER.flatMap((r) => [
      ...classes.flatMap((c) => (Object.keys(HERO_RIG.poses) as HeroPose[]).map((pose) => art.body(c, r, pose))),
      ...[...Object.values(WEAPON_KIND), 'armor', 'helm', 'boots', 'ring', 'cloak'].map((kind) => art.gear(kind, r)),
    ]),
    ...classes.flatMap((c) => SKILLS.map((k) => art.icon(skillIcon(k.id, c)))),
    ...Object.values(RELICS).map((r) => art.icon(r.icon)),
    ...['gold', 'gem', 'chest', 'quests', 'hero', 'gear', 'npcs', 'adventure', 'relics', 'box', 'dungeon'].map((name) => art.icon(`ui-${name}`)),
    ...Object.values(CONSUMABLES).map((c) => art.icon(c.icon)),
    ...(Object.keys(CLASSES) as ClassId[]).flatMap((id) => [0, 3, 4].map((tier) => art.classArt(id, tier))),
    ...TRIALS.map((t) => art.monster(t.boss.name)),
    ...Object.keys(SHEETS).map(art.fx),
    ...GEM_PACKS.map((p) => art.icon(`gems-${p.id}`)),
    ...DUNGEONS.flatMap((d) => [art.dungeon(d.id), art.monster(d.boss.name), art.icon(d.icon)]),
    ...ZONES.flatMap((z) => [art.zone(z.id), ...[...z.monsters, z.boss].map((m) => art.monster(m.name))]),
  ];
  assert.deepEqual(urls.filter((u) => !existsSync(`public${u}`)), []);
});

test('an elite prefix does not change which monster picture is used', () => {
  const [def] = ZONES[1].monsters;
  const elite = rpg.createEnemy(1, 1, 0, true, () => 0);
  assert.notEqual(elite.name, def.name);
  assert.equal(art.monster(elite.name), art.monster(def.name));
});

test('the battle camera keeps the fighters on screen from small phones to wide monitors', () => {
  for (const aspect of [0.6, 0.87, 1.2, 1.3, 1.74, 2]) {
    const cam = cameraFor(aspect);
    assert.ok(Math.abs(cam.w / cam.h - aspect) < 1e-9, 'no stretching');
    assert.ok(cam.x <= 150 && cam.x + cam.w >= 540, `hero and enemy fit at ${aspect}`);
    assert.ok(cam.y <= 110 && cam.y + cam.h >= 310, `heads and feet fit at ${aspect}`);
  }
});

test('a swing winds up, lands on the blow and flows without jumps, for slow and fast fighters', () => {
  for (const period of [0.286, 0.95, 1.8]) {
    const at = (time: number) => swingOf({ since: time, next: period - time, count: 1 });
    const frames = Array.from({ length: 401 }, (_, i) => at((period * i) / 400));
    assert.equal(frames[0].travel, 1, 'the blow lands at full reach');
    assert.ok(Math.abs(frames[400].travel - 1) < 0.01, 'and the next one arrives there');
    assert.deepEqual([...new Set(frames.map((f) => f.phase))], ['strike', 'end', 'idle', 'ready'], `every phase shows at ${period}`);
    for (let i = 1; i <= 400; i++) assert.ok(Math.abs(frames[i].travel - frames[i - 1].travel) < (35 * period) / 400, `no jump at ${i}`);
  }
});

test('a beat counts blows and keeps running between game readings', () => {
  const start = { since: 9, next: 0.1, count: 0, anim: 0, raw: 0.1 };
  const waiting = advance(start, 0, 0.1, 0.02);
  assert.ok(Math.abs(waiting.next - 0.08) < 1e-9);
  const landed = advance(waiting, 1, 0.9, 0.02);
  assert.deepEqual([landed.since, landed.next, landed.count], [0, 0.9, 1]);
  assert.equal(advance(landed, 0.8, 0.85, 0.02).count, 1, 'fading is not another blow');
});

test('the limited summon makes only the picked legendary likelier, and rolls match the odds shown', () => {
  const none = fresh().relics;
  const [plain, wished] = [relicOdds(none), relicOdds(none, 'heart')];
  const sum = (o: typeof plain) => Object.values(o).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum(plain) - 100) < 1e-9 && Math.abs(sum(wished) - 100) < 1e-9);
  assert.ok(wished.heart! > plain.heart! * 2.5 && wished.heart! < 2, String(wished.heart));
  assert.ok(wished.crown! < plain.crown!);
  const rng = seededRng(3);
  let hits = 0;
  for (let i = 0; i < 40_000; i++) if (rollRelic(none, 'common', rng, 'heart') === 'heart') hits++;
  assert.ok(Math.abs(hits / 400 - wished.heart!) < 0.25, String(hits));
  assert.equal(relicOdds({ ...none, heart: RELICS.heart.max }, 'heart').heart, undefined, 'a finished relic never comes out');
  assert.ok(relicDrawCost(1, true) > relicDrawCost(1, false) && relicDrawCost(10, true) < relicDrawCost(1, true) * 10);
  assert.deepEqual(['heart', 'seal', 'x', undefined].map((w) => rpg.migrateSave({ ...createInitialState(), wishRelic: w as never }).wishRelic), ['heart', null, null, null]);
});

test('critical rate grows over the whole game instead of filling up early', () => {
  const crit = (world: number) => statsOf(simulate(3000, world).state).critRate;
  assert.ok(crit(6) < 25, String(crit(6)));
  assert.ok(crit(12) < 50, String(crit(12)));
  assert.ok(crit(24) < 80, String(crit(24)));
});

test('new affixes wait on the worn item until they are taken or left', () => {
  const item = rpg.rollItem(3, 'legendary', seededRng(5));
  const s = { ...rpg.migrateSave(createInitialState()), gems: 40, equipped: { [item.slot]: item } } as SaveState;
  assert.equal(rpg.rerollAffixes({ ...s, gems: REROLL_GEMS.legendary - 1 }, item.slot), null);
  assert.equal(rpg.rerollAffixes({ ...s, equipped: {} }, item.slot), null);
  const rolled = rpg.migrateSave(rpg.rerollAffixes(s, item.slot, seededRng(9))!);
  const waiting = rolled.equipped[item.slot]!;
  assert.deepEqual([rolled.gems, waiting.affixes, waiting.rolled!.length], [40 - REROLL_GEMS.legendary, item.affixes, RARITY_AFFIXES.legendary]);
  assert.equal(new Set(waiting.rolled!.map((a) => a.stat)).size, RARITY_AFFIXES.legendary);
  assert.deepEqual(rpg.settleReroll(rolled, item.slot, false).equipped[item.slot], item);
  assert.deepEqual(rpg.settleReroll(rolled, item.slot, true).equipped[item.slot], { ...item, affixes: waiting.rolled });
  assert.equal(rpg.settleReroll(s, item.slot, true), s);
});

test('each rarity has as many relics as the others, so the odds shown are the real ones', () => {
  const count = (r: string) => Object.values(RELICS).filter((d) => d.rarity === r).length;
  assert.deepEqual(RARITY_ORDER.map(count), [9, 9, 9, 9]);
});

test('every relic belongs to a filter group and boosts something', () => {
  for (const [id, r] of Object.entries(RELICS)) if (id !== 'hourglass') assert.ok(RELIC_KINDS.some((k) => k.stats.some((stat) => r.bonus[stat])), id);
});
