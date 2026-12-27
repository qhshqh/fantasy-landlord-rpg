import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BUILDINGS,
  createInitialState,
  FANTASY_EVENTS,
  NPCS,
  RANKS,
  RARITY_META,
  SKILLS,
  ZONES,
} from './data/gameData';
import { AUTO_BOX_SEC, RAID_AWAY_SEC, RAID_GAP_RANDOM_SEC, RAID_GAP_SEC, RARITY_POWER, SHARDS_PER_DRAW } from './data/estateData';
import { DUNGEON_WAVES } from './data/dungeonData';
import { GEM_PACKS, GROWTH_PASSES, growthGems, MONTHLY_DAILY_GEMS, MONTHLY_DAYS, MONTHLY_GEMS, type Good } from './data/shopData';
import { estateActions, rewardText } from './estateActions';
import { dungeonDef, dungeonFoe, winDungeon } from './utils/dungeon';
import { encodeSave, loadSave } from './utils/saveCode';
import { rankReached } from './utils/rank';
import { buyGems, buyGood, buyMonthly, claimMonthly, passClaims } from './utils/shop';
import {
  BOUNTY_GEMS,
  CHEST_GEMS,
  CLASS_CHANGE_GEMS,
  CLASS_LEVELS,
  CLASS_TIER_MULT,
  CLASSES,
  difficultyName,
  MAX_SKILL_LEVEL,
  OFFLINE_MAX_SEC,
  PARTY_MAX,
  QUESTS,
  relicDrawCost,
  RELICS,
  rollRelic,
  SKILL_DMG_PER_LEVEL,
  STAT_POINTS_PER_LEVEL,
  STAT_RESET_GEMS,
  LEGENDS,
} from './data/rpgData';
import type {
  AdBoostKind,
  BattleSnapshot,
  BmPackId,
  BuildingId,
  ClassId,
  EquipSlot,
  FantasyEventDef,
  Goal,
  HeroStat,
  Item,
  RelicId,
  RelicPullResult,
  SaveState,
  Settings,
  SkillId,
} from './types/game';
import type { BoxPrize, FightReward } from './utils/estate';
import { autoChoice, boxesFrom, isAway, openBox, settleBox, spend, startRaid, trendOf, trendSlot, winGate, winRaid } from './utils/estate';
import {
  computeDerivedStats,
  bulkCost,
  formatNum,
  hasMonthlyPass,
  getBuildingCost,
  getBuildingUnlockedSlots,
  getEquipCost,
  getNpcMaxLevel,
  getNpcUpgradeCost,
  npcBonusText,
} from './utils/format';
import {
  addGold,
  addRent,
  addItem,
  autoSkills,
  bossStage,
  bountyReward,
  claimAchievement,
  claimBounty,
  claimQuest,
  gearLook,
  itemName,
  createEnemy,
  dropChance,
  equipBest,
  equipItem,
  gainXp,
  goalValue,
  isZoneUnlocked,
  isWorldCleared,
  KILLS_PER_STAGE,
  knownSkill,
  lastStage,
  mainQuestReward,
  migrateSave,
  nextStage,
  promote,
  retreatStage,
  offlineReward,
  rollItem,
  sellItems,
  stageProgress,
  trialReady,
  nextDifficulty,
  worldName,
  worldPower,
  contractPool,
} from './utils/rpg';
import type { Enemy, OfflineReward } from './utils/rpg';
import { WEAPON_KIND, type WeaponKind } from './data/heroRig';
import { sfx } from './utils/sound';
import { gameplayStart, happytime, initPlatform, isWebPortal, requestMidgameAd, requestRewardedAd, safeStorage } from './platform/sdk';

const SAVE_KEY = 'crown_and_coin_fantasy_rpg_v1';
const PREVIOUS_KEY = `${SAVE_KEY}_previous`;
const NO_BUFFS = { blessing: false, goldRush: false, frenzy: false };
const HERO_X = 236;
const ENEMY_X = 465;

const HEAVY_EVERY = 4; // every 4th boss attack is a heavy one
const HEAVY_CHARGE_SEC = 1.5;
const HEAVY_MULT = 1.85;
const ENRAGE_MULT = 1.4;
const PHOENIX_COOLDOWN = 60;
const ALLY_ATTACK_SEC = 1.6;
/** What a guild member's blow sounds like. */
const ALLY_WEAPON: Record<'melee' | 'ranged' | 'magic', WeaponKind> = { melee: 'sword', ranged: 'dagger', magic: 'staff' };
/** When in each round the i-th guild member strikes. */
const allyTurn = (i: number) => (ALLY_ATTACK_SEC * (i + 1)) / PARTY_MAX;
const BOSS_FIRST_GEMS = 10;
const ELITE_GEM_CHANCE = 0.3;
const LOOT_TOAST_MS = 6000;
const EVENT_FIRST_SEC = 300;
const EVENT_GAP_SEC = 480; // visitors come every 8-12 minutes
const EVENT_GAP_RANDOM_SEC = 240;

type Timers = { blessing: number; goldRush: number; frenzy: number; elixir: number; food: number; study: number };
type Cooldowns = Record<SkillId, number>;

const zeroCooldowns = (): Cooldowns => ({
  golden_slash: 0,
  crimson_meteor: 0,
  lords_blessing: 0,
  allied_frenzy: 0,
  class_ultimate: 0,
});

/** Raiders use a longer absence: coming back after half an hour always finds a building taken. */
const raidWhileAway = (s: SaveState, seconds: number): SaveState => (seconds >= RAID_AWAY_SEC ? startRaid(s, Date.now()) : s);
const nextRaidSec = () => RAID_GAP_SEC + Math.random() * RAID_GAP_RANDOM_SEC;

function loadGame(): { state: SaveState; offline: OfflineReward | null } {
  const raw = safeStorage.getItem(SAVE_KEY);
  if (!raw) return { state: migrateSave(createInitialState()), offline: null };
  try {
    const state = loadSave(JSON.parse(raw) as Partial<SaveState>);
    const offline = offlineReward(state, computeDerivedStats(state, NO_BUFFS), Date.now());
    return { state: offline ? raidWhileAway(gainXp(addGold(state, offline.gold), offline.xp), offline.seconds) : state, offline };
  } catch (err) {
    // Autosave is about to overwrite this slot, so keep the unreadable save for recovery.
    console.error('저장 데이터를 읽지 못했습니다. 백업해 두고 새로 시작합니다.', err);
    safeStorage.setItem(`${SAVE_KEY}_backup`, raw);
    return { state: migrateSave(createInitialState()), offline: null };
  }
}

