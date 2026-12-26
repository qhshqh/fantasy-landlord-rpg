import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BUILDINGS,
  createInitialState,
  FANTASY_EVENTS,
  NPCS,
  RARITY_META,
  SKILLS,
  ZONES,
} from './data/gameData';
import {
  BOUNTY_GEMS,
  CHEST_GEMS,
  CLASS_CHANGE_GEMS,
  CLASS_LEVELS,
  CLASSES,
  difficultyName,
  MAX_SKILL_LEVEL,
  OFFLINE_MAX_SEC,
  PARTY_MAX,
  QUESTS,
  RELIC_DRAW10_GEMS,
  RELIC_DRAW_GEMS,
  RELICS,
  rollRelic,
  SKILL_DMG_PER_LEVEL,
  STAT_POINTS_PER_LEVEL,
  STAT_RESET_GEMS,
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
  RelicPullResult,
  SaveState,
  SkillId,
} from './types/game';
import {
  computeDerivedStats,
  formatNum,
  getBuildingCost,
  getBuildingUnlockedSlots,
  getEquipCost,
  getNpcUpgradeCost,
} from './utils/format';
import {
  addGold,
  addItem,
  autoSkills,
  bountyReward,
  claimAchievement,
  claimBounty,
  claimQuest,
  classTier,
  gearLook,
  itemName,
  createEnemy,
  dropChance,
  equipBest,
  equipItem,
  gainXp,
  goalValue,
  isZoneUnlocked,
  KILLS_PER_STAGE,
  knownSkill,
  mainQuestReward,
  migrateSave,
  offlineReward,
  rollItem,
  sellItems,
  worldPower,
  xpNeeded,
} from './utils/rpg';
import type { Enemy, OfflineReward } from './utils/rpg';
import { sfx } from './utils/sound';

const SAVE_KEY = 'crown_and_coin_fantasy_rpg_v1';
const NO_BUFFS = { blessing: false, goldRush: false, frenzy: false };
const HERO_X = 212;
const ENEMY_X = 465;

const HEAVY_EVERY = 4; // every 4th boss attack is a heavy one
const HEAVY_CHARGE_SEC = 1.5;
const HEAVY_MULT = 2.6;
const ENRAGE_MULT = 1.4;
const MIN_DAMAGE_SHARE = 0.1; // defence never blocks more than 90%
const GUARD_SEC = 1.2;
const GUARD_COOLDOWN = 4;
const GUARD_TAKEN = 0.2;
const COUNTER_MULT = 3;
const PHOENIX_COOLDOWN = 60;
const ALLY_ATTACK_SEC = 1.6;
const BOSS_RETRY_KILLS = 15;
const BOSS_FIRST_GEMS = 10;
const ELITE_GEM_CHANCE = 0.3;
const LOOT_TOAST_MS = 6000;

type Timers = { blessing: number; goldRush: number; frenzy: number; shield: number };
type Cooldowns = Record<SkillId, number>;

const zeroCooldowns = (): Cooldowns => ({
  golden_slash: 0,
  crimson_meteor: 0,
  lords_blessing: 0,
  allied_frenzy: 0,
  class_ultimate: 0,
});

function loadGame(): { state: SaveState; offline: OfflineReward | null } {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return { state: migrateSave(createInitialState()), offline: null };
  try {
    const state = migrateSave(JSON.parse(raw) as Partial<SaveState>);
    const offline = offlineReward(state, computeDerivedStats(state, NO_BUFFS), Date.now());
    return { state: offline ? gainXp(addGold(state, offline.gold), offline.xp) : state, offline };
  } catch (err) {
    // Autosave is about to overwrite this slot, so keep the unreadable save for recovery.
    console.error('저장 데이터를 읽지 못했습니다. 백업해 두고 새로 시작합니다.', err);
    localStorage.setItem(`${SAVE_KEY}_backup`, raw);
    return { state: migrateSave(createInitialState()), offline: null };
  }
}

