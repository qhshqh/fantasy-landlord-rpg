import type { MutableRefObject } from 'react';
import { BUILDINGS } from './data/gameData';
import {
  CONSUMABLES,
  DISPATCH_MAX,
  ELIXIR_SEC,
  FOOD_SEC,
  LEASES,
  PIECES_PER_CONTRACT,
  RIVAL_LORDS,
  STONE_LEVELS,
  TICKET_SEC,
} from './data/estateData';
import type { BuildingId, ConsumableId, DerivedStats, DungeonId, EquipSlot, LeaseId, SaveState } from './types/game';
import { bestFloor, buyEntry, dungeonDef, dungeonFoe, entriesLeft, isDungeonOpen, nextFloor, winDungeon, type DungeonReward } from './utils/dungeon';
import type { BoxPrize, DispatchReport } from './utils/estate';
import { claimDispatch, harvest, openBox, rushDispatch, sendDispatch, settleBox, specialBoss, spend, trialBoss } from './utils/estate';
import { formatNum, hasMonthlyPass } from './utils/format';
import type { Enemy } from './utils/rpg';
import { addGold, itemName, rerollAffixes, settleReroll, stageProgress } from './utils/rpg';
import { sfx } from './utils/sound';
import { isWebPortal } from './platform/sdk';

export const rewardText = ({ gold, xp, gems, items }: DungeonReward): string =>
  [
    gold > 0 && `+${formatNum(gold)}G`,
    xp > 0 && `경험치 +${formatNum(xp)}`,
    ...(Object.entries(items) as [ConsumableId, number][]).map(([id, n]) => n > 0 && `${CONSUMABLES[id].name} +${n}`),
    gems > 0 && `첫 정복 다이아 +${gems}`,
  ]
    .filter(Boolean)
    .join(' · ');

interface EstateContext {
  stateRef: MutableRefObject<SaveState>;
  statsRef: MutableRefObject<DerivedStats>;
  update: (fn: (s: SaveState) => SaveState) => void;
  pushLog: (text: string) => void;
  addBuff: (kind: 'food' | 'elixir', seconds: number) => void;
  beginFight: (foe: Enemy) => void;
  setPrize: (prize: BoxPrize | null) => void;
}