export function useGame() {
  const [initial] = useState(loadGame);
  const [state, setState] = useState<SaveState>(initial.state);
  const [offline, setOffline] = useState<OfflineReward | null>(initial.offline);
  const [cooldowns, setCooldowns] = useState<Cooldowns>(zeroCooldowns);
  const [buffTimers, setBuffTimers] = useState<Timers>({ blessing: 0, goldRush: 0, frenzy: 0, elixir: 0, food: 0, study: 0 });
  const [logs, setLogs] = useState([{ id: 0, text: '여정을 시작합니다! 퀘스트 탭을 보면 다음 할 일을 알 수 있어요.' }]);
  const [activeEvent, setActiveEvent] = useState<FantasyEventDef | null>(null);
  const [loot, setLoot] = useState<Item | null>(null);
  const [prize, setPrize] = useState<BoxPrize | null>(() => (initial.state.boxItem ? { kind: 'item', item: initial.state.boxItem } : null));
  const [slot, setSlot] = useState(() => trendSlot(Date.now()));
  const trend = trendOf(slot);

  const pushLog = useCallback((text: string) => setLogs((prev) => [{ id: prev[0].id + 1, text }, ...prev].slice(0, 30)), []);

  const blessingOn = buffTimers.blessing > 0;
  const goldRushOn = buffTimers.goldRush > 0;
  const frenzyOn = buffTimers.frenzy > 0;
  const elixirOn = buffTimers.elixir > 0;
  const foodOn = buffTimers.food > 0;
  const studyOn = buffTimers.study > 0;
  const stats = useMemo(
    () => computeDerivedStats(state, { blessing: blessingOn, goldRush: goldRushOn, frenzy: frenzyOn, elixir: elixirOn, food: foodOn, study: studyOn, trend }),
    [state, blessingOn, goldRushOn, frenzyOn, elixirOn, foodOn, studyOn, trend]
  );

  // The refs are the live game; React state is the copy the UI shows.
  const stateRef = useRef(state);
  const statsRef = useRef(stats);
  useLayoutEffect(() => {
    statsRef.current = stats;
  }, [stats]);
  const cooldownsRef = useRef(cooldowns);
  const buffsRef = useRef(buffTimers);

  const [firstEnemy] = useState(() => createEnemy(state.currentZone, state.stageInZone, state.difficulty));
  const enemyRef = useRef<Enemy>(firstEnemy);

  const [hud, setHud] = useState(() => ({
    heroHp: stats.maxHp,
    enemyHp: firstEnemy.hp,
    enemyMaxHp: firstEnemy.maxHp,
    enemyName: firstEnemy.name,
    enemyIsBoss: firstEnemy.isBoss,
    enemyIsElite: firstEnemy.elite !== null,
    special: firstEnemy.special,
    run: firstEnemy.run,
    enemyWeak: firstEnemy.def.weak,
    enemyKey: firstEnemy.def.name,
    charging: false,
    stageKills: 0,
  }));

  const [firstSnapshot] = useState<BattleSnapshot>(() => ({
    heroHp: stats.maxHp,
    heroMaxHp: stats.maxHp,
    heroAttackAnim: 0,
    heroNext: 9,
    heroHurtAnim: 0,
    enemyName: firstEnemy.name,
    enemyType: firstEnemy.def.type,
    enemyColor: firstEnemy.def.color,
    enemyAccent: firstEnemy.def.accent,
    enemyIsBoss: firstEnemy.isBoss,
    enemyHp: firstEnemy.hp,
    enemyMaxHp: firstEnemy.maxHp,
    enemyAttackAnim: 0,
    enemyNext: 9,
    enemyHurtAnim: 0,
    zoneId: state.currentZone,
    dungeon: null,
    stageInZone: state.stageInZone,
    rankIndex: stats.rankIndex,
    enemyElite: firstEnemy.elite,
    enemyCharge: 0,
    enemyEnraged: false,
    enemyBurning: false,
    enemySpawnAnim: 1,
    frenzyActive: false,
    heroClass: state.heroClass,
    heroTier: state.classTier,
    gear: {},
    shake: 0,
    difficulty: state.difficulty,
    allyNpcs: [],
    blessingActive: false,
    goldRushActive: false,
    floatingTexts: [],
    vfx: [],
  }));
  const snapshotRef = useRef(firstSnapshot);

  /** Another save has taken this one's place and the page is about to reload. */
  const replaced = useRef(false);

  /** When the screen was turned off or the game left, else null. */
  const awaySince = useRef<number | null>(null);

  const battle = useRef({
    nextId: 1,
    atkTimer: 0,
    enemyTimer: 0,
    allyTimer: 0,
    eventTimer: EVENT_FIRST_SEC,
    raidTimer: RAID_GAP_SEC,
    boxTimer: 0,
    stageKills: 0,
    phoenixCd: 0,
    pendingHits: [] as { delay: number; damage: number }[],
  });

  const spawnText = useCallback((x: number, y: number, text: string, color: string, size = 16) => {
    snapshotRef.current.floatingTexts.push({
      id: battle.current.nextId++,
      x: x + (Math.random() - 0.5) * 34,
      y,
      text,
      color,
      size,
      life: 0.95,
      maxLife: 0.95,
      vy: -42,
    });
  }, []);

  const spawnVfx = useCallback(
    (kind: BattleSnapshot['vfx'][number]['kind'], x: number, y: number, color: string, duration = 0.38) => {
      snapshotRef.current.vfx.push({ id: battle.current.nextId++, kind, x, y, life: duration, maxLife: duration, color });
    },
    []
  );

  const buzz = useCallback((ms: number) => {
    if (stateRef.current.settings.vibrate) navigator.vibrate?.(ms);
  }, []);

  /** The only way game state changes. Level-ups are celebrated here, wherever the XP came from. */
  const update = useCallback(
    (fn: (s: SaveState) => SaveState) => {
      const before = stateRef.current;
      const after = fn(before);
      if (after === before) return;
      stateRef.current = after;
      setState(after);
      const gained = after.heroLevel - before.heroLevel;
      if (gained <= 0) return;
      sfx.levelUp();
      snapshotRef.current.heroHp = statsRef.current.maxHp;
      spawnVfx('levelup', HERO_X, 245, '#fde047', 1);
      spawnText(HERO_X, 170, `LEVEL UP! Lv.${after.heroLevel}`, '#fde047', 22);
      pushLog(`🎊 레벨 ${after.heroLevel} 달성! 능력치 +${gained * STAT_POINTS_PER_LEVEL}, 스킬 포인트 +${gained}`);
      if (trialReady(after) && !trialReady(before)) pushLog('⚜️ 승급 심사를 볼 수 있습니다! 심사관을 쓰러뜨리면 승급합니다.');
      else if (!after.heroClass && before.heroLevel < CLASS_LEVELS[0] && after.heroLevel >= CLASS_LEVELS[0]) pushLog('⚜️ 전직할 수 있습니다! 영웅 탭에서 직업을 고르세요.');
    },
    [pushLog, spawnText, spawnVfx]
  );

  const spawnEnemy = useCallback((forceElite = false) => {
    const s = stateRef.current;
    enemyRef.current = createEnemy(s.currentZone, s.stageInZone, s.difficulty, forceElite);
    snapshotRef.current.enemySpawnAnim = 1;
    battle.current.enemyTimer = 0;
  }, []);

  const goTo = useCallback(
    (patch: Partial<SaveState>) => {
      battle.current.stageKills = 0;
      battle.current.pendingHits = [];
      update((s) => {
        const next = { ...s, ...patch };
        return { ...next, bestProgress: Math.max(s.bestProgress, stageProgress(next)) };
      });
      spawnEnemy();
    },
    [spawnEnemy, update]
  );

  const findItem = useCallback(
    (item: Item) => {
      const { state: next, sold } = addItem(stateRef.current, item);
      update(() => next);
      const meta = RARITY_META[item.rarity];
      spawnVfx('loot', ENEMY_X, 250, meta.color, 0.9);
      if (sold === 'full') pushLog(`🎒 가방이 가득 차 [${itemName(item, next.heroClass)}]을(를) 팔았습니다.`);
      if (sold || item.rarity === 'common') return;
      pushLog(`🎁 [${meta.label}] ${itemName(item, next.heroClass)} 획득!`);
      if (item.rarity !== 'rare') {
        sfx.loot();
        setLoot(item);
      }
    },
    [pushLog, spawnVfx, update]
  );

  const beginFight = useCallback((foe: Enemy) => {
    battle.current.pendingHits = [];
    battle.current.enemyTimer = 0;
    enemyRef.current = foe;
    snapshotRef.current.enemySpawnAnim = 1;
    snapshotRef.current.heroHp = statsRef.current.maxHp;
    sfx.bossWarning();
  }, []);

  /** Pays for a boss fought outside the stages; the hunt goes on where it was. */
  const winSpecial = useCallback(
    (won: { state: SaveState; reward: FightReward } | null, title: string) => {
      if (won) {
        const { gold, gems, boxes, item } = won.reward;
        update(() => won.state);
        setLoot(item);
        const parts = [gold > 0 && `+${formatNum(gold)}G`, `다이아 +${gems}`, boxes > 0 && `전리품 상자 +${boxes}`, itemName(item, won.state.heroClass)];
        pushLog(`🏆 ${title} ${parts.filter(Boolean).join(' · ')}`);
      }
      spawnEnemy();
    },
    [pushLog, spawnEnemy, update]
  );

  const onEnemyDefeated = useCallback(() => {
    const s = stateRef.current;
    const st = statsRef.current;
    const b = battle.current;
    const foe = enemyRef.current;
    const midas = st.powers.includes('midas') && Math.random() < 0.1;
    const gold = Math.max(1, Math.floor(foe.gold * st.goldGainMult * (midas ? 5 : 1)));
    const xp = foe.xp * st.xpMult;
    const firstBossKill = foe.isBoss && !foe.special && !s.bossesDefeated.includes(s.currentZone);
    const boxes = foe.special ? 0 : boxesFrom(foe);
    const gems = foe.special ? 0 : foe.isBoss ? (firstBossKill ? BOSS_FIRST_GEMS : 1) : foe.elite && Math.random() < ELITE_GEM_CHANCE ? 1 : 0;

    spawnText(468, 195, `${midas ? '미다스! ' : ''}+${formatNum(gold)}G`, '#facc15', midas ? 22 : 18);
    if (gems > 0) spawnText(490, 170, `다이아 +${gems}`, '#67e8f9', 17);
    if (boxes > 0) spawnText(440, 150, `전리품 상자 +${boxes}`, '#7dd3fc', 16);
    spawnVfx('coin', 468, 225, '#facc15', 0.6);
    sfx.kill();
    spawnVfx('death', ENEMY_X, 245, foe.def.color, foe.isBoss ? 1 : 0.55);

    update((cur) =>
      gainXp(
        {
          ...addGold(cur, gold),
          gems: cur.gems + gems,
          gateBoxes: cur.gateBoxes + boxes,
          monstersKilled: cur.monstersKilled + 1,
          elitesKilled: cur.elitesKilled + (foe.elite ? 1 : 0),
          bossKills: cur.bossKills + (foe.isBoss ? 1 : 0),
          codex: { ...cur.codex, [foe.def.name]: (cur.codex[foe.def.name] ?? 0) + 1 },
        },
        xp
      )
    );
    if (foe.run) {
      const { id, floor, wave } = foe.run;
      if (wave < DUNGEON_WAVES) {
        enemyRef.current = dungeonFoe({ id, floor, wave: wave + 1 });
        snapshotRef.current.enemySpawnAnim = 1;
        b.enemyTimer = 0;
        if (enemyRef.current.isBoss) sfx.bossWarning();
        return;
      }
      const won = winDungeon(stateRef.current, id, floor, Date.now());
      if (won) {
        update(() => won.state);
        pushLog(`🏆 [${dungeonDef(id).name}] ${floor}층 정복! ${rewardText(won.reward)}`);
      }
      sfx.bossVictory();
      snapshotRef.current.shake = 1;
      spawnEnemy();
      return;
    }
    if (foe.special) {
      sfx.bossVictory();
      snapshotRef.current.shake = 1;
      if (foe.special === 'trial') {
        update(promote);
        const { heroClass, classTier } = stateRef.current;
        const title = CLASSES[heroClass!].tierNames[classTier];
        spawnVfx('levelup', HERO_X, 245, CLASSES[heroClass!].color, 1.4);
        spawnText(HERO_X, 150, `승급! ${title}`, '#fde047', 26);
        pushLog(`⚜️ 승급 심사 통과! [${title}](으)로 승급했습니다! 직업 능력 ${CLASS_TIER_MULT[classTier]}배`);
        spawnEnemy();
      } else if (foe.special === 'raid') winSpecial(winRaid(stateRef.current, Date.now()), '건물 탈환 성공!');
      else winSpecial(winGate(stateRef.current), '균열 보스 격파!');
      return;
    }
    if (Math.random() < dropChance(foe, st.dropMult)) {
      findItem(rollItem(worldPower(s.difficulty, s.currentZone), foe.isBoss ? 'boss' : foe.elite ? 'elite' : 'normal'));
    }

    if (foe.isBoss) {
      sfx.bossVictory();
      snapshotRef.current.shake = 1;
      const nextZone = s.currentZone + 1;
      const opensZone = nextZone < ZONES.length && nextZone > s.maxUnlockedZone;
      if (opensZone) {
        pushLog(`👑 보스 [${foe.def.name}] 격파! [${ZONES[nextZone].name}] 구역과 새 건물·길드원이 열렸습니다!`);
      } else {
        pushLog(`👑 보스 [${foe.def.name}] 처치! +${formatNum(gold)}G`);
      }
      const won = {
        stageInZone: s.autoAdvance ? 1 : lastStage(s.difficulty),
        bossFailed: false,
        bossesDefeated: firstBossKill ? [...s.bossesDefeated, s.currentZone] : s.bossesDefeated,
        maxUnlockedZone: Math.max(s.maxUnlockedZone, Math.min(nextZone, ZONES.length - 1)),
        currentZone: s.autoAdvance && nextZone < ZONES.length ? nextZone : s.currentZone,
      };
      // Past the last zone the hunt goes on in the next difficulty, from its first stage
      const harder = s.autoAdvance && nextZone === ZONES.length ? nextDifficulty(s.difficulty) : null;
      if (harder) pushLog(`🌌 [${difficultyName(s.difficulty)}]을 끝까지 깼습니다! [${difficultyName(harder.difficulty)}] 1구역이 시작됩니다!`);
      goTo(harder ?? won);
      return;
    }

    b.stageKills = Math.min(KILLS_PER_STAGE, b.stageKills + 1);
    const stage = nextStage(s);
    if (b.stageKills === KILLS_PER_STAGE && stage !== s.stageInZone) {
      goTo({ stageInZone: stage });
      return;
    }
    spawnEnemy();
  }, [findItem, goTo, pushLog, spawnEnemy, spawnText, spawnVfx, update, winSpecial]);

  const hitEnemy = useCallback(
    (raw: number, opts: { skill?: SkillId; crit?: boolean; label?: string; color?: string } = {}): boolean => {
      const st = statsRef.current;
      const foe = enemyRef.current;
      const isCrit = opts.crit || Math.random() * 100 < st.critRate;
      const isWeak = opts.skill !== undefined && foe.def.weak === opts.skill;
      let dmg = raw * (isCrit ? st.critDmg / 100 : 1) * (isWeak ? 1.5 : 1);
      if (foe.isBoss) dmg *= st.bossDmgMult;
      if (st.powers.includes('execute') && foe.hp < foe.maxHp * 0.3) dmg *= 1.6;
      dmg = Math.max(1, Math.floor(dmg));

      foe.hp = Math.max(0, foe.hp - dmg);
      const snap = snapshotRef.current;
      snap.enemyHurtAnim = 1;
      if (isCrit || opts.skill) snap.shake = Math.max(snap.shake, opts.skill ? 0.45 : 0.2);
      const label = `${isWeak ? '약점! ' : ''}${opts.label ?? ''}${isCrit ? '치명타! ' : ''}${formatNum(dmg)}`;
      const color = opts.color ?? (isWeak ? '#fb923c' : isCrit ? '#fde047' : opts.skill ? '#f472b6' : '#ffffff');
      spawnText(ENEMY_X, opts.skill ? 182 : 212, label, color, isCrit || opts.skill ? 20 : 15);

      if (foe.isBoss && !foe.enraged && foe.hp > 0 && foe.hp < foe.maxHp / 2) {
        foe.enraged = true;
        pushLog(`😡 [${foe.name}]이(가) 분노했습니다! 공격이 더 아파집니다.`);
      }
      if (foe.hp <= 0) onEnemyDefeated();
      return isCrit;
    },
    [onEnemyDefeated, pushLog, spawnText]
  );

  const healHero = useCallback(
    (amount: number, show = true) => {
      const snap = snapshotRef.current;
      snap.heroHp = Math.min(statsRef.current.maxHp, snap.heroHp + amount);
      if (show) spawnText(HERO_X, 205, `+${formatNum(amount)} HP`, '#4ade80', 16);
    },
    [spawnText]
  );

  const castSkill = useCallback(
    (id: SkillId) => {
      const s = stateRef.current;
      if (cooldownsRef.current[id] > 0 || !knownSkill(s, id)) return;
      const st = statsRef.current;
      const def = SKILLS.find((k) => k.id === id)!;
      cooldownsRef.current = { ...cooldownsRef.current, [id]: def.cooldown * st.cooldownMult };
      setCooldowns(cooldownsRef.current);
      snapshotRef.current.heroAttackAnim = 1;
      update((cur) => ({ ...cur, skillsCast: cur.skillsCast + 1 }));

      const level = s.skillLevels[id];
      const power = st.atk * st.skillDmgMult * (1 + (level - 1) * SKILL_DMG_PER_LEVEL);
      const stealGold = (gold: number) => {
        spawnText(HERO_X, 200, `+${formatNum(gold)}G`, '#fde047', 16);
        update((cur) => addGold(cur, gold));
      };
      const burn = (seconds: number, dps: number) => {
        enemyRef.current.burnTime = seconds;
        enemyRef.current.burnDps = dps;
      };

      if (id === 'golden_slash') {
        sfx.skill('slash');
        spawnVfx('slash', 420, 242, '#facc15', 0.55);
        stealGold(Math.max(1, Math.floor(enemyRef.current.gold * 0.5 * st.goldGainMult)));
        hitEnemy(power * 2.8, { skill: id, label: '황금일격 ' });
      } else if (id === 'crimson_meteor') {
        sfx.skill('meteor');
        spawnVfx('meteor', ENEMY_X, 245, '#ef4444', 0.85);
        burn(4, power * 0.3);
        hitEnemy(power * 5, { skill: id, label: '운석 ' });
      } else if (id === 'lords_blessing') {
        sfx.skill('blessing');
        spawnVfx('blessing', HERO_X, 245, '#34d399', 1);
        healHero(Math.floor(st.maxHp * (0.45 + (level - 1) * 0.01)));
        buffsRef.current = { ...buffsRef.current, blessing: 6 + (level - 1) * 0.2 };
        setBuffTimers(buffsRef.current);
      } else if (id === 'allied_frenzy') {
        sfx.skill('frenzy');
        spawnVfx('frenzy', ENEMY_X, 235, '#c084fc', 0.8);
        snapshotRef.current.allyNpcs.forEach((a) => {
          a.attackAnim = 1;
        });
        hitEnemy(power * (2.2 + goalValue(s, 'recruited') * 0.95), { skill: id, label: '길드협공 ' });
      } else if (s.heroClass) {
        sfx.ultimate(s.heroClass);
        spawnVfx(`ult_${s.heroClass}`, ENEMY_X, 245, CLASSES[s.heroClass].color, 1.2);
        snapshotRef.current.shake = 1;
        if (s.heroClass === 'knight') {
          healHero(Math.floor(st.maxHp * 0.3));
          hitEnemy(power * 7.5, { skill: id, label: '성검 ' });
        } else if (s.heroClass === 'berserker') {
          for (let i = 0; i < 6; i++) battle.current.pendingHits.push({ delay: i * 0.13, damage: power * 1.7 });
        } else if (s.heroClass === 'mage') {
          burn(5, power * 0.6);
          hitEnemy(power * 9, { skill: id, label: '아케인 ' });
        } else {
          stealGold(Math.floor(enemyRef.current.gold * 3 * st.goldGainMult));
          hitEnemy(power * 4.5, { skill: id, crit: true, label: '암살 ' });
        }
      }
    },
    [healHero, hitEnemy, spawnText, spawnVfx, update]
  );

  const heroFalls = useCallback(() => {
    const snap = snapshotRef.current;
    const b = battle.current;
    const foe = enemyRef.current;
    const { maxHp, powers } = statsRef.current;
    if (powers.includes('phoenix') && b.phoenixCd <= 0) {
      b.phoenixCd = PHOENIX_COOLDOWN;
      snap.heroHp = maxHp * 0.5;
      spawnVfx('levelup', HERO_X, 245, '#fb923c', 1);
      sfx.skill('blessing');
      pushLog(`🔥 [${LEGENDS.helm.name}]의 힘으로 되살아났습니다!`);
      return;
    }
    snap.heroHp = maxHp;
    sfx.defeat();
    if (foe.special) {
      pushLog(`🛡️ [${foe.name}]에게 밀려났습니다. 힘을 키워 다시 도전하세요!${foe.special === 'gate' ? ' (열쇠는 그대로 있습니다)' : foe.run ? ' (입장 횟수는 그대로입니다)' : ''}`);
      spawnEnemy();
    } else if (foe.isBoss) {
      pushLog(`🛡️ 보스 [${foe.name}]에게 밀려 후퇴했습니다. 몬스터를 잡으며 힘을 키운 뒤 [보스 재도전]을 누르세요!`);
      goTo({ stageInZone: retreatStage(stateRef.current), bossFailed: true });
    } else {
      const stage = retreatStage(stateRef.current);
      pushLog(`🛡️ 체력이 바닥났습니다! 스테이지 ${stage}에서 힘을 키웁니다.`);
      goTo({ stageInZone: stage });
    }
  }, [goTo, pushLog, spawnEnemy, spawnVfx]);

  const enemyStrikes = useCallback(
    (heavy: boolean) => {
      const snap = snapshotRef.current;
      const st = statsRef.current;
      const foe = enemyRef.current;
      foe.attacks++;
      snap.enemyAttackAnim = 1;
      const taken = Math.max(1, Math.floor(foe.atk * (heavy ? HEAVY_MULT : 1) * (foe.enraged ? ENRAGE_MULT : 1)));
      snap.heroHp = Math.max(0, snap.heroHp - taken);
      snap.heroHurtAnim = 1;
      sfx.hurt(heavy);
      if (heavy) {
        snap.shake = 1;
        buzz(60);
      }
      spawnText(HERO_X, 212, `${heavy ? '강공격! ' : ''}-${formatNum(taken)}`, '#fb7185', heavy ? 20 : 14);
      if (snap.heroHp <= 0) {
        heroFalls();
        return;
      }
      if (st.powers.includes('thorns')) {
        hitEnemy(st.atk * 1.2, { label: '가시 ', color: '#a3e635' });
      }
    },
    [heroFalls, hitEnemy, spawnText, buzz]
  );

  useEffect(() => {
    if (!loot) return;
    const id = setTimeout(() => setLoot(null), LOOT_TOAST_MS);
    return () => clearTimeout(id);
  }, [loot]);

  // Initialize CrazyGames / Poki SDK and signal gameplayStart on first interaction
  useEffect(() => {
    void initPlatform();
    const startOnce = () => {
      gameplayStart();
      window.removeEventListener('pointerdown', startOnce);
      window.removeEventListener('keydown', startOnce);
    };
    window.addEventListener('pointerdown', startOnce, { passive: true });
    window.addEventListener('keydown', startOnce);
    return () => {
      window.removeEventListener('pointerdown', startOnce);
      window.removeEventListener('keydown', startOnce);
    };
  }, []);

  // Auto-save every 3s and when the page is hidden or closed
  useEffect(() => {
    let failed = false;
    const save = () => {
      if (replaced.current) return;
      try {
        safeStorage.setItem(SAVE_KEY, JSON.stringify({ ...stateRef.current, lastSeen: awaySince.current ?? Date.now() }));
        failed = false;
      } catch (err) {
        if (!failed) pushLog('저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.');
        failed = true;
        console.error(err);
      }
    };
    const id = setInterval(save, 3000);
    // Phones may kill a hidden page without another word, so note the time and save at once
    const onVisibility = () => {
      if (!document.hidden) return;
      awaySince.current ??= Date.now();
      save();
    };
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [pushLog]);

  // 1-5 cast skills
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const skill = SKILLS.find((k) => k.hotkey === e.key);
      if (skill) castSkill(skill.id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [castSkill]);

  // Game loop: 20 ticks/sec simulation, 5Hz React UI flush
  useEffect(() => {
    let lastTime = performance.now();
    let uiAccum = 0;
    let rentGold = 0;

    const tickEnemy = (dt: number) => {
      const b = battle.current;
      const foe = enemyRef.current;
      if (foe.burnTime > 0) {
        foe.burnTime -= dt;
        foe.hp -= foe.burnDps * dt;
        if (foe.hp <= 0) {
          foe.hp = 0;
          onEnemyDefeated();
          return;
        }
      }
      if (foe.charge > 0) {
        foe.charge += dt / HEAVY_CHARGE_SEC;
        if (foe.charge >= 1) {
          foe.charge = 0;
          enemyStrikes(true);
        }
        return;
      }
      b.enemyTimer += dt * foe.speed;
      if (b.enemyTimer < 1) return;
      b.enemyTimer -= 1;
      if (foe.isBoss && foe.attacks % HEAVY_EVERY === HEAVY_EVERY - 1) {
        foe.charge = 0.01;
        spawnText(ENEMY_X, 150, '강공격!', '#f87171', 19);
      } else {
        enemyStrikes(false);
      }
    };

    const tickHero = (dt: number) => {
      const b = battle.current;
      const snap = snapshotRef.current;
      const st = statsRef.current;
      const s = stateRef.current;

      if (s.autoSkill && (isWebPortal || hasMonthlyPass(s))) {
        const ready = autoSkills(s).find(
          (k) => cooldownsRef.current[k.id] <= 0 && !(k.id === 'lords_blessing' && snap.heroHp > st.maxHp * 0.72)
        );
        if (ready) castSkill(ready.id);
      }

      for (const hit of b.pendingHits) hit.delay -= dt;
      const due = b.pendingHits.filter((h) => h.delay <= 0);
      b.pendingHits = b.pendingHits.filter((h) => h.delay > 0);
      for (const hit of due) hitEnemy(hit.damage, { skill: 'class_ultimate', label: '난무 ' });

      b.atkTimer += dt * st.atkSpeed;
      if (b.atkTimer >= 1) {
        b.atkTimer -= 1;
        snap.heroAttackAnim = 1;
        spawnVfx('hit', 455, 240, '#f8fafc', 0.26);
        if (st.powers.includes('vampire')) healHero(st.maxHp * 0.02, false);
        sfx.hit(WEAPON_KIND[s.heroClass ?? 'novice'], hitEnemy(st.atk));
        if (st.powers.includes('thunder') && Math.random() < 0.2) {
          spawnVfx('thunder', ENEMY_X, 245, '#fde047', 0.5);
          sfx.thunder();
          hitEnemy(st.atk * 1.5, { label: '벼락 ', color: '#fef08a' });
        }
      }

      const before = b.allyTimer;
      b.allyTimer += dt;
      snap.allyNpcs.forEach((ally, i) => {
        // They take turns, so three blows never land as one
        const turn = allyTurn(i);
        if (before < turn && b.allyTimer >= turn) {
          ally.attackAnim = 1;
          sfx.hit(ALLY_WEAPON[ally.role], false, 0.4);
          const level = s.npcs[ally.id]?.level ?? 1;
          const share = ally.role === 'melee' ? 0.35 : ally.role === 'ranged' ? 0.3 : 0.2;
          if (ally.role === 'magic') healHero(st.maxHp * 0.03, false);
          hitEnemy(st.atk * share * (1 + (level - 1) * 0.1), { crit: ally.role === 'ranged', color: ally.color });
        }
      });
      if (b.allyTimer >= ALLY_ATTACK_SEC) b.allyTimer -= ALLY_ATTACK_SEC;
    };

    const syncSnapshot = (dt: number) => {
      const snap = snapshotRef.current;
      const s = stateRef.current;
      const st = statsRef.current;
      const foe = enemyRef.current;
      const b = battle.current;
      const heavyNext = foe.isBoss && foe.attacks % HEAVY_EVERY === HEAVY_EVERY - 1;
      const decay = (v: number, rate: number) => Math.max(0, v - dt * rate);
      snap.heroAttackAnim = decay(snap.heroAttackAnim, 5.2);
      snap.heroHurtAnim = decay(snap.heroHurtAnim, 4.5);
      snap.enemyAttackAnim = decay(snap.enemyAttackAnim, 4.8);
      snap.enemyHurtAnim = decay(snap.enemyHurtAnim, 4.5);
      snap.enemySpawnAnim = decay(snap.enemySpawnAnim, 3);
      snap.shake = decay(snap.shake, 3);
      const oldAnims = new Map(snap.allyNpcs.map((a) => [a.id, a.attackAnim]));
      snap.allyNpcs = NPCS.filter((n) => s.party.includes(n.id)).map((n, i) => ({
        id: n.id,
        race: n.race,
        color: n.combatColor,
        name: n.name,
        role: n.combatRole,
        attackAnim: decay(oldAnims.get(n.id) ?? 0, 3),
        next: (allyTurn(i) - b.allyTimer + ALLY_ATTACK_SEC) % ALLY_ATTACK_SEC,
      }));
      snap.floatingTexts = snap.floatingTexts
        .map((ft) => ({ ...ft, y: ft.y + ft.vy * dt, life: ft.life - dt }))
        .filter((ft) => ft.life > 0);
      snap.vfx = snap.vfx.map((fx) => ({ ...fx, life: fx.life - dt })).filter((fx) => fx.life > 0);
      Object.assign(snap, {
        heroMaxHp: st.maxHp,
        heroNext: Math.max(0, 1 - b.atkTimer) / st.atkSpeed,
        enemyNext: foe.charge > 0 ? (1 - foe.charge) * HEAVY_CHARGE_SEC : Math.max(0, 1 - b.enemyTimer) / foe.speed + (heavyNext ? HEAVY_CHARGE_SEC : 0),
        enemyName: foe.name,
        enemyType: foe.def.type,
        enemyColor: foe.def.color,
        enemyAccent: foe.def.accent,
        enemyIsBoss: foe.isBoss,
        enemyHp: foe.hp,
        enemyMaxHp: foe.maxHp,
        enemyElite: foe.elite,
        enemyCharge: foe.charge,
        enemyEnraged: foe.enraged,
        enemyBurning: foe.burnTime > 0,
        zoneId: s.currentZone,
        dungeon: foe.run?.id ?? null,
        stageInZone: s.stageInZone,
        difficulty: s.difficulty,
        rankIndex: st.rankIndex,
        heroClass: s.heroClass,
        heroTier: s.classTier,
        gear: gearLook(s.equipped),
        blessingActive: buffsRef.current.blessing > 0,
        frenzyActive: buffsRef.current.frenzy > 0,
        goldRushActive: buffsRef.current.goldRush > 0,
      } satisfies Partial<BattleSnapshot>);
    };

    const flushUi = (dt: number) => {
      const lower = <T extends Record<string, number>>(timers: T): T =>
        Object.fromEntries(Object.entries(timers).map(([k, v]) => [k, Math.max(0, v - dt)])) as T;
      if (Object.values(cooldownsRef.current).some((v) => v > 0)) {
        cooldownsRef.current = lower(cooldownsRef.current);
        setCooldowns(cooldownsRef.current);
      }
      if (Object.values(buffsRef.current).some((v) => v > 0)) {
        buffsRef.current = lower(buffsRef.current);
        setBuffTimers(buffsRef.current);
      }
      const foe = enemyRef.current;
      const b = battle.current;
      setHud({
        heroHp: Math.floor(snapshotRef.current.heroHp),
        enemyHp: Math.floor(foe.hp),
        enemyMaxHp: foe.maxHp,
        enemyName: foe.name,
        enemyIsBoss: foe.isBoss,
        enemyIsElite: foe.elite !== null,
        special: foe.special,
        run: foe.run,
        enemyWeak: foe.def.weak,
        enemyKey: foe.def.name,
        charging: foe.charge > 0,
        stageKills: b.stageKills,
      });
    };

    const welcomeBack = (since: number) => {
      const s = stateRef.current;
      const st = computeDerivedStats(s, NO_BUFFS);
      const now = Date.now();
      const reward = offlineReward({ ...s, lastSeen: since }, st, now);
      if (!reward) {
        update((cur) => addRent(cur, (st.totalRentPerSec * Math.max(0, now - since)) / 1000));
        return;
      }
      update((cur) => raidWhileAway(gainXp(addRent(addGold(cur, reward.gold - reward.rent), reward.rent), reward.xp), reward.seconds));
      setOffline((cur) =>
        cur ? { seconds: cur.seconds + reward.seconds, gold: cur.gold + reward.gold, rent: cur.rent + reward.rent, xp: cur.xp + reward.xp } : reward
      );
    };

    const interval = setInterval(() => {
      const now = performance.now();
      // The fight stops while nobody is watching, so no stage or boss goes by unseen
      if (document.hidden) {
        awaySince.current ??= Date.now();
        lastTime = now;
        return;
      }
      if (awaySince.current !== null) {
        const since = awaySince.current;
        awaySince.current = null;
        lastTime = now;
        welcomeBack(since);
      }
      const elapsed = Math.min(OFFLINE_MAX_SEC, (now - lastTime) / 1000);
      lastTime = now;
      const dt = Math.min(0.15, elapsed);
      const b = battle.current;
      const st = statsRef.current;

      // A sleeping or busy device can skip ticks, so rent uses real time while the fight uses capped time.
      rentGold += st.totalRentPerSec * elapsed;
      b.phoenixCd = Math.max(0, b.phoenixCd - dt);
      healHero(st.hpRegen * dt, false);
      tickHero(dt);
      tickEnemy(dt);
      syncSnapshot(dt);

      uiAccum += dt;
      if (uiAccum >= 0.2) {
        if (rentGold > 0) {
          const gold = rentGold;
          rentGold = 0;
          update((s) => addRent(s, gold));
        }
        const rank = rankReached(stateRef.current, st.atk);
        if (rank > stateRef.current.rank) {
          update((s) => ({ ...s, rank }));
          sfx.bossVictory();
          pushLog(`🏅 승급! 이제 [${RANKS[rank].name}]입니다!`);
        }
        flushUi(uiAccum);
        uiAccum = 0;
      }

      setSlot(trendSlot(Date.now()));
      b.raidTimer -= dt;
      if (b.raidTimer <= 0) {
        b.raidTimer = nextRaidSec();
        const before = stateRef.current;
        update((s) => startRaid(s, Date.now()));
        const { raid } = stateRef.current;
        if (raid && raid !== before.raid) {
          sfx.bossWarning();
          pushLog(`🚨 [${BUILDINGS.find((d) => d.id === raid.buildingId)!.name}]이(가) 습격당했습니다! 월세가 절반으로 줄었습니다. 타운에서 탈환하세요!`);
        }
      }

      b.boxTimer -= dt;
      const box = stateRef.current;
      if (box.autoBox && (isWebPortal || hasMonthlyPass(box)) && b.boxTimer <= 0 && (box.gateBoxes > 0 || box.boxItem)) {
        b.boxTimer = AUTO_BOX_SEC;
        const opened = box.boxItem ? { state: box, prize: { kind: 'item' as const, item: box.boxItem } } : openBox(box);
        update(() => (opened.state.boxItem ? settleBox(opened.state, autoChoice(opened.state, opened.state.boxItem)) : opened.state));
        setPrize(opened.prize);
      }

      b.eventTimer -= dt;
      if (b.eventTimer <= 0) {
        b.eventTimer = EVENT_GAP_SEC + Math.random() * EVENT_GAP_RANDOM_SEC;
        const visitor = FANTASY_EVENTS[Math.floor(Math.random() * FANTASY_EVENTS.length)];
        setActiveEvent((cur) => cur ?? visitor);
      }
    }, 50);
    return () => clearInterval(interval);
  }, [castSkill, enemyStrikes, healHero, hitEnemy, onEnemyDefeated, spawnText, spawnVfx, update]);

  const addBuff = (kind: keyof Timers, seconds: number) => {
    buffsRef.current = { ...buffsRef.current, [kind]: Math.max(buffsRef.current[kind], seconds) };
    setBuffTimers(buffsRef.current);
  };

  /** Spends a currency if there is enough of it, then applies the change. */
  const buy = (currency: 'gold' | 'gems', cost: number, fn: (s: SaveState) => SaveState): boolean => {
    if (stateRef.current[currency] < cost) return false;
    update((s) => fn({ ...s, [currency]: s[currency] - cost }));
    sfx.upgrade();
    return true;
  };

  const estate = estateActions({ stateRef, statsRef, update, pushLog, addBuff, beginFight, setPrize });

  const actions = {
    ...estate,
    /** Walks out of a special fight; nothing is spent and the hunt goes on. */
    leaveFight() {
      if (enemyRef.current.special) spawnEnemy();
    },
    castSkill,
    closeLoot: () => setLoot(null),
    closeOffline: () => setOffline(null),
    async claimOfflineDouble() {
      if (!offline) return;
      const ok = await requestRewardedAd(stateRef.current.shop.adFree);
      if (!ok) {
        pushLog('📺 광고를 끝까지 시청해야 2배 보상을 받을 수 있습니다.');
        return;
      }
      const extraGold = offline.gold;
      const extraXp = offline.xp;
      update((s) => gainXp(addGold(s, extraGold), extraXp));
      sfx.reward();
      happytime();
      pushLog(`🎁 부재중 보상 2배 수령 완료! 추가 +${formatNum(extraGold)}G, +${formatNum(extraXp)} EXP`);
      setOffline(null);
    },
    toggle: (key: 'muted' | 'autoSkill' | 'autoAdvance') => {
      if (key === 'autoSkill' && !isWebPortal && !hasMonthlyPass(stateRef.current)) {
        pushLog('🔒 자동 스킬은 [건물주 편의 정액권] 보유 시 사용할 수 있습니다! 상점 탭을 확인하세요.');
        return;
      }
      update((s) => ({ ...s, [key]: !s[key] }));
    },

    setSettings: (patch: Partial<Settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } })),
    finishTutorial: (id: string) => update((s) => ({ ...s, tutorials: [...s.tutorials, id] })),
    replayTutorials: () => update((s) => ({ ...s, tutorials: [], settings: { ...s.settings, tutorial: true } })),

    saveCode: () => encodeSave(stateRef.current),
    /** Starts over from another save, or from nothing. The current one is kept so the player can come back to it. */
    replaceSave(next: SaveState | null) {
      localStorage.setItem(PREVIOUS_KEY, JSON.stringify({ ...stateRef.current, lastSeen: Date.now() }));
      if (next) localStorage.setItem(SAVE_KEY, JSON.stringify({ ...next, lastSeen: Date.now() }));
      else localStorage.removeItem(SAVE_KEY);
      replaced.current = true;
      location.reload();
    },
    /** The save that was replaced last, if any. */
    previousSave(): SaveState | null {
      try {
        const raw = localStorage.getItem(PREVIOUS_KEY);
        return raw ? loadSave(JSON.parse(raw) as Partial<SaveState>) : null;
      } catch (err) {
        console.error(err);
        return null;
      }
    },

    setNickname(name: string) {
      const clean = name.trim().slice(0, 14);
      if (!clean) return;
      update((s) => ({ ...s, nickname: clean }));
    },

    autoParty() {
      const s = stateRef.current;
      const roleWeight = { melee: 1.15, ranged: 1.25, magic: 1.1 };
      const score = (n: (typeof NPCS)[number]) => {
        const lv = s.npcs[n.id]?.level ?? 1;
        const b = n.bonus;
        const combatStat =
          (b.atkPct ?? 0) * 2 +
          (b.bossDmgPct ?? 0) * 1.5 +
          (b.critRate ?? 0) * 120 +
          (b.critDmg ?? 0) * 0.8 +
          (b.skillDmgPct ?? 0) * 1.2 +
          (b.atkSpeedPct ?? 0) * 1.6 +
          (b.hpPct ?? 0) * 0.8;
        return (Math.log10(n.recruitCost + 10) * 25 + combatStat) * RARITY_POWER[n.rarity] * roleWeight[n.combatRole] * (1 + (lv - 1) * 0.25);
      };
      const best = NPCS.filter((n) => s.npcs[n.id]?.recruited && !isAway(s, n.id))
        .sort((a, b) => score(b) - score(a))
        .slice(0, PARTY_MAX)
        .map((n) => n.id);
      if (best.length === 0) {
        pushLog('💡 출전할 수 있는 영입 길드원이 없습니다.');
        return;
      }
      update((cur) => ({ ...cur, party: best }));
      sfx.upgrade();
      pushLog(`⚔️ 최강 스펙 길드원 ${best.length}명 자동 출전 완료! (${best.map((id) => NPCS.find((n) => n.id === id)!.name).join(', ')})`);
    },

    autoAssignBuilding(targetId: BuildingId) {
      const s = stateRef.current;
      const bState = s.buildings[targetId];
      const maxSlots = getBuildingUnlockedSlots(targetId, bState.level);
      if (bState.level <= 0 || bState.assignedNpcIds.length >= maxSlots) {
        pushLog('💡 이 건물에는 더 이상 빈 자리가 없습니다.');
        return;
      }

      const nextBuildings = { ...s.buildings };
      for (const b of BUILDINGS) {
        nextBuildings[b.id] = { ...s.buildings[b.id], assignedNpcIds: [...s.buildings[b.id].assignedNpcIds] };
      }
      const nextNpcs = { ...s.npcs };
      for (const n of NPCS) {
        nextNpcs[n.id] = { ...s.npcs[n.id] };
      }

      const alreadyHere = new Set(nextBuildings[targetId].assignedNpcIds);
      const racesHere = new Set(
        nextBuildings[targetId].assignedNpcIds.map((id) => NPCS.find((n) => n.id === id)?.race).filter(Boolean)
      );

      const isLockedPreferredElsewhere = (npcId: string) => {
        const curB = nextNpcs[npcId].assignedBuilding;
        const def = NPCS.find((n) => n.id === npcId)!;
        return curB !== null && curB !== targetId && curB === def.preferredBuilding;
      };

      const placeHere = (npcId: string) => {
        const prevB = nextNpcs[npcId].assignedBuilding;
        if (prevB) {
          nextBuildings[prevB].assignedNpcIds = nextBuildings[prevB].assignedNpcIds.filter((x) => x !== npcId);
        }
        nextBuildings[targetId].assignedNpcIds.push(npcId);
        nextNpcs[npcId].assignedBuilding = targetId;
        alreadyHere.add(npcId);
        const race = NPCS.find((n) => n.id === npcId)?.race;
        if (race) racesHere.add(race);
      };

      let added = 0;
      let prefAdded = 0;

      // 1) Fill with preferred NPCs for THIS building (never overlapping, never pulling someone else's preferred)
      const prefCandidates = NPCS.filter(
        (n) =>
          nextNpcs[n.id]?.recruited &&
          n.preferredBuilding === targetId &&
          !alreadyHere.has(n.id) &&
          !isAway(s, n.id) &&
          !isLockedPreferredElsewhere(n.id)
      ).sort((a, b) => nextNpcs[b.id].level * b.recruitCost - nextNpcs[a.id].level * a.recruitCost);

      for (const n of prefCandidates) {
        if (nextBuildings[targetId].assignedNpcIds.length >= maxSlots) break;
        placeHere(n.id);
        added++;
        prefAdded++;
      }

      // 2) If slots remain, fill ONLY with currently idle (unassigned) NPCs prioritizing new races (never stealing from other buildings)
      const idleCandidates = NPCS.filter(
        (n) => nextNpcs[n.id]?.recruited && nextNpcs[n.id].assignedBuilding === null && !alreadyHere.has(n.id) && !isAway(s, n.id)
      ).sort((a, b) => {
        const aNew = racesHere.has(a.race) ? 0 : 1;
        const bNew = racesHere.has(b.race) ? 0 : 1;
        if (aNew !== bNew) return bNew - aNew;
        return nextNpcs[b.id].level * b.recruitCost - nextNpcs[a.id].level * a.recruitCost;
      });

      for (const n of idleCandidates) {
        if (nextBuildings[targetId].assignedNpcIds.length >= maxSlots) break;
        placeHere(n.id);
        added++;
      }

      if (added === 0) {
        pushLog('💡 이 건물에 새로 배치할 천직 또는 대기 중인 길드원이 없습니다.');
        return;
      }
      update((cur) => ({ ...cur, buildings: nextBuildings, npcs: nextNpcs }));
      sfx.reward();
      const bName = BUILDINGS.find((b) => b.id === targetId)!.name;
      pushLog(`🏰 [${bName}] 길드원 ${added}명 자동 배치 완료! (천직 ${prefAdded}명 · 기존 천직 길드원 유지)`);
    },

    claimAdBoost(kind: AdBoostKind) {
      const now = Date.now();
      const s = stateRef.current;
      if ((s.shop.adCooldowns[kind] ?? 0) > now) return;
      const cdMs = s.shop.adFree ? 120_000 : 300_000;
      update((cur) => ({
        ...cur,
        gems: kind === 'freeGems' ? cur.gems + 20 : cur.gems,
        shop: {
          ...cur.shop,
          adCooldowns: { ...cur.shop.adCooldowns, [kind]: now + cdMs },
        },
      }));
      if (kind === 'goldRush' || kind === 'frenzy') {
        addBuff(kind, isWebPortal ? 900 : 600);
      }
      sfx.reward();
      const mins = isWebPortal ? 15 : 10;
      const msg =
        kind === 'goldRush'
          ? `💰 황금 러시 ${mins}분 발동! 모든 골드·월세 수익 2배!`
          : kind === 'frenzy'
            ? `🔥 전투 광폭화 ${mins}분 발동! 공격력 +45% · 공속 +35%!`
            : '💎 무료 다이아 +20개 획득!';
      pushLog(msg);
    },

    buyBmPack(pack: BmPackId) {
      if (pack === 'monthlyPass') {
        const next = buyMonthly(stateRef.current, Date.now());
        if (!next) return;
        update(() => next);
        sfx.reward();
        pushLog(`⚡ [건물주 편의 정액권] ${MONTHLY_DAYS}일 이용 시작! 던전 입장 +1회 · 자동 스킬 · 다이아 +${MONTHLY_GEMS}`);
        return;
      }
      if (stateRef.current.shop[pack]) return;
      sfx.reward();
      if (pack === 'adFree') {
        update((cur) => ({ ...cur, gems: cur.gems + 100, shop: { ...cur.shop, adFree: true } }));
        pushLog('👑 [광고 제거 영구 패스] 활성화! 모든 광고 보상 즉시 수령 + 영구 월세 +15% + 다이아 100개!');
      } else if (pack === 'starterPack') {
        const bonusGold = Math.max(3000, Math.floor(statsRef.current.totalRentPerSec * 120));
        update((cur) => ({
          ...addGold(cur, bonusGold),
          gems: cur.gems + 300,
          shop: { ...cur.shop, starterPack: true },
        }));
        pushLog(`🎁 [초보 건물주 스타터 팩] 수령! 다이아 +300 · +${formatNum(bonusGold)}G · 영구 공격력 +20%!`);
      }
    },

    buyGrowthPass(difficulty: number) {
      const s = stateRef.current;
      if (s.shop.growthPasses.includes(difficulty) || difficulty > s.difficulty) return;
      sfx.reward();
      update((cur) => ({
        ...cur,
        gems: cur.gems + GROWTH_PASSES[difficulty].gems,
        shop: { ...cur.shop, growthPasses: [...cur.shop.growthPasses, difficulty] },
      }));
      pushLog(`📜 [${difficultyName(difficulty)} 성장 패스] 해금! 다이아 +${GROWTH_PASSES[difficulty].gems}. 구역 보스를 이길 때마다 보상을 받으세요!`);
    },

    buyGood(good: Good) {
      const next = buyGood(stateRef.current, good, Date.now());
      if (!next) return;
      update(() => next);
      sfx.coin();
      pushLog(`🛍️ [${good.name}] ${good.cost > 0 ? '구매 완료!' : `${good.desc} 수령!`}`);
    },

    /** shortcut: hands the gems over without a payment, connect the store's billing and its receipt check before release. */
    buyGems(id: number) {
      const pack = GEM_PACKS.find((p) => p.id === id)!;
      const { state: next, gems } = buyGems(stateRef.current, pack);
      update(() => next);
      sfx.reward();
      pushLog(`💎 [${pack.name}] 다이아 +${formatNum(gems)}`);
    },

    claimMonthlyGems() {
      const next = claimMonthly(stateRef.current, Date.now());
      if (!next) return;
      update(() => next);
      sfx.coin();
      pushLog(`💎 [건물주 편의 정액권] 오늘의 다이아 +${MONTHLY_DAILY_GEMS}개 수령!`);
    },

    claimGrowthTier(world: number, doubled = false) {
      const s = stateRef.current;
      const diff = Math.floor(world / ZONES.length);
      const canWebClaim = isWebPortal && diff <= s.difficulty && isWorldCleared(s, world) && !s.shop.growthClaimed.includes(world);
      if (!canWebClaim && !passClaims(s, diff).includes(world)) return;
      const baseGems = growthGems(world);
      const gemReward = doubled ? baseGems * 2 : baseGems;
      update((cur) => ({
        ...cur,
        gems: cur.gems + gemReward,
        shop: { ...cur.shop, growthClaimed: [...cur.shop.growthClaimed, world] },
      }));
      findItem(rollItem(worldPower(s.difficulty, s.maxUnlockedZone), 'chest'));
      sfx.reward();
      happytime();
      void requestMidgameAd(s.shop.adFree || doubled);
      pushLog(`👑 보스 정복 [${worldName(world)}] 보상${doubled ? ' (2배!)' : ''} 수령! 다이아 +${gemReward} & 고급 장비 지급!`);
    },

    /** Paid with gems, or with the contract pieces that buildings make. */
    summonNpcContract(withPieces = false) {
      const s = stateRef.current;
      const COST = withPieces ? 0 : 40;
      const pool = contractPool(s);
      if (s.gems < COST || pool.length === 0) return;
      if (withPieces && !estate.takeContractPieces()) return;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (!s.npcs[pick.id].recruited) {
        buy('gems', COST, (cur) => ({
          ...cur,
          npcs: { ...cur.npcs, [pick.id]: { ...cur.npcs[pick.id], recruited: true, level: 1 } },
          party: cur.party.length < PARTY_MAX ? [...cur.party, pick.id] : cur.party,
        }));
        sfx.reveal(pick.rarity);
        pushLog(`✨ [다종족 계약 소환] ${pick.name} (${pick.title}) 영입 성공!`);
      } else {
        buy('gems', COST, (cur) => ({
          ...cur,
          npcs: { ...cur.npcs, [pick.id]: { ...cur.npcs[pick.id], level: cur.npcs[pick.id].level + 1 } },
        }));
        sfx.reveal(pick.rarity);
        pushLog(`✨ [다종족 계약 소환] ${pick.name} 강화 성공! (Lv.${s.npcs[pick.id].level + 1})`);
      }
    },

    buyTimeWarp() {
      const COST = 25;
      const gain = Math.max(1500, Math.floor(statsRef.current.totalRentPerSec * 1800));
      if (!buy('gems', COST, (cur) => addGold(cur, gain))) return;
      sfx.coin();
      pushLog(`⏳ [황금 시계] 30분치 타운 월세 +${formatNum(gain)}G 즉시 수령!`);
    },

    retryBoss() {
      const s = stateRef.current;
      if (!s.bossFailed) return;
      goTo({ stageInZone: bossStage(s.difficulty), bossFailed: false });
      pushLog(`⚔️ 구역 보스 [${enemyRef.current.name}]에게 다시 도전합니다!`);
    },

    selectZone(zoneId: number) {
      if (!isZoneUnlocked(stateRef.current, zoneId)) return;
      goTo({ currentZone: zoneId, stageInZone: 1, bossFailed: false });
      pushLog(`🧭 [${ZONES[zoneId].name}] 구역으로 이동했습니다.`);
    },

    upgradeBuilding(id: BuildingId, levels = 1) {
      const lv = stateRef.current.buildings[id].level;
      const done = buy('gold', bulkCost((l) => getBuildingCost(id, l), lv, levels), (s) => ({
        ...s,
        buildings: { ...s.buildings, [id]: { ...s.buildings[id], level: lv + levels } },
        harvest: lv === 0 ? { ...s.harvest, [id]: Date.now() } : s.harvest,
      }));
      if (done) pushLog(`🏰 [${BUILDINGS.find((b) => b.id === id)!.name}] Lv.${lv + levels} ${lv === 0 ? '매입' : '증축'} 완료!`);
    },

    assignNpc(npcId: string, target: BuildingId | null) {
      if (isAway(stateRef.current, npcId)) return;
      update((s) => {
        const buildings = { ...s.buildings };
        const npcs = { ...s.npcs };
        const from = npcs[npcId].assignedBuilding;
        if (from) {
          buildings[from] = { ...buildings[from], assignedNpcIds: buildings[from].assignedNpcIds.filter((x) => x !== npcId) };
        }
        if (target) {
          const list = [...buildings[target].assignedNpcIds];
          if (list.length >= getBuildingUnlockedSlots(target, buildings[target].level)) {
            const displaced = list.pop();
            if (displaced) npcs[displaced] = { ...npcs[displaced], assignedBuilding: null };
          }
          buildings[target] = { ...buildings[target], assignedNpcIds: [...list, npcId] };
        }
        npcs[npcId] = { ...npcs[npcId], assignedBuilding: target };
        return { ...s, buildings, npcs };
      });
      sfx.upgrade();
    },

    recruitNpc(npcId: string) {
      const def = NPCS.find((n) => n.id === npcId)!;
      if (stateRef.current.npcs[npcId].recruited) return;
      const done = buy('gold', def.recruitCost, (s) => ({
        ...s,
        npcs: { ...s.npcs, [npcId]: { ...s.npcs[npcId], recruited: true, level: 1 } },
        party: s.party.length < PARTY_MAX ? [...s.party, npcId] : s.party,
      }));
      if (done) pushLog(`🤝 [${def.name}] (${def.title}) 영입 완료! 건물에 배치하고 전투에도 데려가세요.`);
    },

    upgradeNpc(npcId: string, levels = 1) {
      const def = NPCS.find((n) => n.id === npcId)!;
      const lv = stateRef.current.npcs[npcId].level;
      if (lv + levels > getNpcMaxLevel(def)) return;
      const done = buy('gold', bulkCost((l) => getNpcUpgradeCost(def.recruitCost, l), lv, levels), (s) => ({
        ...s,
        npcs: { ...s.npcs, [npcId]: { ...s.npcs[npcId], level: lv + levels } },
      }));
      if (done) pushLog(`⬆️ [${def.name}] Lv.${lv + levels} 달성! ${npcBonusText(def, lv + levels)}`);
    },

    toggleParty(npcId: string) {
      if (isAway(stateRef.current, npcId)) return;
      update((s) => {
        if (s.party.includes(npcId)) return { ...s, party: s.party.filter((x) => x !== npcId) };
        return s.party.length < PARTY_MAX ? { ...s, party: [...s.party, npcId] } : s;
      });
    },

    forge(slot: EquipSlot, levels: number) {
      const lv = stateRef.current.equipment[slot];
      buy('gold', bulkCost((l) => getEquipCost(slot, l), lv, levels), (s) => ({ ...s, equipment: { ...s.equipment, [slot]: lv + levels } }));
    },

    equip(id: string) {
      update((s) => equipItem(s, id));
      sfx.upgrade();
    },
    equipBest() {
      update(equipBest);
      sfx.upgrade();
    },
    sell(ids: string[]) {
      update((s) => sellItems(s, ids));
      sfx.coin();
    },
    setAutoSell: (autoSell: SaveState['autoSell']) => update((s) => ({ ...s, autoSell })),

    addStat(key: HeroStat, amount: number) {
      update((s) => {
        const n = Math.min(amount, s.statPoints);
        return n <= 0
          ? s
          : { ...s, statPoints: s.statPoints - n, heroStats: { ...s.heroStats, [key]: s.heroStats[key] + n } };
      });
    },

    resetStats() {
      buy('gems', STAT_RESET_GEMS, (s) => ({
        ...s,
        statPoints: s.statPoints + Object.values(s.heroStats).reduce((a, b) => a + b, 0),
        heroStats: { str: 0, vit: 0, agi: 0, int: 0, luk: 0 },
      }));
    },

    addSkill(id: SkillId, amount: number) {
      update((s) => {
        const n = Math.min(amount, s.skillPoints, MAX_SKILL_LEVEL - s.skillLevels[id]);
        return n <= 0 || !knownSkill(s, id)
          ? s
          : { ...s, skillPoints: s.skillPoints - n, skillLevels: { ...s.skillLevels, [id]: s.skillLevels[id] + n } };
      });
    },

    chooseClass(id: ClassId) {
      const s = stateRef.current;
      if (s.heroLevel < CLASS_LEVELS[0] || s.heroClass === id) return;
      if (!buy('gems', s.heroClass ? CLASS_CHANGE_GEMS : 0, (cur) => ({ ...cur, heroClass: id }))) return;
      sfx.levelUp();
      spawnVfx('levelup', HERO_X, 245, CLASSES[id].color, 1);
      pushLog(`⚜️ [${CLASSES[id].tierNames[s.classTier]}]의 길을 걷기 시작했습니다! 궁극기 [${CLASSES[id].ultName}] 습득!`);
    },

    setWishRelic: (wishRelic: RelicId) => update((s) => ({ ...s, wishRelic })),
    /** The limited summon costs a little more and favours the picked legendary. */
    drawRelics(count: 1 | 10, kind: 'normal' | 'shards' | 'limited' = 'normal'): RelicPullResult[] {
      const withShards = kind === 'shards';
      const cost = withShards ? 0 : relicDrawCost(count, kind === 'limited');
      const s = stateRef.current;
      const wish = kind === 'limited' ? s.wishRelic : null;
      if (kind === 'limited' && !wish) return [];
      if (s.gems < cost || (withShards && s.consumables.relicShard < SHARDS_PER_DRAW)) return [];
      const nextRelics = { ...s.relics };
      const results: RelicPullResult[] = [];
      let refundGems = 0;

      for (let i = 0; i < count; i++) {
        // 10-pull guarantees at least 1 Rare+ on the last pull
        const minRarity = count === 10 && i === count - 1 ? 'rare' : 'common';
        const id = rollRelic(nextRelics, minRarity, Math.random, wish);
        if (!id) {
          refundGems += 5;
          results.push({ id: 'seal', prevLevel: RELICS.seal.max, newLevel: RELICS.seal.max, refunded: true });
          continue;
        }
        const prevLevel = nextRelics[id] ?? 0;
        const newLevel = prevLevel + 1;
        nextRelics[id] = newLevel;
        results.push({ id, prevLevel, newLevel });
      }

      update((cur) => ({
        ...(withShards ? spend(cur, 'relicShard', SHARDS_PER_DRAW) : cur),
        gems: cur.gems - cost + refundGems,
        relics: nextRelics,
      }));
      const newCount = results.filter((r) => !r.refunded && r.prevLevel === 0).length;
      const upCount = results.filter((r) => !r.refunded && r.prevLevel > 0).length;
      pushLog(
        `🔮 아티팩트 ${wish ? '한정 ' : ''}${count}회 소환! 신규 ${newCount}종 · 중복 강화 ${upCount}회${refundGems > 0 ? ` (만렙 환급 +${refundGems}다이아)` : ''}`
      );
      return results;
    },

    openChest() {
      const s = stateRef.current;
      if (!buy('gems', CHEST_GEMS, (cur) => cur)) return;
      findItem(rollItem(worldPower(s.difficulty, s.maxUnlockedZone), 'chest'));
    },

    claimQuest() {
      const s = stateRef.current;
      const { state: next, item } = claimQuest(s);
      if (next === s) return;
      sfx.reward();
      update(() => next);
      pushLog(`📜 퀘스트 [${QUESTS[s.questIndex].title}] 완료! +${formatNum(mainQuestReward(s).gold)}G${item ? ` · ${itemName(item, s.heroClass)}` : ''}`);
      if (item) setLoot(item);
    },
    claimBounty(goal: Goal) {
      const reward = bountyReward(stateRef.current);
      update((s) => claimBounty(s, goal, BOUNTY_GEMS));
      sfx.coin();
      pushLog(`📋 의뢰 완료! +${formatNum(reward.gold)}G, 다이아 +${BOUNTY_GEMS}`);
    },
    claimAchievement(id: Goal) {
      update((s) => claimAchievement(s, id));
      sfx.upgrade();
    },

    chooseEvent(index: 0 | 1) {
      if (!activeEvent) return;
      const c = activeEvent.choices[index];
      sfx.reward();
      setActiveEvent(null);
      pushLog(`🎉 [${activeEvent.title}] ${c.effectText}`);
      if (c.goldMult) {
        const bonus = Math.max(50, Math.floor(stats.totalRentPerSec * c.goldMult));
        update((s) => addGold(s, bonus));
      }
      if (c.gems) update((s) => ({ ...s, gems: s.gems + c.gems! }));
      if (c.healPct) healHero(stats.maxHp * c.healPct);
      if (c.item) {
        const s = stateRef.current;
        findItem(rollItem(worldPower(s.difficulty, s.maxUnlockedZone), 'boss'));
      }
      if (c.elite) {
        if (enemyRef.current.isBoss && !enemyRef.current.special) goTo({ stageInZone: lastStage(stateRef.current.difficulty) });
        spawnEnemy(true);
      }
      if (c.buffSeconds && c.buffType) {
        addBuff(c.buffType, c.buffSeconds);
      }
    },

  };

  return { state, stats, hud, cooldowns, buffTimers, logs, activeEvent, loot, offline, prize, slot, snapshotRef, actions };
}

export type GameActions = ReturnType<typeof useGame>['actions'];
