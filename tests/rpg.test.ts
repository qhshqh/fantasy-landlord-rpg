import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { BUILDINGS, createInitialState, NPCS, SKILLS, ZONES } from '../src/data/gameData';
import { ACHIEVEMENTS, CLASSES, INVENTORY_MAX, LEGENDS, QUESTS, RARITY_AFFIXES, RARITY_ORDER, RELIC_KINDS, RELICS } from '../src/data/rpgData';
import { cameraFor, follow } from '../src/components/battle/camera';
import { WEAPON_KIND } from '../src/data/heroRig';
import { art, skillIcon } from '../src/data/townData';
import type { ClassId, SaveState } from '../src/types/game';
import { computeDerivedStats, formatNum, getNpcMaxLevel, npcBonusText } from '../src/utils/format';
import * as rpg from '../src/utils/rpg';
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

test('class tier rises at levels 10, 25 and 40', () => {
  assert.deepEqual([1, 10, 24, 25, 39, 40, 99].map(rpg.classTier), [0, 0, 0, 1, 1, 2, 2]);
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

test('a weapon is named after what the class swings, other gear keeps its name', () => {
  const item = { ...rpg.rollItem(0, 'epic', seededRng(3)), slot: 'weapon' as const, name: '날카로운 고블린 대검' };
  assert.equal(rpg.itemName(item, 'knight'), '날카로운 고블린 대검');
  assert.equal(rpg.itemName(item, 'mage'), '날카로운 고블린 대현자지팡이');
  assert.equal(rpg.itemName({ ...item, name: LEGENDS.weapon.name }, 'mage'), LEGENDS.weapon.name);
  assert.equal(rpg.itemName({ ...item, slot: 'helm', name: '튼튼한 요정 투구' }, 'mage'), '튼튼한 요정 투구');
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

test('every zone and difficulty is harder than the one before', () => {
  let last = 0;
  for (let d = 0; d < 3; d++) {
    for (const z of ZONES) {
      const foe = rpg.createEnemy(z.id, 1, d, false, () => 0.99);
      assert.ok(foe.maxHp > last, `difficulty ${d} zone ${z.id}`);
      last = foe.maxHp;
    }
  }
});

test('every monster weakness is a damaging skill', () => {
  const skills = SKILLS.map((k) => k.id).filter((id) => id !== 'lords_blessing' && id !== 'class_ultimate');
  for (const z of ZONES) for (const m of [...z.monsters, z.boss]) assert.ok(skills.includes(m.weak), m.name);
});

test('pacing: normal difficulty takes a sitting, not seconds and not days', () => {
  const { milestones } = simulate(240, 6);
  assert.equal(milestones.length, 6);
  assert.ok(milestones[0].minutes >= 0.5 && milestones[0].minutes <= 5, `first boss at ${milestones[0].minutes}m`);
  assert.ok(milestones[5].minutes >= 12 && milestones[5].minutes <= 120, `final boss at ${milestones[5].minutes}m`);
  assert.ok(milestones.every((m) => m.fightSec >= 3 && m.fightSec <= 120));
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
    art.map,
    ...BUILDINGS.map((b) => art.building(b.id)),
    ...NPCS.map((n) => art.npc(n.id)),
    ...RARITY_ORDER.flatMap((r) => [
      ...classes.flatMap((c) => [art.body(c, r, 'idle'), art.body(c, r, 'attack')]),
      ...[...Object.values(WEAPON_KIND), 'armor', 'helm', 'boots', 'ring', 'cloak'].map((kind) => art.gear(kind, r)),
    ]),
    ...classes.flatMap((c) => SKILLS.map((k) => art.icon(skillIcon(k.id, c)))),
    ...Object.values(RELICS).map((r) => art.icon(r.icon)),
    ...['gold', 'gem', 'chest', 'quests', 'hero', 'gear', 'npcs', 'adventure', 'relics'].map((name) => art.icon(`ui-${name}`)),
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

test('battle motion glides to its target without overshooting, at any frame rate', () => {
  const run = (fps: number) => { let v = 0; for (let i = 0; i < fps / 10; i++) v = follow(v, 1, 1 / fps); return v; };
  assert.ok(follow(0, 1, 1 / 60) < 0.6);
  assert.ok(run(30) > 0.9 && run(120) <= 1 && Math.abs(run(30) - run(120)) < 0.01);
});

test('every relic belongs to a filter group and boosts something', () => {
  for (const [id, r] of Object.entries(RELICS)) if (id !== 'hourglass') assert.ok(RELIC_KINDS.some((k) => k.stats.some((stat) => r.bonus[stat])), id);
});