/** What the player can do with boxes, raids, leases, building resources and dispatches. */
export function estateActions({ stateRef, statsRef, update, pushLog, addBuff, beginFight, setPrize }: EstateContext) {
  const buildingName = (id: BuildingId) => BUILDINGS.find((b) => b.id === id)!.name;
  /** Uses up some of a resource and applies its effect; false when there is not enough. */
  const consume = (item: ConsumableId, n: number, fn: (s: SaveState) => SaveState = (s) => s): boolean => {
    if (stateRef.current.consumables[item] < n) return false;
    update((s) => fn(spend(s, item, n)));
    sfx.upgrade();
    return true;
  };

  return {
    openBox() {
      const { state, prize } = openBox(stateRef.current);
      if (!prize) return;
      update(() => state);
      setPrize(prize);
      if (prize.kind === 'item' && (prize.item.rarity === 'epic' || prize.item.rarity === 'legendary')) sfx.reveal(prize.item.rarity);
      else sfx.coin();
    },
    settleBox(choice: 'equip' | 'sell' | 'keep') {
      const { boxItem, heroClass } = stateRef.current;
      if (!boxItem) return;
      update((s) => settleBox(s, choice));
      setPrize(null);
      if (choice === 'sell') return sfx.coin();
      sfx.upgrade();
      pushLog(`📦 [${itemName(boxItem, heroClass)}]을(를) ${choice === 'equip' ? '착용했습니다.' : '가방에 넣었습니다.'}`);
    },
    toggleAutoBox() {
      if (!isWebPortal && !hasMonthlyPass(stateRef.current)) {
        pushLog('🔒 연속 자동 개봉은 [건물주 편의 정액권]이 있으면 쓸 수 있습니다.');
        return;
      }
      update((s) => ({ ...s, autoBox: !s.autoBox }));
    },

    startRaidBattle() {
      const { raid } = stateRef.current;
      if (!raid) return;
      const foe = specialBoss('raid', raid.bossPower);
      beginFight(foe);
      pushLog(`⚔️ [${buildingName(raid.buildingId)}] 탈환 전투 시작! [${foe.name}]을(를) 쓰러뜨리세요!`);
    },
    /** The key is only used up once the boss falls. */
    startGateBattle() {
      const s = stateRef.current;
      if (s.consumables.gateKey < 1) return;
      const foe = specialBoss('gate', stageProgress(s));
      beginFight(foe);
      pushLog(`🗝️ 균열이 열렸습니다! [${foe.name}]이(가) 나타났습니다!`);
    },

    /** Promotion is won, not given: losing costs nothing. */
    startTrial() {
      const foe = trialBoss(stateRef.current);
      if (!foe) return;
      beginFight(foe);
      pushLog(`⚜️ 승급 심사 시작! [${foe.name}]을(를) 쓰러뜨리세요!`);
    },

    /** Fights the next floor. The entry is only spent once its boss falls. */
    startDungeon(id: DungeonId) {
      const s = stateRef.current;
      if (!isDungeonOpen(s, id) || entriesLeft(s, id, Date.now()) < 1) return;
      const floor = nextFloor(s, id);
      beginFight(dungeonFoe({ id, floor, wave: 1 }));
      pushLog(`🚪 [${dungeonDef(id).name}] ${floor}층에 들어왔습니다!`);
    },
    /** Collects the best cleared floor again without a fight. */
    sweepDungeon(id: DungeonId) {
      const won = winDungeon(stateRef.current, id, bestFloor(stateRef.current, id), Date.now());
      if (!won) return;
      update(() => won.state);
      sfx.coin();
      pushLog(`🧹 [${dungeonDef(id).name}] 소탕! ${rewardText(won.reward)}`);
    },

    buyDungeonEntry(id: DungeonId) {
      const next = buyEntry(stateRef.current, id, Date.now());
      if (!next) return;
      update(() => next);
      sfx.coin();
      pushLog(`🎟️ [${dungeonDef(id).name}] 오늘 입장 +1회`);
    },

    rerollAffixes(slot: EquipSlot) {
      const next = rerollAffixes(stateRef.current, slot);
      if (!next) return;
      update(() => next);
      sfx.upgrade();
    },
    settleReroll(slot: EquipSlot, take: boolean) {
      update((s) => settleReroll(s, slot, take));
      if (take) sfx.upgrade();
    },

    setLease(id: BuildingId, lease: LeaseId) {
      update((s) => ({ ...s, buildings: { ...s.buildings, [id]: { ...s.buildings[id], lease } } }));
      sfx.upgrade();
      pushLog(`📑 [${buildingName(id)}] 임대 정책: ${LEASES[lease].name} (${LEASES[lease].desc})`);
    },

    harvest(ids: BuildingId[]) {
      const { state, gains } = harvest(stateRef.current, ids, Date.now());
      const found = Object.entries(gains) as [ConsumableId | 'gems', number][];
      if (found.length === 0) return;
      update(() => state);
      sfx.coin();
      pushLog(`🧺 수확! ${found.map(([item, n]) => `${item === 'gems' ? '다이아' : CONSUMABLES[item].name} +${n}`).join(' · ')}`);
    },
    useFood() {
      if (consume('food', 1)) addBuff('food', FOOD_SEC);
    },
    useElixir() {
      if (consume('elixir', 1)) addBuff('elixir', ELIXIR_SEC);
    },
    useTicket() {
      const gold = Math.floor(statsRef.current.totalRentPerSec * TICKET_SEC);
      if (consume('goldTicket', 1, (s) => addGold(s, gold))) pushLog(`🎫 황금 티켓! 월세 10분치 +${formatNum(gold)}G`);
    },
    forgeWithStone(slot: EquipSlot, stone: keyof typeof STONE_LEVELS) {
      consume(stone, 1, (s) => ({ ...s, equipment: { ...s.equipment, [slot]: s.equipment[slot] + STONE_LEVELS[stone] } }));
    },
    takeContractPieces: () => consume('contract', PIECES_PER_CONTRACT),

    speedUpDispatch() {
      if (!stateRef.current.dispatch) return;
      update((s) => (s.dispatch ? { ...s, dispatch: { ...s.dispatch, endsAt: Date.now() } } : s));
      sfx.upgrade();
      pushLog('⚡ 광고 보상으로 상권 파견이 즉시 완료되었습니다! 보상을 수령하세요.');
    },
    sendDispatch(rivalId: string, npcIds: string[]) {
      const before = stateRef.current;
      update((s) => sendDispatch(s, rivalId, npcIds, Date.now()));
      if (stateRef.current === before) return;
      sfx.upgrade();
      pushLog(`🚩 길드원 ${Math.min(DISPATCH_MAX, npcIds.length)}명이 [${RIVAL_LORDS.find((r) => r.id === rivalId)!.name}]의 상권으로 떠났습니다. 2시간 뒤 돌아옵니다.`);
    },
    rushDispatch() {
      const next = rushDispatch(stateRef.current, Date.now());
      if (!next) return;
      update(() => next);
      sfx.coin();
    },
    claimDispatch(): DispatchReport | null {
      const done = claimDispatch(stateRef.current, Date.now());
      if (!done) return null;
      update(() => done.state);
      if (done.report.won) sfx.bossVictory();
      else sfx.coin();
      return done.report;
    },
  };
}
