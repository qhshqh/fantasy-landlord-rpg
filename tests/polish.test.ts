import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createInitialState, NPCS, RANKS } from '../src/data/gameData';
import { DAILY_GIFT, GEM_PACKS, GOODS, GROWTH_PASSES, growthGems, MONTHLY_DAILY_GEMS, MONTHLY_GEMS, PACKS } from '../src/data/shopData';
import { art } from '../src/data/townData';
import { nextTutorial, TUTORIALS } from '../src/data/tutorialData';
import { ARROW, arrowAt, CARD_HEIGHT, cardTop } from '../src/utils/tutor';
import type { SaveState } from '../src/types/game';
import { decodeSave, encodeSave, loadSave } from '../src/utils/saveCode';
import { SOUND_FILES, TRACK_FILES } from '../src/utils/sound';
import { plainNum, rankReached, rankSteps } from '../src/utils/rank';
import { addRent, migrateSave, worldPower } from '../src/utils/rpg';
import { buyGems, buyGood, buyMonthly, claimMonthly, goodsLeft, monthlyDaysLeft, passClaims } from '../src/utils/shop';
import { simulate } from './simulate';

const fresh = () => migrateSave(createInitialState());
const NOON = new Date(2027, 0, 5, 12).getTime();
const DAY = 86_400_000;

test('the first purchase of each gem pack pays double, once', () => {
  const [small, , big] = GEM_PACKS;
  const first = buyGems(fresh(), small);
  assert.equal(first.gems, (small.gems + small.bonus) * 2);
  const reloaded = migrateSave(first.state);
  assert.equal(buyGems(reloaded, small).gems, small.gems + small.bonus);
  assert.equal(buyGems(reloaded, big).gems, (big.gems + big.bonus) * 2, 'every pack has its own first time');
});

test('bigger gem packs are a little better value, never by more than 15%', () => {
  const extra = GEM_PACKS.map((p) => p.bonus / p.gems);
  for (let i = 1; i < extra.length; i++) assert.ok(extra[i] > extra[i - 1]);
  assert.ok(extra.at(-1)! < 0.155);
});

test('the monthly pass lasts thirty days, pays once a day and can be renewed near its end', () => {
  const s = buyMonthly(fresh(), NOON)!;
  assert.deepEqual([s.gems, monthlyDaysLeft(s, NOON)], [MONTHLY_GEMS, 30]);
  assert.equal(claimMonthly(s, NOON), null, 'the first day comes with the purchase');
  const next = claimMonthly(s, NOON + DAY)!;
  assert.equal(next.gems, MONTHLY_GEMS + MONTHLY_DAILY_GEMS);
  assert.equal(claimMonthly(migrateSave(next), NOON + DAY), null);
  assert.equal(buyMonthly(s, NOON + 24 * DAY), null, 'too early to renew');
  const renewed = buyMonthly(s, NOON + 26 * DAY)!;
  assert.equal(monthlyDaysLeft(renewed, NOON + 26 * DAY), 34, 'the days left are kept');
  assert.ok(claimMonthly(renewed, NOON + 26 * DAY), 'renewing does not eat the gems of that day');
  assert.deepEqual([monthlyDaysLeft(s, NOON + 30 * DAY), claimMonthly(s, NOON + 30 * DAY)], [0, null]);
});

test('a pass bought when it never ran out becomes a full month', () => {
  const { monthlyUntil: _, ...shop } = fresh().shop;
  const load = (monthlyPass: boolean) => migrateSave({ ...createInitialState(), shop: { ...shop, monthlyPass } as unknown as SaveState['shop'] });
  assert.equal(monthlyDaysLeft(load(true), Date.now()), 30);
  assert.equal(load(false).shop.monthlyUntil, 0);
});

