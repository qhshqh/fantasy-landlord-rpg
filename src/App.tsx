import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Coins,
  Crown,
  Flame,
  HandCoins,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  BUILDINGS,
  createInitialState,
  FANTASY_EVENTS,
  NPCS,
  RANKS,
  SKILLS,
  ZONES,
} from './data/gameData';
import type {
  BattleSnapshot,
  BuildingId,
  EquipSlot,
  FantasyEventDef,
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
import { sfx } from './utils/sound';
import { BattleCanvas } from './components/BattleCanvas';
import { BuildingPanel } from './components/BuildingPanel';
import { NpcGuildPanel } from './components/NpcGuildPanel';
import { RpgUpgradePanel } from './components/RpgUpgradePanel';
import { NpcPortrait } from './components/NpcPortrait';

const SAVE_KEY = 'crown_and_coin_fantasy_rpg_v1';

function loadSave(): SaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const init = createInitialState();
    return {
      ...init,
      ...parsed,
      buildings: { ...init.buildings, ...(parsed.buildings || {}) },
      npcs: { ...init.npcs, ...(parsed.npcs || {}) },
      equipment: { ...init.equipment, ...(parsed.equipment || {}) },
    };
  } catch {
    return createInitialState();
  }
}

export function App() {
  const [state, setState] = useState<SaveState>(loadSave);
  const [activeTab, setActiveTab] = useState<'buildings' | 'npcs' | 'rpg'>('buildings');
  const [cooldowns, setCooldowns] = useState<Record<SkillId, number>>({
    golden_slash: 0,
    crimson_meteor: 0,
    lords_blessing: 0,
    allied_frenzy: 0,
  });
  const [buffTimers, setBuffTimers] = useState({ blessing: 0, goldRush: 0, frenzy: 0 });
  const [hud, setHud] = useState({ heroHp: 110, heroMaxHp: 110, enemyName: '하수구 슬라임', enemyHp: 45, enemyMaxHp: 45, enemyIsBoss: false });
  const [logs, setLogs] = useState<string[]>([
    '빈민가 뒷골목에서 여정이 시작되었습니다! 구걸과 전투로 종잣돈을 모아 첫 건물을 매입하세요.',
  ]);
  const [activeEvent, setActiveEvent] = useState<FantasyEventDef | null>(null);

  const pushLog = useCallback((msg: string) => {
    setLogs((prev) => [msg, ...prev].slice(0, 12));
  }, []);

  const buffsActive = useMemo(
    () => ({
      blessing: buffTimers.blessing > 0,
      goldRush: buffTimers.goldRush > 0,
      frenzy: buffTimers.frenzy > 0,
    }),
    [buffTimers]
  );

  const stats = useMemo(() => computeDerivedStats(state, buffsActive), [state, buffsActive]);

  // Keep refs for smooth 60fps/tick simulation without stale closures
  const stateRef = useRef(state);
  stateRef.current = state;
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const cooldownsRef = useRef(cooldowns);
  cooldownsRef.current = cooldowns;
  const buffTimersRef = useRef(buffTimers);
  buffTimersRef.current = buffTimers;

  // Sync mute state
  useEffect(() => {
    sfx.muted = state.muted;
  }, [state.muted]);

  // Auto-save every 3s
  useEffect(() => {
    const id = setInterval(() => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(stateRef.current));
      } catch {
        // ignore quota errors
      }
    }, 3000);
    return () => clearInterval(id);
  }, []);

  // Battle runtime ref
  const nextIdRef = useRef(1);
  const atkTimerRef = useRef(0);
  const enemyAtkTimerRef = useRef(0);
  const eventTimerRef = useRef(32);

  const createEnemy = useCallback((zoneId: number, stage: number) => {
    const zone = ZONES[zoneId] || ZONES[0];
    const isBoss = stage >= 6;
    const def = isBoss ? zone.boss : zone.monsters[(stage - 1) % zone.monsters.length];
    const stageMult = isBoss ? 4.2 : 1 + (stage - 1) * 0.24;
    const maxHp = Math.floor(zone.baseHp * stageMult);
    const atk = Math.floor(zone.baseAtk * (isBoss ? 1.85 : 1 + (stage - 1) * 0.14));
    const gold = Math.floor(zone.baseGold * (isBoss ? 5.5 : 1 + (stage - 1) * 0.2));
    return { def, maxHp, hp: maxHp, atk, gold, isBoss };
  }, []);

  const enemyRef = useRef(createEnemy(state.currentZone, state.stageInZone));

  const snapshotRef = useRef<BattleSnapshot>({
    heroHp: stats.maxHp,
    heroMaxHp: stats.maxHp,
    heroAttackAnim: 0,
    heroHurtAnim: 0,
    enemyName: enemyRef.current.def.name,
    enemyType: enemyRef.current.def.type,
    enemyColor: enemyRef.current.def.color,
    enemyAccent: enemyRef.current.def.accent,
    enemyIsBoss: enemyRef.current.isBoss,
    enemyHp: enemyRef.current.hp,
    enemyMaxHp: enemyRef.current.maxHp,
    enemyAttackAnim: 0,
    enemyHurtAnim: 0,
    zoneId: state.currentZone,
    stageInZone: state.stageInZone,
    rankIndex: stats.rankIndex,
    allyNpcs: [],
    blessingActive: false,
    goldRushActive: false,
    floatingTexts: [],
    vfx: [],
  });

  const spawnText = useCallback((x: number, y: number, text: string, color: string, size = 16) => {
    snapshotRef.current.floatingTexts.push({
      id: nextIdRef.current++,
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
      snapshotRef.current.vfx.push({
        id: nextIdRef.current++,
        kind,
        x,
        y,
        life: duration,
        maxLife: duration,
        color,
      });
    },
    []
  );

  const handleEnemyDefeated = useCallback(() => {
    const curState = stateRef.current;
    const curStats = statsRef.current;
    const foe = enemyRef.current;
    const rewardGold = Math.max(1, Math.floor(foe.gold * curStats.goldGainMult));

    spawnText(468, 195, `+${formatNum(rewardGold)}G`, '#facc15', 18);
    spawnVfx('coin', 468, 225, '#facc15', 0.6);

    let nextStage = curState.stageInZone;
    let nextMaxZone = curState.maxUnlockedZone;
    const bossesDefeated = [...curState.bossesDefeated];

    if (foe.isBoss) {
      sfx.bossVictory();
      if (!bossesDefeated.includes(curState.currentZone)) {
        bossesDefeated.push(curState.currentZone);
      }
      if (curState.currentZone + 1 < ZONES.length && curState.currentZone + 1 > nextMaxZone) {
        nextMaxZone = curState.currentZone + 1;
        pushLog(`👑 보스 [${foe.def.name}] 격파! 신규 구역 [${ZONES[nextMaxZone].name}]과 새 건물/종족 NPC가 해금되었습니다!`);
      } else {
        pushLog(`👑 보스 [${foe.def.name}] 처치! +${formatNum(rewardGold)}G 획득!`);
      }
      nextStage = 1;
    } else {
      nextStage = curState.stageInZone < 5 ? curState.stageInZone + 1 : 5;
    }

    const nextZoneId = curState.currentZone;
    const newEnemy = createEnemy(nextZoneId, nextStage);
    enemyRef.current = newEnemy;

    setState((prev) => ({
      ...prev,
      gold: prev.gold + rewardGold,
      totalGoldEarned: prev.totalGoldEarned + rewardGold,
      gems: foe.isBoss ? prev.gems + 5 : prev.gems,
      stageInZone: nextStage,
      maxUnlockedZone: nextMaxZone,
      bossesDefeated,
      monstersKilled: prev.monstersKilled + 1,
    }));
  }, [createEnemy, pushLog, spawnText, spawnVfx]);

  const dealDamageToEnemy = useCallback(
    (rawDmg: number, isSkill = false, labelPrefix = '') => {
      const curStats = statsRef.current;
      const foe = enemyRef.current;
      const isCrit = Math.random() * 100 < curStats.critRate;
      let dmg = rawDmg * (isCrit ? curStats.critDmg / 100 : 1);
      if (foe.isBoss) dmg *= curStats.bossDmgMult;
      dmg = Math.max(1, Math.floor(dmg));

      foe.hp = Math.max(0, foe.hp - dmg);
      snapshotRef.current.enemyHurtAnim = 1;

      if (!isSkill) {
        sfx.hit(isCrit);
        spawnVfx('hit', 455, 240, isCrit ? '#fde047' : '#f8fafc', 0.22);
      }
      spawnText(
        465,
        210,
        `${labelPrefix}${isCrit ? '💥 ' : ''}${formatNum(dmg)}`,
        isCrit ? '#fde047' : isSkill ? '#f472b6' : '#ffffff',
        isCrit || isSkill ? 20 : 15
      );

      if (foe.hp <= 0) {
        handleEnemyDefeated();
      }
    },
    [handleEnemyDefeated, spawnText, spawnVfx]
  );

  // Active Skill Caster
  const castSkill = useCallback(
    (skillId: SkillId) => {
      const def = SKILLS.find((s) => s.id === skillId)!;
      if (cooldownsRef.current[skillId] > 0) return;

      const curStats = statsRef.current;
      const curState = stateRef.current;

      setCooldowns((prev) => ({ ...prev, [skillId]: def.cooldown }));
      snapshotRef.current.heroAttackAnim = 1;

      if (skillId === 'golden_slash') {
        sfx.skill('slash');
        spawnVfx('slash', 458, 242, '#facc15', 0.42);
        const dmg = curStats.atk * 2.8 * curStats.skillDmgMult;
        dealDamageToEnemy(dmg, true, '황금일격 ');
        const bonusGold = Math.max(5, Math.floor((curStats.clickGold * 2.5 + enemyRef.current.gold * 0.4) * curStats.goldGainMult));
        spawnText(212, 200, `+${formatNum(bonusGold)}G`, '#fde047', 16);
        setState((prev) => ({
          ...prev,
          gold: prev.gold + bonusGold,
          totalGoldEarned: prev.totalGoldEarned + bonusGold,
        }));
      } else if (skillId === 'crimson_meteor') {
        sfx.skill('meteor');
        spawnVfx('meteor', 465, 245, '#ef4444', 0.55);
        const dmg = curStats.atk * 5.0 * curStats.skillDmgMult;
        dealDamageToEnemy(dmg, true, '운석 ');
      } else if (skillId === 'lords_blessing') {
        sfx.skill('blessing');
        spawnVfx('blessing', 212, 245, '#34d399', 0.55);
        const healAmt = Math.floor(curStats.maxHp * 0.45);
        snapshotRef.current.heroHp = Math.min(curStats.maxHp, snapshotRef.current.heroHp + healAmt);
        spawnText(212, 205, `+${formatNum(healAmt)} HP`, '#4ade80', 17);
        setBuffTimers((prev) => ({ ...prev, blessing: 6 }));
        pushLog('✨ 영주의 축복 발동! 체력 회복 및 6초간 공격속도 +50%!');
      } else if (skillId === 'allied_frenzy') {
        sfx.skill('frenzy');
        spawnVfx('frenzy', 468, 242, '#c084fc', 0.6);
        snapshotRef.current.allyNpcs.forEach((a) => {
          a.attackAnim = 1;
        });
        const recruitedCount = NPCS.filter((n) => curState.npcs[n.id]?.recruited).length;
        const mult = 2.2 + recruitedCount * 0.95;
        const dmg = curStats.atk * mult * curStats.skillDmgMult;
        dealDamageToEnemy(dmg, true, `종족협공(${recruitedCount}명) `);
      }
    },
    [dealDamageToEnemy, pushLog, spawnText, spawnVfx]
  );

  // Hotkeys 1..4 for Skills
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') castSkill('golden_slash');
      else if (e.key === '2') castSkill('crimson_meteor');
      else if (e.key === '3') castSkill('lords_blessing');
      else if (e.key === '4') castSkill('allied_frenzy');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [castSkill]);

  // Main Game Loop (20 ticks/sec simulation, 5Hz React UI flush for zero-jank clicking)
  useEffect(() => {
    let lastTime = performance.now();
    let uiFlushAccum = 0;
    let pendingRentGold = 0;

    const interval = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.15, (now - lastTime) / 1000);
      lastTime = now;
      uiFlushAccum += dt;

      const curState = stateRef.current;
      const curStats = statsRef.current;
      const snap = snapshotRef.current;
      const foe = enemyRef.current;

      // 1. Accumulate Passive Building Rent Income
      if (curStats.totalRentPerSec > 0) {
        pendingRentGold += curStats.totalRentPerSec * dt;
      }

      // 2. Hero HP Regen
      snap.heroMaxHp = curStats.maxHp;
      snap.heroHp = Math.min(curStats.maxHp, snap.heroHp + curStats.hpRegen * dt);

      // 3. Auto-Skill Cast
      if (curState.autoSkill) {
        for (const s of SKILLS) {
          if (cooldownsRef.current[s.id] <= 0) {
            if (s.id === 'lords_blessing' && snap.heroHp > curStats.maxHp * 0.72) continue;
            castSkill(s.id);
            break;
          }
        }
      }

      // 4. Auto-Battle Attack Timers
      atkTimerRef.current += dt * curStats.atkSpeed;
      if (atkTimerRef.current >= 1) {
        atkTimerRef.current -= 1;
        snap.heroAttackAnim = 1;
        snap.allyNpcs.forEach((a) => {
          a.attackAnim = 1;
        });
        dealDamageToEnemy(curStats.atk, false);
      }

      // Enemy counter-attack
      enemyAtkTimerRef.current += dt * (foe.isBoss ? 0.75 : 0.55);
      if (enemyAtkTimerRef.current >= 1) {
        enemyAtkTimerRef.current -= 1;
        snap.enemyAttackAnim = 1;
        snap.heroHurtAnim = 1;
        const dmgTaken = Math.max(1, Math.floor(foe.atk - curStats.def * 0.45));
        snap.heroHp = Math.max(0, snap.heroHp - dmgTaken);
        spawnText(212, 212, `-${formatNum(dmgTaken)}`, '#fb7185', 14);

        if (snap.heroHp <= 0) {
          snap.heroHp = curStats.maxHp;
          if (foe.isBoss) {
            pushLog(`🛡️ 보스 [${foe.def.name}]에게 밀려 후퇴했습니다! 장비와 건물을 강화하고 다시 도전하세요.`);
            const resetFoe = createEnemy(curState.currentZone, 1);
            enemyRef.current = resetFoe;
            setState((prev) => ({ ...prev, stageInZone: 1 }));
          } else {
            foe.hp = foe.maxHp;
            pushLog('🛡️ 체력이 바닥나 마을에서 재정비했습니다!');
          }
        }
      }

      // 5. Update Canvas Animations, VFX & Floating Texts at 20Hz (rendered at 60fps)
      snap.heroAttackAnim = Math.max(0, snap.heroAttackAnim - dt * 5.2);
      snap.heroHurtAnim = Math.max(0, snap.heroHurtAnim - dt * 4.5);
      snap.enemyAttackAnim = Math.max(0, snap.enemyAttackAnim - dt * 4.8);
      snap.enemyHurtAnim = Math.max(0, snap.enemyHurtAnim - dt * 4.5);

      const recruitedAllies = NPCS.filter((n) => curState.npcs[n.id]?.recruited).slice(0, 3);
      snap.allyNpcs = recruitedAllies.map((n, i) => ({
        id: n.id,
        race: n.race,
        color: n.combatColor,
        name: n.name,
        attackAnim: Math.max(0, (snap.allyNpcs[i]?.attackAnim ?? 0) - dt * 5),
      }));

      snap.floatingTexts = snap.floatingTexts
        .map((ft) => ({ ...ft, y: ft.y + ft.vy * dt, life: ft.life - dt }))
        .filter((ft) => ft.life > 0);

      snap.vfx = snap.vfx
        .map((fx) => ({ ...fx, life: fx.life - dt }))
        .filter((fx) => fx.life > 0);

      // Sync battle metadata to canvas snapshot
      const activeFoe = enemyRef.current;
      snap.enemyName = activeFoe.def.name;
      snap.enemyType = activeFoe.def.type;
      snap.enemyColor = activeFoe.def.color;
      snap.enemyAccent = activeFoe.def.accent;
      snap.enemyIsBoss = activeFoe.isBoss;
      snap.enemyHp = activeFoe.hp;
      snap.enemyMaxHp = activeFoe.maxHp;
      snap.zoneId = curState.currentZone;
      snap.stageInZone = curState.stageInZone;
      snap.rankIndex = curStats.rankIndex;
      snap.blessingActive = buffTimersRef.current.blessing > 0;
      snap.goldRushActive = buffTimersRef.current.goldRush > 0;

      // 6. Flush batched React UI state every 200ms (5Hz)
      if (uiFlushAccum >= 0.2) {
        const flushDt = uiFlushAccum;
        uiFlushAccum = 0;

        if (pendingRentGold > 0) {
          const toAdd = pendingRentGold;
          pendingRentGold = 0;
          setState((prev) => ({
            ...prev,
            gold: prev.gold + toAdd,
            totalGoldEarned: prev.totalGoldEarned + toAdd,
          }));
        }

        setCooldowns((prev) => {
          let changed = false;
          const next = { ...prev };
          (Object.keys(next) as SkillId[]).forEach((k) => {
            if (next[k] > 0) {
              next[k] = Math.max(0, next[k] - flushDt);
              changed = true;
            }
          });
          return changed ? next : prev;
        });

        setBuffTimers((prev) => {
          if (prev.blessing <= 0 && prev.goldRush <= 0 && prev.frenzy <= 0) return prev;
          return {
            blessing: Math.max(0, prev.blessing - flushDt),
            goldRush: Math.max(0, prev.goldRush - flushDt),
            frenzy: Math.max(0, prev.frenzy - flushDt),
          };
        });

        setHud({
          heroHp: Math.floor(snap.heroHp),
          heroMaxHp: Math.floor(snap.heroMaxHp),
          enemyName: activeFoe.def.name,
          enemyHp: Math.floor(activeFoe.hp),
          enemyMaxHp: Math.floor(activeFoe.maxHp),
          enemyIsBoss: activeFoe.isBoss,
        });
      }

      // 7. Random Fantasy Visitor Event every ~45s
      eventTimerRef.current -= dt;
      if (eventTimerRef.current <= 0) {
        eventTimerRef.current = 48 + Math.random() * 20;
        const ev = FANTASY_EVENTS[Math.floor(Math.random() * FANTASY_EVENTS.length)];
        setActiveEvent(ev);
      }
    }, 50);

    return () => clearInterval(interval);
  }, [castSkill, createEnemy, dealDamageToEnemy, pushLog, spawnText]);

  // Actions
  const handleBegClick = () => {
    sfx.coin();
    const isLucky = Math.random() < 0.14;
    const gain = stats.clickGold * (isLucky ? 3 : 1);
    spawnText(190, 225, isLucky ? `🍀 +${formatNum(gain)}G!` : `+${formatNum(gain)}G`, '#facc15', isLucky ? 19 : 15);
    spawnVfx('coin', 200, 240, '#facc15', 0.45);
    setState((prev) => ({
      ...prev,
      gold: prev.gold + gain,
      totalGoldEarned: prev.totalGoldEarned + gain,
      clicks: prev.clicks + 1,
    }));
  };

  const handleChallengeBoss = () => {
    const bossEnemy = createEnemy(state.currentZone, 6);
    enemyRef.current = bossEnemy;
    setState((prev) => ({ ...prev, stageInZone: 6 }));
    pushLog(`⚔️ 구역 보스 [${bossEnemy.def.name}]에게 도전합니다!`);
  };

  const handleUpgradeBuilding = (id: BuildingId) => {
    const curLv = state.buildings[id].level;
    const cost = getBuildingCost(id, curLv);
    if (state.gold < cost) return;
    sfx.upgrade();
    const bDef = BUILDINGS.find((b) => b.id === id)!;
    setState((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      buildings: {
        ...prev.buildings,
        [id]: { ...prev.buildings[id], level: curLv + 1 },
      },
    }));
    pushLog(`🏰 [${bDef.name}] Lv.${curLv + 1} ${curLv === 0 ? '매입 완료!' : '증축 완료!'}`);
  };

  const handleAssignNpc = (npcId: string, targetBuilding: BuildingId | null) => {
    setState((prev) => {
      const nextBuildings = { ...prev.buildings };
      const nextNpcs = { ...prev.npcs };
      const prevBuilding = nextNpcs[npcId].assignedBuilding;

      // Remove from previous building
      if (prevBuilding) {
        nextBuildings[prevBuilding] = {
          ...nextBuildings[prevBuilding],
          assignedNpcIds: nextBuildings[prevBuilding].assignedNpcIds.filter((id) => id !== npcId),
        };
      }

      if (targetBuilding) {
        const unlockedSlots = getBuildingUnlockedSlots(targetBuilding, nextBuildings[targetBuilding].level);
        const currentList = [...nextBuildings[targetBuilding].assignedNpcIds];
        if (currentList.length >= unlockedSlots) {
          // Replace the last slot's NPC
          const displacedId = currentList.pop();
          if (displacedId) {
            nextNpcs[displacedId] = { ...nextNpcs[displacedId], assignedBuilding: null };
          }
        }
        currentList.push(npcId);
        nextBuildings[targetBuilding] = {
          ...nextBuildings[targetBuilding],
          assignedNpcIds: currentList,
        };
      }

      nextNpcs[npcId] = { ...nextNpcs[npcId], assignedBuilding: targetBuilding };
      return { ...prev, buildings: nextBuildings, npcs: nextNpcs };
    });
    sfx.upgrade();
  };

  const handleRecruitNpc = (npcId: string) => {
    const def = NPCS.find((n) => n.id === npcId)!;
    if (state.gold < def.recruitCost || state.npcs[npcId].recruited) return;
    sfx.bossVictory();
    setState((prev) => {
      const nextNpcs = {
        ...prev.npcs,
        [npcId]: { ...prev.npcs[npcId], recruited: true, level: 1 },
      };
      return { ...prev, gold: prev.gold - def.recruitCost, npcs: nextNpcs };
    });
    pushLog(`🤝 [${def.name}] (${def.title}) 영입 완료! 건물에 배치해 시너지를 발동하세요.`);
  };

  const handleUpgradeNpc = (npcId: string) => {
    const def = NPCS.find((n) => n.id === npcId)!;
    const lv = state.npcs[npcId].level;
    const cost = getNpcUpgradeCost(def.recruitCost, lv);
    if (state.gold < cost) return;
    sfx.upgrade();
    setState((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      npcs: {
        ...prev.npcs,
        [npcId]: { ...prev.npcs[npcId], level: lv + 1 },
      },
    }));
  };

  const handleUpgradeEquip = (slot: EquipSlot) => {
    const lv = state.equipment[slot];
    const cost = getEquipCost(slot, lv);
    if (state.gold < cost) return;
    sfx.upgrade();
    setState((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      equipment: { ...prev.equipment, [slot]: lv + 1 },
    }));
  };

  const handleSelectZone = (zoneId: number) => {
    if (zoneId > state.maxUnlockedZone) return;
    const newEnemy = createEnemy(zoneId, 1);
    enemyRef.current = newEnemy;
    setState((prev) => ({ ...prev, currentZone: zoneId, stageInZone: 1 }));
    pushLog(`🧭 [${ZONES[zoneId].name}] 구역으로 이동했습니다.`);
  };

  const handleEventChoice = (choiceIdx: 0 | 1) => {
    if (!activeEvent) return;
    const choice = activeEvent.choices[choiceIdx];
    sfx.bossVictory();

    if (choice.goldMult) {
      const bonus = Math.max(50, Math.floor((stats.totalRentPerSec + stats.clickGold) * choice.goldMult));
      setState((prev) => ({
        ...prev,
        gold: prev.gold + bonus,
        totalGoldEarned: prev.totalGoldEarned + bonus,
      }));
      pushLog(`🎉 [${activeEvent.title}] +${formatNum(bonus)}G 획득!`);
    }
    if (choice.healPct) {
      snapshotRef.current.heroHp = Math.min(
        stats.maxHp,
        snapshotRef.current.heroHp + stats.maxHp * choice.healPct
      );
    }
    if (choice.buffSeconds && choice.buffType) {
      setBuffTimers((prev) => ({
        ...prev,
        [choice.buffType!]: Math.max(prev[choice.buffType!], choice.buffSeconds!),
      }));
      pushLog(
        `🎉 [${activeEvent.title}] ${choice.buffType === 'goldRush' ? '황금 러시(수익 2배)' : '전투 광폭화'} ${choice.buffSeconds}초 발동!`
      );
    }
    setActiveEvent(null);
  };

  const handleReset = () => {
    if (!window.confirm('정말 모든 진행 데이터를 초기화하고 처음(거지)부터 다시 시작할까요?')) return;
    localStorage.removeItem(SAVE_KEY);
    const fresh = createInitialState();
    enemyRef.current = createEnemy(0, 1);
    snapshotRef.current.heroHp = 110;
    setState(fresh);
    setActiveEvent(null);
    setLogs(['새로운 여정이 시작되었습니다!']);
  };

  const currentRank = RANKS[stats.rankIndex];
  const currentZone = ZONES[state.currentZone];

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="top-header">
        <div className="brand-group">
          <div className="brand-crest">
            <Crown size={24} />
          </div>
          <div>
            <h1 className="brand-title font-fantasy">CROWN & COIN · 거지에서 판타지 건물주까지</h1>
            <span className="rank-pill">
              <Crown size={12} /> 작위: {currentRank.name}
            </span>
          </div>
        </div>

        <div className="resource-bar">
          <div className="res-chip">
            <Coins size={20} color="#facc15" />
            <div>
              <span className="res-label">보유 골드</span>
              <span className="res-val" style={{ color: '#fde047' }}>
                {formatNum(state.gold)} G
              </span>
            </div>
          </div>

          <div className="res-chip">
            <Building2 size={19} color="#34d399" />
            <div>
              <span className="res-label">초당 건물 월세</span>
              <span className="res-val" style={{ color: '#6ee7b7' }}>
                +{formatNum(stats.totalRentPerSec)} G/s
              </span>
            </div>
          </div>

          <div className="res-chip">
            <Swords size={19} color="#fb7185" />
            <div>
              <span className="res-label">영주 전투력(ATK)</span>
              <span className="res-val" style={{ color: '#fda4af' }}>
                {formatNum(stats.atk)}
              </span>
            </div>
          </div>
        </div>

        <div className="header-actions">
          <button
            className="icon-btn"
            onClick={() => setState((p) => ({ ...p, muted: !p.muted }))}
            title="효과음 켜기/끄기"
          >
            {state.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button className="icon-btn" onClick={handleReset} title="초기화">
            <RotateCcw size={15} /> 초기화
          </button>
        </div>
      </header>

      {/* Random Fantasy Visitor Event Banner */}
      {activeEvent && (
        <div className="event-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 260 }}>
            <NpcPortrait race={activeEvent.race} size={46} />
            <div>
              <div style={{ fontWeight: 900, fontSize: '0.92rem', color: '#ffe49c' }}>
                ✨ 돌발 방문객 · {activeEvent.title} ({activeEvent.npcName})
              </div>
              <div style={{ fontSize: '0.78rem', color: '#e2e8f0', marginTop: 2 }}>{activeEvent.desc}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {activeEvent.choices.map((c, idx) => (
              <button
                key={idx}
                className="btn-gold"
                onClick={() => handleEventChoice(idx as 0 | 1)}
              >
                {c.label} ({c.effectText})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Buff Pills */}
      {(buffTimers.blessing > 0 || buffTimers.goldRush > 0 || buffTimers.frenzy > 0) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {buffTimers.goldRush > 0 && (
            <span className="badge badge-gold">
              💰 황금 러시 (수익 2배) · {Math.ceil(buffTimers.goldRush)}초
            </span>
          )}
          {buffTimers.blessing > 0 && (
            <span className="badge badge-match">
              ✨ 영주의 축복 (공속+50%) · {Math.ceil(buffTimers.blessing)}초
            </span>
          )}
          {buffTimers.frenzy > 0 && (
            <span className="badge badge-synergy">
              🔥 전투 광폭화 (ATK+45%) · {Math.ceil(buffTimers.frenzy)}초
            </span>
          )}
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="main-grid">
        {/* LEFT: Animated Fantasy Battle Arena + Skills + Hustle */}
        <section className="battle-column">
          <div className="panel">
            <div className="canvas-wrap">
              <BattleCanvas snapshotRef={snapshotRef} />
              <div className="zone-overlay-top">
                <div className="zone-badge">
                  <div className="zone-title">
                    {currentZone.id + 1}구역 · {currentZone.name}
                  </div>
                  <div className="zone-sub">
                    {hud.enemyIsBoss ? '👑 구역 보스전 진행 중!' : `스테이지 ${state.stageInZone} / 5`}
                  </div>
                </div>

                <button
                  className="boss-btn"
                  disabled={hud.enemyIsBoss}
                  onClick={handleChallengeBoss}
                >
                  <ShieldAlert size={15} />
                  {hud.enemyIsBoss ? '보스 전투 중' : '보스 도전'}
                </button>
              </div>
            </div>

            {/* HP Bars */}
            <div className="hud-bars">
              <div className="bar-box">
                <div className="bar-label">
                  <span style={{ color: '#6ee7b7' }}>영주 ({currentRank.name})</span>
                  <span>
                    {formatNum(hud.heroHp)} / {formatNum(hud.heroMaxHp)}
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.heroHp / Math.max(1, hud.heroMaxHp)) * 100))}%`,
                      background: 'linear-gradient(90deg, #10b981, #34d399)',
                    }}
                  />
                </div>
              </div>

              <div className="bar-box">
                <div className="bar-label">
                  <span style={{ color: hud.enemyIsBoss ? '#fde047' : '#fda4af' }}>
                    {hud.enemyIsBoss ? `👑 ${hud.enemyName}` : hud.enemyName}
                  </span>
                  <span>
                    {formatNum(hud.enemyHp)} / {formatNum(hud.enemyMaxHp)}
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.enemyHp / Math.max(1, hud.enemyMaxHp)) * 100))}%`,
                      background: hud.enemyIsBoss
                        ? 'linear-gradient(90deg, #dc2626, #f59e0b)'
                        : 'linear-gradient(90deg, #e11d48, #fb7185)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Active Fantasy Skills (1~4) */}
            <div className="skills-grid">
              {SKILLS.map((s) => {
                const cd = cooldowns[s.id];
                const onCd = cd > 0;
                return (
                  <button
                    key={s.id}
                    className={`skill-btn ${onCd ? 'on-cd' : ''}`}
                    disabled={onCd}
                    onClick={() => castSkill(s.id)}
                    title={s.desc}
                  >
                    <span className="skill-hotkey">[{s.hotkey}]</span>
                    {s.id === 'golden_slash' && <Swords size={18} color={s.color} />}
                    {s.id === 'crimson_meteor' && <Flame size={18} color={s.color} />}
                    {s.id === 'lords_blessing' && <Sparkles size={18} color={s.color} />}
                    {s.id === 'allied_frenzy' && <Users size={18} color={s.color} />}
                    <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>{s.name}</span>
                    <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>{s.cooldown}초</span>
                    {onCd && <div className="skill-cd-overlay">{cd.toFixed(1)}s</div>}
                  </button>
                );
              })}
            </div>

            {/* Beg / Hustle Clicker + Auto-Skill Toggle */}
            <div className="hustle-row">
              <button className="hustle-btn" onClick={handleBegClick}>
                <HandCoins size={19} />
                {stats.rankIndex === 0 ? '거리 동냥 / 잡일하기' : '영지 특별 수금하기'} (+{formatNum(stats.clickGold)}G)
              </button>
              <button
                className={`auto-toggle ${state.autoSkill ? 'active' : ''}`}
                onClick={() => setState((p) => ({ ...p, autoSkill: !p.autoSkill }))}
              >
                <Zap size={15} /> 자동 스킬 {state.autoSkill ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Combat & Estate Log */}
            <div className="combat-log">
              {logs.map((line, i) => (
                <div key={i} style={{ opacity: i === 0 ? 1 : 0.72 }}>
                  • {line}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT: Management / Multi-Race NPC / RPG Panel */}
        <section className="panel">
          <div className="tabs-bar">
            <button
              className={`tab-btn ${activeTab === 'buildings' ? 'active' : ''}`}
              onClick={() => setActiveTab('buildings')}
            >
              <Building2 size={16} /> 건물 경영
            </button>
            <button
              className={`tab-btn ${activeTab === 'npcs' ? 'active' : ''}`}
              onClick={() => setActiveTab('npcs')}
            >
              <Users size={16} /> 종족 NPC
            </button>
            <button
              className={`tab-btn ${activeTab === 'rpg' ? 'active' : ''}`}
              onClick={() => setActiveTab('rpg')}
            >
              <Swords size={16} /> 장비 & 구역
            </button>
          </div>

          <div className="tab-content">
            {activeTab === 'buildings' && (
              <BuildingPanel
                state={state}
                stats={stats}
                onUpgradeBuilding={handleUpgradeBuilding}
                onAssignNpc={handleAssignNpc}
              />
            )}
            {activeTab === 'npcs' && (
              <NpcGuildPanel
                state={state}
                onRecruitNpc={handleRecruitNpc}
                onUpgradeNpc={handleUpgradeNpc}
              />
            )}
            {activeTab === 'rpg' && (
              <RpgUpgradePanel
                state={state}
                stats={stats}
                onUpgradeEquip={handleUpgradeEquip}
                onSelectZone={handleSelectZone}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default App;