export function useGame() {
  const [initial] = useState(loadGame);
  const [state, setState] = useState<SaveState>(initial.state);
  const [offline, setOffline] = useState<OfflineReward | null>(initial.offline);
  const [cooldowns, setCooldowns] = useState<Cooldowns>(zeroCooldowns);
  const [buffTimers, setBuffTimers] = useState<Timers>({ blessing: 0, goldRush: 0, frenzy: 0, shield: 0 });
  const [logs, setLogs] = useState<string[]>(['여정을 시작합니다! 퀘스트 탭을 보면 다음 할 일을 알 수 있어요.']);
  const [activeEvent, setActiveEvent] = useState<FantasyEventDef | null>(null);
  const [loot, setLoot] = useState<Item | null>(null);

  const pushLog = useCallback((msg: string) => setLogs((prev) => [msg, ...prev].slice(0, 30)), []);

  const blessingOn = buffTimers.blessing > 0;
  const goldRushOn = buffTimers.goldRush > 0;
  const frenzyOn = buffTimers.frenzy > 0;
  const stats = useMemo(
    () => computeDerivedStats(state, { blessing: blessingOn, goldRush: goldRushOn, frenzy: frenzyOn }),
    [state, blessingOn, goldRushOn, frenzyOn]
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
    enemyWeak: firstEnemy.def.weak,
    enemyKey: firstEnemy.def.name,
    charging: false,
    guardCd: 0,
    stageKills: 0,
  }));

  const [firstSnapshot] = useState<BattleSnapshot>(() => ({
    heroHp: stats.maxHp,
    heroMaxHp: stats.maxHp,
    heroAttackAnim: 0,
    heroHurtAnim: 0,
    enemyName: firstEnemy.name,
    enemyType: firstEnemy.def.type,
    enemyColor: firstEnemy.def.color,
    enemyAccent: firstEnemy.def.accent,
    enemyIsBoss: firstEnemy.isBoss,
    enemyHp: firstEnemy.hp,
    enemyMaxHp: firstEnemy.maxHp,
    enemyAttackAnim: 0,
    enemyHurtAnim: 0,
    zoneId: state.currentZone,
    stageInZone: state.stageInZone,
    rankIndex: stats.rankIndex,
    enemyElite: firstEnemy.elite,
    enemyCharge: 0,
    enemyEnraged: false,
    enemyBurning: false,
    enemySpawnAnim: 1,
    guardActive: false,
    shieldActive: false,
    frenzyActive: false,
    heroClass: state.heroClass,
    heroTier: classTier(state.heroLevel),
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

  const battle = useRef({
    nextId: 1,
    atkTimer: 0,
    enemyTimer: 0,
    allyTimer: 0,
    eventTimer: 40,
    stageKills: 0,
    bossRetry: 0,
    guard: 0,
    guardCd: 0,
    phoenixCd: 0,
    autoGuard: false,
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
      const nextClass = CLASS_LEVELS.find((l) => before.heroLevel < l && after.heroLevel >= l);
      if (nextClass) {
        pushLog(
          after.heroClass
            ? `⚜️ [${CLASSES[after.heroClass].tierNames[classTier(after.heroLevel)]}](으)로 승급했습니다! 직업 능력이 강해집니다.`
            : '⚜️ 전직할 수 있습니다! 영웅 탭에서 직업을 고르세요.'
        );
      }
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
      update((s) => ({ ...s, ...patch }));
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

  const onEnemyDefeated = useCallback(() => {
    const s = stateRef.current;
    const st = statsRef.current;
    const b = battle.current;
    const foe = enemyRef.current;
    const midas = st.powers.includes('midas') && Math.random() < 0.1;
    const gold = Math.max(1, Math.floor(foe.gold * st.goldGainMult * (midas ? 5 : 1)));
    const xp = foe.xp * st.xpMult;
    const firstBossKill = foe.isBoss && !s.bossesDefeated.includes(s.currentZone);
    const gems = foe.isBoss ? (firstBossKill ? BOSS_FIRST_GEMS : 1) : foe.elite && Math.random() < ELITE_GEM_CHANCE ? 1 : 0;

    spawnText(468, 195, `${midas ? '미다스! ' : ''}+${formatNum(gold)}G`, '#facc15', midas ? 22 : 18);
    if (gems > 0) spawnText(490, 170, `보석 +${gems}`, '#67e8f9', 17);
    spawnVfx('coin', 468, 225, '#facc15', 0.6);
    spawnVfx('death', ENEMY_X, 245, foe.def.color, foe.isBoss ? 1 : 0.55);

    update((cur) =>
      gainXp(
        {
          ...addGold(cur, gold),
          gems: cur.gems + gems,
          monstersKilled: cur.monstersKilled + 1,
          elitesKilled: cur.elitesKilled + (foe.elite ? 1 : 0),
          bossKills: cur.bossKills + (foe.isBoss ? 1 : 0),
          codex: { ...cur.codex, [foe.def.name]: (cur.codex[foe.def.name] ?? 0) + 1 },
        },
        xp
      )
    );
    if (Math.random() < dropChance(foe, st.dropMult)) {
      findItem(rollItem(worldPower(s.difficulty, s.currentZone), foe.isBoss ? 'boss' : foe.elite ? 'elite' : 'normal'));
    }

    if (foe.isBoss) {
      sfx.bossVictory();
      snapshotRef.current.shake = 1;
      const nextZone = s.currentZone + 1;
      const opensZone = nextZone < ZONES.length && nextZone > s.maxUnlockedZone;
      if (opensZone) {
        pushLog(`👑 보스 [${foe.def.name}] 격파! [${ZONES[nextZone].name}] 구역과 새 건물·동료가 열렸습니다!`);
      } else if (firstBossKill && nextZone === ZONES.length) {
        pushLog(`🐉 ${difficultyName(s.difficulty)} 난이도 정복! 모험 탭에서 [${difficultyName(s.difficulty + 1)}] 난이도에 도전할 수 있습니다.`);
      } else {
        pushLog(`👑 보스 [${foe.def.name}] 처치! +${formatNum(gold)}G`);
      }
      goTo({
        stageInZone: 1,
        bossesDefeated: firstBossKill ? [...s.bossesDefeated, s.currentZone] : s.bossesDefeated,
        maxUnlockedZone: Math.max(s.maxUnlockedZone, Math.min(nextZone, ZONES.length - 1)),
        currentZone: s.autoAdvance && nextZone < ZONES.length ? nextZone : s.currentZone,
      });
      return;
    }

    b.bossRetry--;
    b.stageKills++;
    if (b.stageKills >= KILLS_PER_STAGE) {
      if (s.stageInZone < 5) {
        b.stageKills = 0;
        update((cur) => ({ ...cur, stageInZone: cur.stageInZone + 1 }));
      } else if (s.autoAdvance && b.bossRetry <= 0) {
        goTo({ stageInZone: 6 });
        return;
      } else {
        b.stageKills = KILLS_PER_STAGE;
      }
    }
    spawnEnemy();
  }, [findItem, goTo, pushLog, spawnEnemy, spawnText, spawnVfx, update]);

  const hitEnemy = useCallback(
    (raw: number, opts: { skill?: SkillId; crit?: boolean; label?: string; color?: string } = {}) => {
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
        spawnVfx('slash', 458, 242, '#facc15', 0.42);
        stealGold(Math.max(5, Math.floor((st.clickGold * 2.5 + enemyRef.current.gold * 0.4) * st.goldGainMult)));
        hitEnemy(power * 2.8, { skill: id, label: '황금일격 ' });
      } else if (id === 'crimson_meteor') {
        sfx.skill('meteor');
        spawnVfx('meteor', ENEMY_X, 245, '#ef4444', 0.55);
        burn(4, power * 0.3);
        hitEnemy(power * 5, { skill: id, label: '운석 ' });
      } else if (id === 'lords_blessing') {
        sfx.skill('blessing');
        spawnVfx('blessing', HERO_X, 245, '#34d399', 0.55);
        healHero(Math.floor(st.maxHp * (0.45 + (level - 1) * 0.01)));
        buffsRef.current = { ...buffsRef.current, blessing: 6 + (level - 1) * 0.2 };
        setBuffTimers(buffsRef.current);
      } else if (id === 'allied_frenzy') {
        sfx.skill('frenzy');
        spawnVfx('frenzy', 468, 242, '#c084fc', 0.6);
        snapshotRef.current.allyNpcs.forEach((a) => {
          a.attackAnim = 1;
        });
        hitEnemy(power * (2.2 + goalValue(s, 'recruited') * 0.95), { skill: id, label: '종족협공 ' });
      } else if (s.heroClass) {
        sfx.skill(s.heroClass === 'mage' ? 'meteor' : s.heroClass === 'knight' ? 'blessing' : 'slash');
        spawnVfx(`ult_${s.heroClass}`, s.heroClass === 'knight' ? HERO_X : ENEMY_X, 245, CLASSES[s.heroClass].color, 0.95);
        snapshotRef.current.shake = 1;
        if (s.heroClass === 'knight') {
          healHero(Math.floor(st.maxHp * 0.3));
          buffsRef.current = { ...buffsRef.current, shield: 5 };
          setBuffTimers(buffsRef.current);
          hitEnemy(power * 4.5, { skill: id, label: '성역 ' });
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

  const guard = useCallback(() => {
    const b = battle.current;
    if (b.guardCd > 0) return;
    b.guard = GUARD_SEC;
    b.guardCd = GUARD_COOLDOWN;
  }, []);

  const heroFalls = useCallback(() => {
    const snap = snapshotRef.current;
    const b = battle.current;
    const foe = enemyRef.current;
    const { maxHp, powers } = statsRef.current;
    if (powers.includes('phoenix') && b.phoenixCd <= 0) {
      b.phoenixCd = PHOENIX_COOLDOWN;
      snap.heroHp = maxHp * 0.5;
      spawnVfx('levelup', HERO_X, 245, '#fb923c', 1);
      pushLog('🔥 불사조의 왕관이 당신을 되살렸습니다!');
      return;
    }
    snap.heroHp = maxHp;
    if (foe.isBoss) {
      b.bossRetry = BOSS_RETRY_KILLS;
      pushLog(`🛡️ 보스 [${foe.name}]에게 밀려 후퇴했습니다. 장비를 갖추고 다시 도전하세요!`);
      goTo({ stageInZone: 1 });
    } else {
      pushLog('🛡️ 체력이 바닥나 마을에서 재정비했습니다!');
      spawnEnemy();
    }
  }, [goTo, pushLog, spawnEnemy, spawnVfx]);

  const enemyStrikes = useCallback(
    (heavy: boolean) => {
      const snap = snapshotRef.current;
      const st = statsRef.current;
      const foe = enemyRef.current;
      const b = battle.current;
      foe.attacks++;
      snap.enemyAttackAnim = 1;
      if (buffsRef.current.shield > 0) {
        spawnVfx('guard', HERO_X + 24, 240, '#fde047', 0.4);
        spawnText(HERO_X, 212, '무적!', '#fde047', 16);
        return;
      }
      const raw = foe.atk * (heavy ? HEAVY_MULT : 1) * (foe.enraged ? ENRAGE_MULT : 1);
      const guarded = b.guard > 0;
      const taken = Math.max(
        1,
        Math.floor(Math.max(raw * MIN_DAMAGE_SHARE, raw - st.def * 0.45) * st.damageTakenMult * (guarded ? GUARD_TAKEN : 1))
      );
      snap.heroHp = Math.max(0, snap.heroHp - taken);
      snap.heroHurtAnim = guarded ? 0.2 : 1;
      if (heavy) snap.shake = guarded ? 0.4 : 1;
      spawnText(HERO_X, 212, `${heavy ? '강공격! ' : ''}-${formatNum(taken)}`, '#fb7185', heavy ? 20 : 14);
      if (snap.heroHp <= 0) {
        heroFalls();
        return;
      }
      if (guarded) {
        sfx.guard();
        spawnVfx('guard', HERO_X + 24, 240, '#93c5fd', 0.4);
        if (heavy) hitEnemy(st.atk * COUNTER_MULT, { label: '반격! ', color: '#93c5fd' });
      } else if (st.powers.includes('thorns')) {
        hitEnemy(st.atk * 1.2, { label: '가시 ', color: '#a3e635' });
      }
    },
    [heroFalls, hitEnemy, spawnText, spawnVfx]
  );

  useEffect(() => {
    sfx.muted = state.muted;
  }, [state.muted]);

  useEffect(() => {
    if (!loot) return;
    const id = setTimeout(() => setLoot(null), LOOT_TOAST_MS);
    return () => clearTimeout(id);
  }, [loot]);

  // Auto-save every 3s and when the page is hidden or closed
  useEffect(() => {
    let failed = false;
    const save = () => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ ...stateRef.current, lastSeen: Date.now() }));
        failed = false;
      } catch (err) {
        if (!failed) pushLog('저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.');
        failed = true;
        console.error(err);
      }
    };
    const id = setInterval(save, 3000);
    window.addEventListener('pagehide', save);
    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', save);
    };
  }, [pushLog]);

  // 1-5 cast skills, Space guards
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const skill = SKILLS.find((k) => k.hotkey === e.key);
      if (skill) castSkill(skill.id);
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        guard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [castSkill, guard]);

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
        if (b.autoGuard && foe.charge > 0.7) {
          b.autoGuard = false;
          guard();
        }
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
        // Auto mode only blocks half of them, so guarding by hand stays worth it.
        b.autoGuard = stateRef.current.shop.monthlyPass && stateRef.current.autoSkill && Math.random() < 0.5;
        spawnText(ENEMY_X, 150, '강공격 준비!', '#f87171', 19);
      } else {
        enemyStrikes(false);
      }
    };

    const tickHero = (dt: number) => {
      const b = battle.current;
      const snap = snapshotRef.current;
      const st = statsRef.current;
      const s = stateRef.current;

      if (s.shop.monthlyPass && s.autoSkill) {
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
        spawnVfx('hit', 455, 240, '#f8fafc', 0.22);
        sfx.hit();
        if (st.powers.includes('vampire')) healHero(st.maxHp * 0.02, false);
        hitEnemy(st.atk);
        if (st.powers.includes('thunder') && Math.random() < 0.2) {
          spawnVfx('thunder', ENEMY_X, 245, '#fde047', 0.4);
          hitEnemy(st.atk * 1.5, { label: '벼락 ', color: '#fef08a' });
        }
      }

      b.allyTimer += dt;
      if (b.allyTimer >= ALLY_ATTACK_SEC) {
        b.allyTimer = 0;
        for (const ally of snap.allyNpcs) {
          ally.attackAnim = 1;
          const level = s.npcs[ally.id]?.level ?? 1;
          const share = ally.role === 'melee' ? 0.35 : ally.role === 'ranged' ? 0.3 : 0.2;
          if (ally.role === 'magic') healHero(st.maxHp * 0.03, false);
          hitEnemy(st.atk * share * (1 + (level - 1) * 0.1), { crit: ally.role === 'ranged', color: ally.color });
        }
      }
    };

    const syncSnapshot = (dt: number) => {
      const b = battle.current;
      const snap = snapshotRef.current;
      const s = stateRef.current;
      const st = statsRef.current;
      const foe = enemyRef.current;
      const decay = (v: number, rate: number) => Math.max(0, v - dt * rate);
      snap.heroAttackAnim = decay(snap.heroAttackAnim, 5.2);
      snap.heroHurtAnim = decay(snap.heroHurtAnim, 4.5);
      snap.enemyAttackAnim = decay(snap.enemyAttackAnim, 4.8);
      snap.enemyHurtAnim = decay(snap.enemyHurtAnim, 4.5);
      snap.enemySpawnAnim = decay(snap.enemySpawnAnim, 3);
      snap.shake = decay(snap.shake, 3);
      const oldAnims = new Map(snap.allyNpcs.map((a) => [a.id, a.attackAnim]));
      snap.allyNpcs = NPCS.filter((n) => s.party.includes(n.id)).map((n) => ({
        id: n.id,
        race: n.race,
        color: n.combatColor,
        name: n.name,
        role: n.combatRole,
        attackAnim: decay(oldAnims.get(n.id) ?? 0, 3),
      }));
      snap.floatingTexts = snap.floatingTexts
        .map((ft) => ({ ...ft, y: ft.y + ft.vy * dt, life: ft.life - dt }))
        .filter((ft) => ft.life > 0);
      snap.vfx = snap.vfx.map((fx) => ({ ...fx, life: fx.life - dt })).filter((fx) => fx.life > 0);
      Object.assign(snap, {
        heroMaxHp: st.maxHp,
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
        stageInZone: s.stageInZone,
        difficulty: s.difficulty,
        rankIndex: st.rankIndex,
        heroClass: s.heroClass,
        heroTier: classTier(s.heroLevel),
        gear: gearLook(s.equipped),
        guardActive: b.guard > 0,
        shieldActive: buffsRef.current.shield > 0,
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
        enemyWeak: foe.def.weak,
        enemyKey: foe.def.name,
        charging: foe.charge > 0,
        guardCd: b.guardCd,
        stageKills: b.stageKills,
      });
    };

    const interval = setInterval(() => {
      const now = performance.now();
      const elapsed = Math.min(OFFLINE_MAX_SEC, (now - lastTime) / 1000);
      lastTime = now;
      const dt = Math.min(0.15, elapsed);
      const b = battle.current;
      const st = statsRef.current;

      // Browsers slow timers in hidden tabs, so rent uses real time while the fight uses capped time.
      rentGold += st.totalRentPerSec * elapsed;
      b.guard = Math.max(0, b.guard - dt);
      b.guardCd = Math.max(0, b.guardCd - dt);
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
          update((s) => addGold(s, gold));
        }
        flushUi(uiAccum);
        uiAccum = 0;
      }

      b.eventTimer -= dt;
      if (b.eventTimer <= 0) {
        b.eventTimer = 60 + Math.random() * 30;
        setActiveEvent(FANTASY_EVENTS[Math.floor(Math.random() * FANTASY_EVENTS.length)]);
      }
    }, 50);
    return () => clearInterval(interval);
  }, [castSkill, enemyStrikes, guard, healHero, hitEnemy, onEnemyDefeated, spawnText, spawnVfx, update]);

  /** Spends a currency if there is enough of it, then applies the change. */
  const buy = (currency: 'gold' | 'gems', cost: number, fn: (s: SaveState) => SaveState): boolean => {
    if (stateRef.current[currency] < cost) return false;
    update((s) => fn({ ...s, [currency]: s[currency] - cost }));
    sfx.upgrade();
    return true;
  };

  const actions = {
    castSkill,
    guard,
    closeLoot: () => setLoot(null),
    closeOffline: () => setOffline(null),
    claimOfflineDouble() {
      if (!offline) return;
      const extraGold = offline.gold;
      const extraXp = offline.xp;
      update((s) => gainXp(addGold(s, extraGold), extraXp));
      sfx.bossVictory();
      pushLog(`🎁 부재중 보상 2배 수령 완료! 추가 +${formatNum(extraGold)}G, +${formatNum(extraXp)} EXP`);
      setOffline(null);
    },
    toggle: (key: 'muted' | 'autoSkill' | 'autoAdvance') => {
      if (key === 'autoSkill' && !stateRef.current.shop.monthlyPass) {
        pushLog('🔒 자동 스킬은 [영주 편의 정액권] 보유 시 사용할 수 있습니다! 상점 탭을 확인하세요.');
        return;
      }
      update((s) => ({ ...s, [key]: !s[key] }));
    },

    setNickname(name: string) {
      const clean = name.trim().slice(0, 14);
      if (!clean) return;
      update((s) => ({ ...s, nickname: clean }));
    },

    autoParty() {
      const s = stateRef.current;
      const rarityWeight = { common: 1, rare: 1.5, epic: 2.3, legendary: 3.5 };
      const roleWeight = { melee: 1.15, ranged: 1.25, magic: 1.1 };
      const score = (n: (typeof NPCS)[number]) => {
        const lv = s.npcs[n.id]?.level ?? 1;
        const b = n.bonus;
        const combatStat =
          (b.atkPct ?? 0) * 2 +
          (b.bossDmgPct ?? 0) * 1.5 +
          (b.critRate ?? 0) * 3 +
          (b.critDmg ?? 0) * 0.8 +
          (b.skillDmgPct ?? 0) * 1.2 +
          (b.atkSpeedPct ?? 0) * 1.6 +
          (b.hpPct ?? 0) * 0.8;
        return (Math.log10(n.recruitCost + 10) * 25 + combatStat) * rarityWeight[n.rarity] * roleWeight[n.combatRole] * (1 + (lv - 1) * 0.25);
      };
      const best = NPCS.filter((n) => s.npcs[n.id]?.recruited)
        .sort((a, b) => score(b) - score(a))
        .slice(0, PARTY_MAX)
        .map((n) => n.id);
      if (best.length === 0) {
        pushLog('💡 출전할 수 있는 영입 동료가 없습니다.');
        return;
      }
      update((cur) => ({ ...cur, party: best }));
      sfx.upgrade();
      pushLog(`⚔️ 최강 스펙 동료 ${best.length}명 자동 출전 완료! (${best.map((id) => NPCS.find((n) => n.id === id)!.name).join(', ')})`);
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
        (n) => nextNpcs[n.id]?.recruited && nextNpcs[n.id].assignedBuilding === null && !alreadyHere.has(n.id)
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
        pushLog('💡 이 건물에 새로 배치할 천직 또는 대기 중인 동료가 없습니다.');
        return;
      }
      update((cur) => ({ ...cur, buildings: nextBuildings, npcs: nextNpcs }));
      sfx.bossVictory();
      const bName = BUILDINGS.find((b) => b.id === targetId)!.name;
      pushLog(`🏰 [${bName}] 동료 ${added}명 자동 배치 완료! (천직 ${prefAdded}명 · 기존 천직 동료 유지)`);
    },

    autoAssignNpcs() {
      const s = stateRef.current;
      const owned = BUILDINGS.filter((b) => s.buildings[b.id].level > 0).sort((a, b) => b.baseRent - a.baseRent);
      const recruited = NPCS.filter((n) => s.npcs[n.id]?.recruited).sort(
        (a, b) => s.npcs[b.id].level * b.recruitCost - s.npcs[a.id].level * a.recruitCost
      );
      if (owned.length === 0 || recruited.length === 0) {
        pushLog('💡 자동 배치할 건물 또는 영입된 동료가 없습니다.');
        return;
      }

      const nextBuildings = { ...s.buildings };
      const nextNpcs = { ...s.npcs };
      const slotsLeft = new Map<BuildingId, number>();
      const racesIn = new Map<BuildingId, Set<string>>();
      const placed = new Set<string>();
      let matchCount = 0;

      // Preserve every NPC already sitting in their preferred building (천직 유지!)
      for (const b of BUILDINGS) {
        const kept = s.buildings[b.id].assignedNpcIds.filter((id) => {
          const def = NPCS.find((n) => n.id === id);
          return def && def.preferredBuilding === b.id && s.npcs[id]?.recruited;
        });
        nextBuildings[b.id] = { ...s.buildings[b.id], assignedNpcIds: [...kept] };
        const maxS = getBuildingUnlockedSlots(b.id, s.buildings[b.id].level);
        slotsLeft.set(b.id, Math.max(0, maxS - kept.length));
        const rSet = new Set<string>();
        for (const id of kept) {
          placed.add(id);
          matchCount++;
          const def = NPCS.find((n) => n.id === id);
          if (def) rSet.add(def.race);
        }
        racesIn.set(b.id, rSet);
      }
      for (const n of NPCS) {
        nextNpcs[n.id] = {
          ...s.npcs[n.id],
          assignedBuilding: placed.has(n.id) ? s.npcs[n.id].assignedBuilding : null,
        };
      }

      // Pass 1: Place remaining preferred matches
      for (const n of recruited) {
        if (placed.has(n.id)) continue;
        const pref = n.preferredBuilding;
        if ((slotsLeft.get(pref) ?? 0) > 0) {
          nextBuildings[pref].assignedNpcIds.push(n.id);
          nextNpcs[n.id].assignedBuilding = pref;
          slotsLeft.set(pref, slotsLeft.get(pref)! - 1);
          racesIn.get(pref)!.add(n.race);
          placed.add(n.id);
          matchCount++;
        }
      }

      // Pass 2: Remaining NPCs -> maximize multi-race synergy on highest-rent buildings
      for (const n of recruited) {
        if (placed.has(n.id)) continue;
        const candidates = owned.filter((b) => (slotsLeft.get(b.id) ?? 0) > 0);
        if (candidates.length === 0) break;
        candidates.sort((a, b) => {
          const aNewRace = racesIn.get(a.id)!.has(n.race) ? 0 : 1;
          const bNewRace = racesIn.get(b.id)!.has(n.race) ? 0 : 1;
          if (aNewRace !== bNewRace) return bNewRace - aNewRace;
          return b.baseRent * s.buildings[b.id].level - a.baseRent * s.buildings[a.id].level;
        });
        const best = candidates[0].id;
        nextBuildings[best].assignedNpcIds.push(n.id);
        nextNpcs[n.id].assignedBuilding = best;
        slotsLeft.set(best, slotsLeft.get(best)! - 1);
        racesIn.get(best)!.add(n.race);
        placed.add(n.id);
      }

      update((cur) => ({ ...cur, buildings: nextBuildings, npcs: nextNpcs }));
      sfx.bossVictory();
      pushLog(`✨ 동료 ${placed.size}명 최적 자동 배치 완료! (천직 매칭 ${matchCount}명 · 기존 천직 유지)`);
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
        const current = buffsRef.current[kind];
        buffsRef.current = { ...buffsRef.current, [kind]: Math.max(current, 600) };
        setBuffTimers(buffsRef.current);
      }
      sfx.bossVictory();
      const msg =
        kind === 'goldRush'
          ? '💰 황금 러시 10분 발동! 모든 골드·월세 수익 2배!'
          : kind === 'frenzy'
            ? '🔥 전투 광폭화 10분 발동! 공격력 +45% · 공속 +35%!'
            : '💎 무료 보석 +20개 획득!';
      pushLog(msg);
    },

    buyBmPack(pack: BmPackId) {
      const s = stateRef.current;
      if (s.shop[pack]) return;
      sfx.bossVictory();
      if (pack === 'adFree') {
        update((cur) => ({ ...cur, gems: cur.gems + 100, shop: { ...cur.shop, adFree: true } }));
        pushLog('👑 [광고 제거 영구 패스] 활성화! 모든 광고 보상 즉시 수령 + 영구 월세 +15% + 보석 100개!');
      } else if (pack === 'monthlyPass') {
        const today = new Date().toISOString().slice(0, 10);
        update((cur) => ({
          ...cur,
          gems: cur.gems + 120,
          autoSkill: true,
          shop: { ...cur.shop, monthlyPass: true, lastMonthlyGemDay: today },
        }));
        pushLog('⚡ [영주 편의 정액권] 활성화! 자동 스킬 해금 + 즉시 보석 120개 + 매일 보석 30개 + 월세 +10%!');
      } else if (pack === 'starterPack') {
        const bonusGold = Math.max(3000, Math.floor(statsRef.current.totalRentPerSec * 120));
        update((cur) => ({
          ...addGold(cur, bonusGold),
          gems: cur.gems + 300,
          shop: { ...cur.shop, starterPack: true },
        }));
        pushLog(`🎁 [초보 영주 스타터 팩] 수령! 보석 +300 · +${formatNum(bonusGold)}G · 영구 공격력 +20%!`);
      } else if (pack === 'growthPass') {
        update((cur) => ({ ...cur, gems: cur.gems + 150, shop: { ...cur.shop, growthPass: true } }));
        pushLog('📜 [영주 성장 패스] 해금! 구역 보스 처치 단계별 프리미엄 보상을 수령하세요!');
      }
    },

    claimMonthlyGems() {
      const today = new Date().toISOString().slice(0, 10);
      const s = stateRef.current;
      if (!s.shop.monthlyPass || s.shop.lastMonthlyGemDay === today) return;
      update((cur) => ({
        ...cur,
        gems: cur.gems + 30,
        shop: { ...cur.shop, lastMonthlyGemDay: today },
      }));
      sfx.coin();
      pushLog('💎 [영주 편의 정액권] 오늘의 보석 +30개 수령!');
    },

    claimGrowthTier(zoneId: number) {
      const s = stateRef.current;
      if (!s.shop.growthPass) return;
      if (!s.bossesDefeated.includes(zoneId) && s.difficulty === 0) return;
      if (s.shop.growthClaimed.includes(zoneId)) return;
      const gemReward = 60 + zoneId * 25;
      update((cur) => ({
        ...cur,
        gems: cur.gems + gemReward,
        shop: { ...cur.shop, growthClaimed: [...cur.shop.growthClaimed, zoneId] },
      }));
      findItem(rollItem(worldPower(s.difficulty, Math.max(s.maxUnlockedZone, zoneId)), 'chest'));
      sfx.bossVictory();
      pushLog(`👑 성장 패스 ${zoneId + 1}구역 보상 수령! 보석 +${gemReward} & 고급 장비 지급!`);
    },

    summonNpcContract() {
      const s = stateRef.current;
      const COST = 40;
      if (s.gems < COST) return;
      const lockedPool = NPCS.filter((n) => !s.npcs[n.id].recruited);
      if (lockedPool.length > 0) {
        const pick = lockedPool[Math.floor(Math.random() * lockedPool.length)];
        buy('gems', COST, (cur) => ({
          ...cur,
          npcs: { ...cur.npcs, [pick.id]: { ...cur.npcs[pick.id], recruited: true, level: 1 } },
          party: cur.party.length < PARTY_MAX ? [...cur.party, pick.id] : cur.party,
        }));
        sfx.bossVictory();
        pushLog(`✨ [다종족 계약 소환] ${pick.name} (${pick.title}) 영입 성공!`);
      } else {
        const pick = NPCS[Math.floor(Math.random() * NPCS.length)];
        buy('gems', COST, (cur) => ({
          ...cur,
          npcs: { ...cur.npcs, [pick.id]: { ...cur.npcs[pick.id], level: cur.npcs[pick.id].level + 1 } },
        }));
        sfx.bossVictory();
        pushLog(`✨ [다종족 계약 소환] ${pick.name} 강화 성공! (Lv.${s.npcs[pick.id].level + 1})`);
      }
    },

    buyTimeWarp() {
      const COST = 25;
      const gain = Math.max(1500, Math.floor(statsRef.current.totalRentPerSec * 1800));
      if (!buy('gems', COST, (cur) => addGold(cur, gain))) return;
      sfx.coin();
      pushLog(`⏳ [황금 시계] 30분치 영지 월세 +${formatNum(gain)}G 즉시 수령!`);
    },

    beg() {
      sfx.coin();
      const lucky = Math.random() < 0.14;
      const gain = stats.clickGold * (lucky ? 3 : 1);
      spawnText(190, 225, `${lucky ? '행운! ' : ''}+${formatNum(gain)}G`, '#facc15', lucky ? 19 : 15);
      spawnVfx('coin', 200, 240, '#facc15', 0.45);
      update((s) => ({ ...addGold(s, gain), clicks: s.clicks + 1 }));
    },

    challengeBoss() {
      goTo({ stageInZone: 6 });
      pushLog(`⚔️ 구역 보스 [${enemyRef.current.name}]에게 도전합니다! 붉게 빛나면 방어하세요.`);
    },

    selectZone(zoneId: number) {
      if (!isZoneUnlocked(stateRef.current, zoneId)) return;
      goTo({ currentZone: zoneId, stageInZone: 1 });
      pushLog(`🧭 [${ZONES[zoneId].name}] 구역으로 이동했습니다.`);
    },

    changeDifficulty(step: 1 | -1) {
      const s = stateRef.current;
      const next = s.difficulty + step;
      const allowed = step === 1 ? s.bossesDefeated.includes(ZONES.length - 1) : next >= 0;
      if (!allowed) return;
      goTo({
        difficulty: next,
        stageInZone: 1,
        currentZone: step === 1 ? 0 : ZONES.length - 1,
        maxUnlockedZone: step === 1 ? 0 : ZONES.length - 1,
        bossesDefeated: step === 1 ? [] : ZONES.map((z) => z.id),
      });
      pushLog(`🌌 [${difficultyName(next)}] 난이도에 들어섰습니다!`);
    },

    upgradeBuilding(id: BuildingId) {
      const lv = stateRef.current.buildings[id].level;
      const done = buy('gold', getBuildingCost(id, lv), (s) => ({
        ...s,
        buildings: { ...s.buildings, [id]: { ...s.buildings[id], level: lv + 1 } },
      }));
      if (done) pushLog(`🏰 [${BUILDINGS.find((b) => b.id === id)!.name}] Lv.${lv + 1} ${lv === 0 ? '매입' : '증축'} 완료!`);
    },

    assignNpc(npcId: string, target: BuildingId | null) {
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

    upgradeNpc(npcId: string) {
      const def = NPCS.find((n) => n.id === npcId)!;
      const lv = stateRef.current.npcs[npcId].level;
      buy('gold', getNpcUpgradeCost(def.recruitCost, lv), (s) => ({
        ...s,
        npcs: { ...s.npcs, [npcId]: { ...s.npcs[npcId], level: lv + 1 } },
      }));
    },

    toggleParty(npcId: string) {
      update((s) => {
        if (s.party.includes(npcId)) return { ...s, party: s.party.filter((x) => x !== npcId) };
        return s.party.length < PARTY_MAX ? { ...s, party: [...s.party, npcId] } : s;
      });
    },

    forge(slot: EquipSlot) {
      const lv = stateRef.current.equipment[slot];
      buy('gold', getEquipCost(slot, lv), (s) => ({ ...s, equipment: { ...s.equipment, [slot]: lv + 1 } }));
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

    addSkill(id: SkillId) {
      update((s) =>
        s.skillPoints <= 0 || s.skillLevels[id] >= MAX_SKILL_LEVEL || !knownSkill(s, id)
          ? s
          : { ...s, skillPoints: s.skillPoints - 1, skillLevels: { ...s.skillLevels, [id]: s.skillLevels[id] + 1 } }
      );
    },

    chooseClass(id: ClassId) {
      const s = stateRef.current;
      if (s.heroLevel < CLASS_LEVELS[0] || s.heroClass === id) return;
      if (!buy('gems', s.heroClass ? CLASS_CHANGE_GEMS : 0, (cur) => ({ ...cur, heroClass: id }))) return;
      sfx.levelUp();
      spawnVfx('levelup', HERO_X, 245, CLASSES[id].color, 1);
      pushLog(`⚜️ [${CLASSES[id].tierNames[classTier(s.heroLevel)]}]의 길을 걷기 시작했습니다! 궁극기 [${CLASSES[id].ultName}] 습득!`);
    },

    drawRelics(count: 1 | 10): RelicPullResult[] {
      const cost = count === 10 ? RELIC_DRAW10_GEMS : RELIC_DRAW_GEMS;
      const s = stateRef.current;
      if (s.gems < cost) return [];
      const nextRelics = { ...s.relics };
      const results: RelicPullResult[] = [];
      let refundGems = 0;

      for (let i = 0; i < count; i++) {
        // 10-pull guarantees at least 1 Rare+ on the last pull
        const minRarity = count === 10 && i === count - 1 ? 'rare' : 'common';
        const id = rollRelic(nextRelics, minRarity);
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
        ...cur,
        gems: cur.gems - cost + refundGems,
        relics: nextRelics,
      }));
      const hasHigh = results.some((r) => !r.refunded && (RELICS[r.id].rarity === 'epic' || RELICS[r.id].rarity === 'legendary'));
      if (hasHigh) sfx.bossVictory();
      else sfx.upgrade();

      const newCount = results.filter((r) => !r.refunded && r.prevLevel === 0).length;
      const upCount = results.filter((r) => !r.refunded && r.prevLevel > 0).length;
      pushLog(
        `🔮 유물 ${count}회 소환! 신규 ${newCount}종 · 중복 강화 ${upCount}회${refundGems > 0 ? ` (만렙 환급 +${refundGems}보석)` : ''}`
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
      sfx.bossVictory();
      update(() => next);
      pushLog(`📜 퀘스트 [${QUESTS[s.questIndex].title}] 완료! +${formatNum(mainQuestReward(s).gold)}G${item ? ` · ${itemName(item, s.heroClass)}` : ''}`);
      if (item) setLoot(item);
    },
    claimBounty(goal: Goal) {
      const reward = bountyReward(stateRef.current);
      update((s) => claimBounty(s, goal, BOUNTY_GEMS));
      sfx.coin();
      pushLog(`📋 의뢰 완료! +${formatNum(reward.gold)}G, 보석 +${BOUNTY_GEMS}`);
    },
    claimAchievement(id: Goal) {
      update((s) => claimAchievement(s, id));
      sfx.upgrade();
    },

    chooseEvent(index: 0 | 1) {
      if (!activeEvent) return;
      const c = activeEvent.choices[index];
      sfx.bossVictory();
      setActiveEvent(null);
      pushLog(`🎉 [${activeEvent.title}] ${c.effectText}`);
      if (c.goldMult) {
        const bonus = Math.max(50, Math.floor((stats.totalRentPerSec + stats.clickGold) * c.goldMult));
        update((s) => addGold(s, bonus));
      }
      if (c.gems) update((s) => ({ ...s, gems: s.gems + c.gems! }));
      if (c.xpPct) update((s) => gainXp(s, xpNeeded(s.heroLevel) * c.xpPct!));
      if (c.healPct) healHero(stats.maxHp * c.healPct);
      if (c.item) {
        const s = stateRef.current;
        findItem(rollItem(worldPower(s.difficulty, s.maxUnlockedZone), 'boss'));
      }
      if (c.elite) {
        if (enemyRef.current.isBoss) goTo({ stageInZone: 1 });
        spawnEnemy(true);
      }
      if (c.buffSeconds && c.buffType) {
        const current = buffsRef.current[c.buffType];
        buffsRef.current = { ...buffsRef.current, [c.buffType]: Math.max(current, c.buffSeconds) };
        setBuffTimers(buffsRef.current);
      }
    },

    reset() {
      if (!window.confirm('정말 모든 진행 데이터를 지우고 처음(거지)부터 다시 시작할까요?')) return;
      localStorage.removeItem(SAVE_KEY);
      battle.current.bossRetry = 0;
      goTo({ ...migrateSave(createInitialState()), muted: stateRef.current.muted });
      snapshotRef.current.heroHp = 110;
      setActiveEvent(null);
      setLogs(['새로운 여정이 시작되었습니다!']);
    },
  };

  return { state, stats, hud, cooldowns, buffTimers, logs, activeEvent, loot, offline, snapshotRef, actions };
}

export type GameActions = ReturnType<typeof useGame>['actions'];
