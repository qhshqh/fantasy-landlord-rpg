import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialState } from '../src/data/gameData';
import { DUNGEON_ENTRIES, DUNGEON_WAVES, DUNGEONS, FIRST_CLEAR_GEMS } from '../src/data/dungeonData';
import { EXTRA_ENTRY_GEMS } from '../src/data/dungeonData';
import type { SaveState } from '../src/types/game';
import * as D from '../src/utils/dungeon';
import * as rpg from '../src/utils/rpg';

const NOW = new Date(2026, 5, 1, 12).getTime();
const DAY = 24 * 3600_000;
const open = (patch: Partial<SaveState> = {}): SaveState => ({ ...rpg.migrateSave(createInitialState()), maxUnlockedZone: 4, ...patch });

test('dungeons open one by one and the first is there from the start', () => {
  const fresh = rpg.migrateSave(createInitialState());
  assert.deepEqual(DUNGEONS.filter((d) => D.isDungeonOpen(fresh, d.id)).map((d) => d.id), ['vault']);
  assert.ok(DUNGEONS.every((d) => D.isDungeonOpen(open(), d.id)));
  assert.ok(D.isDungeonOpen({ ...fresh, difficulty: 1 }, 'barracks'), 'a new difficulty closes nothing');
  assert.equal(D.winDungeon(fresh, 'barracks', 1, NOW), null);
});

test('a win pays, unlocks the next floor and spends one entry; tomorrow they are back', () => {
  let s = open();
  for (let floor = 1; floor <= DUNGEON_ENTRIES; floor++) {
    const won = D.winDungeon(s, 'ruins', floor, NOW)!;
    assert.equal(won.reward.gems, FIRST_CLEAR_GEMS);
    assert.equal(won.state.consumables.relicShard, s.consumables.relicShard + won.reward.items.relicShard!);
    s = won.state;
  }
  assert.deepEqual([D.bestFloor(s, 'ruins'), D.entriesLeft(s, 'ruins', NOW), D.entriesLeft(s, 'vault', NOW)], [2, 0, 2]);
  assert.equal(D.winDungeon(s, 'ruins', 3, NOW), null);
  const sweep = D.winDungeon(s, 'ruins', 2, NOW + DAY)!;
  assert.deepEqual([sweep.reward.gems, D.bestFloor(sweep.state, 'ruins'), D.entriesLeft(sweep.state, 'ruins', NOW + DAY)], [0, 2, 1]);
  assert.deepEqual(rpg.migrateSave(JSON.parse(JSON.stringify(s))).dungeons, s.dungeons);
});

test('gems buy one more entry a day, only after the free ones are gone', () => {
  const win = (s: SaveState) => D.winDungeon(s, 'vault', D.nextFloor(s, 'vault'), NOW)!.state;
  const fresh = open({ gems: 100 });
  assert.equal(D.buyEntry(fresh, 'vault', NOW), null);
  const spent = win(win(fresh));
  assert.equal(D.buyEntry({ ...spent, gems: EXTRA_ENTRY_GEMS - 1 }, 'vault', NOW), null);
  const bought = D.buyEntry(spent, 'vault', NOW)!;
  assert.deepEqual([spent.gems - bought.gems, D.entriesLeft(bought, 'vault', NOW), D.bestFloor(bought, 'vault')], [EXTRA_ENTRY_GEMS, 1, 2]);
  const done = win(rpg.migrateSave(JSON.parse(JSON.stringify(bought))));
  assert.deepEqual([D.entriesLeft(done, 'vault', NOW), D.buyEntry(done, 'vault', NOW)], [0, null], 'once a day, also after a reload');
  assert.equal(D.entriesLeft(done, 'vault', NOW + DAY), 2, 'the bought one does not carry over');
});

test('the monthly pass adds an entry to every dungeon, and one paid for after it ran out still counts', () => {
  let s = open({ gems: 100 });
  s = { ...s, shop: { ...s.shop, monthlyUntil: NOW + 1000 } };
  for (const { id } of DUNGEONS) assert.equal(D.entriesLeft(s, id, NOW), 3);
  for (let i = 0; i < 3; i++) s = D.winDungeon(s, 'vault', D.nextFloor(s, 'vault'), NOW)!.state;
  assert.equal(D.entriesLeft(s, 'vault', NOW), 0);
  assert.equal(D.entriesLeft(s, 'vault', NOW + 2000), 0);
  assert.equal(D.entriesLeft(D.buyEntry(s, 'vault', NOW + 2000)!, 'vault', NOW + 2000), 1);
});

test('a strong player starts higher instead of wasting entries on easy floors', () => {
  const s = open({ bestProgress: 300 });
  assert.equal(D.nextFloor(s, 'vault'), 25);
  assert.equal(D.winDungeon(s, 'vault', 24, NOW), null);
  assert.equal(D.nextFloor(D.winDungeon(s, 'vault', 25, NOW)!.state, 'vault'), 26);
});

test('floors cannot be skipped or swept before they are cleared', () => {
  assert.equal(D.winDungeon(open(), 'vault', 0, NOW), null);
  assert.equal(D.winDungeon(open(), 'vault', 2, NOW), null);
});

test('every dungeon pays something on every floor and more on higher ones', () => {
  const s = open();
  for (const { id } of DUNGEONS) {
    const total = (floor: number) => {
      const r = D.dungeonReward(s, id, floor);
      return r.gold + r.xp + Object.values(r.items).reduce((a, b) => a + b, 0);
    };
    assert.ok(total(1) > 0 && total(40) > total(1), id);
  }
});

test('guards stand before the boss and each floor is harder', () => {
  const foe = (floor: number, wave: number) => D.dungeonFoe({ id: 'quarry', floor, wave }, () => 0);
  assert.deepEqual([1, 2, 3, DUNGEON_WAVES].map((w) => foe(1, w).isBoss), [false, false, false, true]);
  assert.equal(foe(1, DUNGEON_WAVES).name, '원석거인 그라드');
  for (let floor = 1; floor < 100; floor++) {
    // A zone starts a little softer than the last one ended, so compare floors a zone apart
    assert.ok(foe(floor + 6, 1).maxHp > foe(floor, 1).maxHp, `floor ${floor}`);
  }
});

test('a damaged dungeon log loads as an empty one', () => {
  const s = rpg.migrateSave({ gold: 1, dungeons: { vault: { best: 'x', used: null }, moon: { best: 9 } } } as never);
  assert.deepEqual([D.bestFloor(s, 'vault'), D.entriesLeft(s, 'vault', NOW), Object.keys(s.dungeons)], [0, 2, ['vault']]);
});