test('the daily gift comes once a day and goods run out until midnight', () => {
  const s = buyGood(fresh(), DAILY_GIFT, NOON)!;
  assert.deepEqual([s.gems, s.gateBoxes], [10, fresh().gateBoxes + 5]);
  assert.equal(buyGood(s, DAILY_GIFT, NOON), null);
  assert.ok(buyGood(s, DAILY_GIFT, NOON + DAY));
  for (const good of GOODS) {
    let rich: SaveState = { ...fresh(), gems: 10_000 };
    for (let i = 0; i < good.limit; i++) rich = buyGood(rich, good, NOON)!;
    assert.equal(rich.gems, 10_000 - good.cost * good.limit);
    assert.equal(buyGood(rich, good, NOON), null, good.name);
    assert.equal(goodsLeft(migrateSave(rich), good, NOON), 0, 'a reload does not refill the shelf');
    assert.equal(goodsLeft(rich, good, NOON + DAY), good.limit);
    assert.equal(buyGood({ ...fresh(), gems: good.cost - 1 }, good, NOON), null);
  }
});

test('a save code brings the same game back and anything else is refused', async () => {
  const s = { ...fresh(), nickname: '한글 이름', heroLevel: 42, gems: 777 };
  const code = await encodeSave(s);
  assert.deepEqual(await decodeSave(`  ${code.slice(0, 40)}\n${code.slice(40)} `), s, 'line breaks from a messenger do no harm');
  for (const bad of ['', 'hello', code.slice(0, -20), `CROWN1.${btoa('{}')}`]) await assert.rejects(decodeSave(bad), `accepted ${bad.slice(0, 12)}`);
});

test('damaged settings fall back to the defaults', () => {
  const settings = { volume: 7, shake: 'no', saver: true } as unknown as SaveState['settings'];
  const s = migrateSave({ ...createInitialState(), settings });
  assert.deepEqual(s.settings, { ...createInitialState().settings, volume: 1, saver: true });
  const quiet = migrateSave({ ...createInitialState(), muted: true, settings: { volume: 0.4 } as SaveState['settings'] });
  assert.equal(quiet.settings.musicVolume, 0, 'a silenced game stays silent');
});

test('lessons come one by one as things open, and can be turned off', () => {
  let s = fresh();
  assert.equal(nextTutorial(s)?.id, 'start');
  s = { ...s, gold: 0, tutorials: ['start'] };
  assert.equal(nextTutorial(s), undefined, 'nothing else is open yet');
  assert.equal(nextTutorial({ ...s, heroLevel: 2 })?.id, 'hero');
  assert.equal(nextTutorial({ ...s, heroLevel: 2, settings: { ...s.settings, tutorial: false } }), undefined);
  const all = { ...s, difficulty: 3, maxUnlockedZone: 5 };
  const worlds = TUTORIALS.filter((t) => t.id.startsWith('world') && t.when(all));
  assert.equal(worlds.length, 18);
  for (const t of TUTORIALS) assert.ok(t.steps.every((step) => step.text.length > 0) && NPCS.some((n) => n.id === t.npc), t.id);
  assert.equal(new Set(TUTORIALS.map((t) => t.id)).size, TUTORIALS.length);
  const everyone = worlds.map((t) => t.steps[0].text).join('\n');
  assert.deepEqual(NPCS.filter((n) => n.unlockZone > 0 && !everyone.includes(n.name)), [], 'every member is announced');
});

test('a player who was already far along is not taught the basics again', () => {
  const { tutorials: _, ...old } = { ...fresh(), heroLevel: 60, maxUnlockedZone: 3, bestProgress: 100 };
  const s = loadSave(old);
  assert.ok(s.tutorials.includes('start') && s.tutorials.includes('world3') && !s.tutorials.includes('world4'));
  assert.equal(nextTutorial(s), undefined);
});

test('a rank needs power, stages and rent together, and never drops', () => {
  const top = RANKS.length - 1;
  for (let i = 1; i <= top; i++) {
    const { power, progress, rent } = RANKS[i];
    const s = { bestProgress: progress, rentCollected: rent };
    assert.equal(rankReached(s, power), i);
    assert.ok(rankReached(s, power - 1) < i && rankReached({ ...s, bestProgress: progress - 1 }, power) < i && rankReached({ ...s, rentCollected: rent * 0.99 }, power) < i);
    for (const step of rankSteps({ ...s, rank: i - 1 }, power)) assert.equal(step.ratio, 1, step.label);
    for (const step of rankSteps({ ...s, rank: i }, power)) assert.equal(step.ratio, 0, step.label);
  }
  assert.deepEqual([60, 300, 12_000, 20_000, 3e7, 3e17].map(plainNum), ['60', '300', '1.2만', '2만', '3000만', '30경']);
  assert.deepEqual(rankSteps({ bestProgress: 9999, rentCollected: 1e30, rank: top }, 1e30), []);
  assert.equal(addRent(fresh(), 50).rentCollected, 50);
  assert.equal(migrateSave({ ...createInitialState(), rank: 99 }).rank, top);
  assert.equal(loadSave({ ...fresh(), rank: 4 }).rank, 4, 'selling gear does not cost a rank');
});

test('ranks spread over the whole game instead of running out early', () => {
  const { milestones } = simulate(1500, 24);
  const reached = (rank: number) => milestones.find((m) => rankReached({ bestProgress: m.progress, rentCollected: m.rent }, m.atk) >= rank)?.world;
  const worlds = RANKS.map((_, i) => reached(i));
  assert.deepEqual(worlds.slice(1), [1, 1, 4, 8, 14, 23]);
});

test('each difficulty has its own growth pass', () => {
  const s = { ...fresh(), difficulty: 1, bossesDefeated: [0, 1], shop: { ...fresh().shop, growthPasses: [0, 1], growthClaimed: [0, 3, 6] } };
  assert.deepEqual([0, 1, 2, 3].map((d) => passClaims(s, d)), [[1, 2, 4, 5], [7], [], []]);
  for (let d = 0; d < 3; d++) assert.ok(growthGems(worldPower(d + 1, 0)) > growthGems(worldPower(d, 0)));
  // The single pass of older saves becomes the first one and keeps what was taken
  const { growthPasses: _, ...oldShop } = fresh().shop;
  const old = migrateSave({ ...createInitialState(), shop: { ...oldShop, growthPass: true, growthClaimed: [0, 1] } as unknown as SaveState['shop'] });
  assert.deepEqual([old.shop.growthPasses, old.shop.growthClaimed], [[0], [0, 1]]);
});

test('the shop and the ranks have their pictures', () => {
  const urls = [
    ...RANKS.map((_, i) => art.icon(`rank-${i}`)),
    ...['ui-power', 'goods-goldrush', 'goods-frenzy', 'goods-clock', 'goods-chest', 'goods-contract', DAILY_GIFT.icon, ...GOODS.map((g) => g.icon)].map(art.icon),
    ...['hero', ...GROWTH_PASSES.map((_, d) => `pass-${d}`), ...PACKS.map((p) => p.id)].map(art.shop),
    '/icon-180.png',
    ...JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')).icons.map((i: { src: string }) => i.src),
  ];
  assert.deepEqual(urls.filter((u) => !existsSync(`public${u}`)), []);
});

test('the lesson card stays in one place, and an arrow points at what it talks about', () => {
  const at = (top: number, height: number) => ({ top, left: 0, width: 100, height });
  const [wallet, badge, skills, tab] = [at(40, 42), at(140, 62), at(575, 100), at(778, 66)];
  const home = cardTop(null, 844);
  for (const box of [wallet, badge, skills, tab, at(125, 660)]) assert.equal(cardTop(box, 844), home);
  assert.equal(arrowAt(badge, home, 390, 844)?.up, true);
  assert.equal(arrowAt(skills, home, 390, 844)?.up, false);
  assert.equal(arrowAt(at(125, 660), home, 390, 844), null, 'a whole screen needs no arrow');
  for (const screen of [568, 640, 844]) {
    for (let y = 0; y < screen - 60; y += 20) {
      const box = at(y, 60);
      const card = cardTop(box, screen);
      assert.ok(card >= 0 && card + CARD_HEIGHT <= screen, `card on screen for ${y} of ${screen}`);
      assert.ok(card >= y + 60 || card + CARD_HEIGHT <= y, `card hides ${y} of ${screen}`);
      assert.ok(Math.abs(arrowAt(box, card, 390, screen)!.top - y) <= 60 + ARROW);
    }
  }
});

test('every sound and track the game asks for has a file', () => {
  for (const name of [...SOUND_FILES, ...TRACK_FILES]) assert.ok(existsSync(`public/audio/${name}.mp3`), name);
});
