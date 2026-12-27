import { useState, type CSSProperties } from 'react';
import {
  Building2,
  Compass,
  Crown,
  Heart,
  Lock,
  PlayCircle,
  ScrollText,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { BUILDINGS, RANKS, SKILLS, ZONES } from './data/gameData';
import { CLASS_LEVELS, CLASSES, CODEX_STEPS, difficultyName, QUESTS } from './data/rpgData';
import { art, skillIcon } from './data/townData';
import { formatNum, getBuildingCost } from './utils/format';
import { claimableCount, classTier, goalValue, isContentUnlocked, isUpgrade, KILLS_PER_STAGE, knownSkill, lastStage, nextStage, xpNeeded } from './utils/rpg';
import { useGame } from './useGame';
import { BoxButton, BoxPrizeCard, PotionButtons } from './components/GateBox';
import { AdventurePanel } from './components/AdventurePanel';
import { BattleCanvas } from './components/BattleCanvas';
import { GearPanel } from './components/GearPanel';
import { HeroPanel } from './components/HeroPanel';
import { GameIcon } from './components/GameIcon';
import { ItemDetail } from './components/ItemDetail';
import { NpcGuildPanel } from './components/NpcGuildPanel';
import { NpcPortrait } from './components/NpcPortrait';
import { QuestPanel } from './components/QuestPanel';
import { RankingModal } from './components/RankingModal';
import { RelicPanel } from './components/RelicPanel';
import { ShopPanel } from './components/ShopPanel';
import { TownMap } from './components/TownMap';

const TABS = [
  { id: 'quests', label: '퀘스트', icon: 'ui-quests' },
  { id: 'hero', label: '영웅', icon: 'ui-hero' },
  { id: 'gear', label: '장비', icon: 'ui-gear' },
  { id: 'npcs', label: '길드원', icon: 'ui-npcs' },
  { id: 'adventure', label: '모험', icon: 'ui-adventure' },
  { id: 'relics', label: '아티팩트', icon: 'ui-relics' },
  { id: 'shop', label: '상점', icon: 'ui-chest' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const percent = (value: number, max: number) => `${Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100))}%`;

export function App() {
  const { state, stats, hud, cooldowns, buffTimers, logs, activeEvent, loot, offline, prize, slot, snapshotRef, actions } = useGame();
  const [activeTab, setActiveTab] = useState<TabId>('quests');
  const [view, setView] = useState<'battle' | 'town'>('battle');
  // Phones only: the menu slides up over the game and events wait behind a small icon.
  // On wide screens CSS keeps both visible.
  const [menuOpen, setMenuOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  /** Special bosses are met in the battle view, whatever is open. */
  const watchFight = () => {
    setView('battle');
    setMenuOpen(false);
  };
  const openTab = (id: TabId) => {
    setMenuOpen(id !== activeTab || !menuOpen);
    setActiveTab(id);
  };

  const rank = RANKS[stats.rankIndex];
  const zone = ZONES[state.currentZone];
  const heroClass = state.heroClass ? CLASSES[state.heroClass] : null;
  const heroTitle = heroClass ? heroClass.tierNames[classTier(state.heroLevel)] : rank.name;
  const weakKnown = (state.codex[hud.enemyKey] ?? 0) >= CODEX_STEPS[0];
  const quest = QUESTS[state.questIndex];
  const questDone = quest && goalValue(state, quest.goal) >= quest.target;
  const canPickClass = !state.heroClass && state.heroLevel >= CLASS_LEVELS[0];

  const shopClaimable =
    (state.shop.growthPass
      ? ZONES.filter((z) => (state.difficulty > 0 || state.bossesDefeated.includes(z.id)) && !state.shop.growthClaimed.includes(z.id)).length
      : 0);

  const badges: Partial<Record<TabId, number>> = {
    quests: claimableCount(state),
    hero: state.statPoints + state.skillPoints + (canPickClass ? 1 : 0),
    gear: state.inventory.filter((i) => isUpgrade(state, i)).length,
    shop: shopClaimable,
  };

  const banner: Record<TabId, string> = {
    quests: art.zone(0),
    hero: state.heroClass ? art.classArt(state.heroClass) : art.zone(1),
    gear: art.zone(3),
    npcs: art.zone(2),
    adventure: art.zone(state.currentZone),
    relics: art.zone(5),
    shop: art.zone(4),
  };

  const canBuild = BUILDINGS.some(
    (b) => isContentUnlocked(state, b.unlockZone) && state.gold >= getBuildingCost(b.id, state.buildings[b.id].level)
  );

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand-group">
          <div className="brand-crest">
            <Crown size={24} />
          </div>
          <div>
            <h1 className="brand-title font-fantasy">CROWN & COIN</h1>
            <span className="rank-pill">
              <Crown size={12} /> {rank.name}
            </span>
          </div>
        </div>

        <div className="resource-bar">
          <div className="res-chip">
            <GameIcon name="ui-gold" size={26} />
            <div>
              <span className="res-label">골드 (+{formatNum(stats.totalRentPerSec)}/초)</span>
              <span className="res-val" style={{ color: '#fde047' }}>{formatNum(state.gold)}</span>
            </div>
          </div>
          <div className="res-chip">
            <GameIcon name="ui-gem" size={26} />
            <div>
              <span className="res-label">보석</span>
              <span className="res-val" style={{ color: '#a5f3fc' }}>{formatNum(state.gems)}</span>
            </div>
          </div>
          <div className="res-chip wide-only">
            <Swords size={19} color="#fb7185" />
            <div>
              <span className="res-label">공격력</span>
              <span className="res-val" style={{ color: '#fda4af' }}>{formatNum(stats.atk)}</span>
            </div>
          </div>
          <div className="res-chip wide-only">
            <Heart size={19} color="#4ade80" />
            <div>
              <span className="res-label">최대 HP</span>
              <span className="res-val" style={{ color: '#86efac' }}>{formatNum(stats.maxHp)}</span>
            </div>
          </div>
        </div>

        <div className="header-actions">
          <button className="icon-btn" onClick={() => setRankingOpen(true)} aria-label="건물주 랭킹">
            <Trophy size={16} color="#facc15" /> <span className="wide-only">랭킹</span>
            {state.dispatch && state.dispatch.endsAt <= Date.now() && <span className="tab-dot">!</span>}
          </button>
          <button className="icon-btn" onClick={() => actions.toggle('muted')} aria-label={state.muted ? '효과음 켜기' : '효과음 끄기'}>
            {state.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      </header>

      <div className="main-grid">
        <section className="battle-column">
          <div className="panel">
            <div className="view-switch">
              <button className={view === 'battle' ? 'active' : ''} aria-pressed={view === 'battle'} onClick={() => setView('battle')}>
                <Swords size={17} /> 전투
              </button>
              <button className={view === 'town' ? 'active' : ''} aria-pressed={view === 'town'} onClick={() => setView('town')}>
                <Building2 size={17} /> 내 타운
                {state.raid ? <span className="tab-dot raid-dot">습격!</span> : view === 'battle' && canBuild && <span className="tab-dot">▲</span>}
              </button>
            </div>
            {view === 'town' && <TownMap state={state} stats={stats} actions={actions} slot={slot} onFight={watchFight} />}
            {view === 'battle' && (
              <div className="canvas-wrap">
                <BattleCanvas snapshotRef={snapshotRef} />
                <div className="zone-overlay-top">
                  <div className="zone-badge">
                    <div className="zone-title">
                      {difficultyName(state.difficulty)} {zone.id + 1}구역 · {zone.name}
                    </div>
                    <div className="zone-sub">
                      {hud.special
                        ? hud.special === 'raid' ? '건물 탈환 전투!' : '균열 보스전!'
                        : hud.enemyIsBoss
                        ? '구역 보스전!'
                        : `스테이지 ${state.stageInZone} / ${lastStage(state.difficulty)} · ${nextStage(state) === state.stageInZone ? '반복 사냥 중' : `처치 ${hud.stageKills} / ${KILLS_PER_STAGE}`}`}
                    </div>
                  </div>
                  {!hud.special && (
                    <div className="boss-buttons">
                      {state.bossFailed && (
                        <button className="boss-btn" onClick={actions.retryBoss}>
                          <Swords size={15} /> 보스 재도전
                        </button>
                      )}
                      {state.raid && (
                        <button className="boss-btn" onClick={actions.startRaidBattle}>
                          <Swords size={15} /> 습격! 건물 탈환
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {/* A fresh key replays the entrance for every new zone, difficulty and boss */}
                <div key={`${state.difficulty}-${zone.id}-${hud.enemyIsBoss}-${hud.special}`} className={`zone-intro ${hud.enemyIsBoss ? 'boss' : ''}`} aria-hidden="true">
                  <small>{hud.special ? (hud.special === 'raid' ? '습격대장 등장' : '균열 보스 등장') : hud.enemyIsBoss ? '구역 보스 등장' : `${difficultyName(state.difficulty)} · ${zone.id + 1}구역`}</small>
                  <b>{hud.enemyIsBoss ? hud.enemyName : zone.name}</b>
                </div>
                <div className="buff-overlay">
                  {buffTimers.goldRush > 0 && <span className="badge badge-gold">수익 2배 {Math.ceil(buffTimers.goldRush)}초</span>}
                  {buffTimers.blessing > 0 && <span className="badge badge-match">각성 {Math.ceil(buffTimers.blessing)}초</span>}
                  {buffTimers.elixir > 0 && <span className="badge badge-synergy">보스 피해 +50% {Math.ceil(buffTimers.elixir)}초</span>}
                  {buffTimers.food > 0 && <span className="badge badge-match">회복 2배 {Math.ceil(buffTimers.food)}초</span>}
                  {buffTimers.frenzy > 0 && <span className="badge badge-synergy">광폭화 {Math.ceil(buffTimers.frenzy)}초</span>}
                </div>
                <PotionButtons state={state} actions={actions} />
                <BoxPrizeCard state={state} prize={prize} actions={actions} />
              </div>
            )}

            <div className="hud-bars">
              <div className="bar-box">
                <div className="bar-label">
                  <span style={{ color: '#6ee7b7' }}>
                    Lv.{state.heroLevel} {heroTitle}
                  </span>
                </div>
                <div className="bar-track hp-track">
                  <b>
                    {formatNum(hud.heroHp)} / {formatNum(stats.maxHp)}
                  </b>
                  <div className="bar-fill" style={{ width: percent(hud.heroHp, stats.maxHp), background: 'linear-gradient(180deg, #6ff0a8, #12a35e 60%, #0c7f49)' }} />
                </div>
                <div className="bar-track xp-track" title="경험치">
                  <div className="bar-fill" style={{ width: percent(state.heroXp, xpNeeded(state.heroLevel)), background: '#818cf8' }} />
                </div>
              </div>

              <div className="bar-box">
                <div className="bar-label">
                  <span style={{ color: hud.enemyIsBoss || hud.enemyIsElite ? '#fde047' : '#fda4af' }}>
                    {hud.enemyIsBoss ? '보스 · ' : hud.enemyIsElite ? '정예 · ' : ''}
                    {hud.enemyName}
                  </span>
                  <span className="weak-hint">약점 {weakKnown ? SKILLS.find((s) => s.id === hud.enemyWeak)?.name : '???'}</span>
                </div>
                <div className="bar-track hp-track">
                  <b>
                    {formatNum(hud.enemyHp)} / {formatNum(hud.enemyMaxHp)}
                  </b>
                  <div
                    className="bar-fill"
                    style={{
                      width: percent(hud.enemyHp, hud.enemyMaxHp),
                      background: hud.enemyIsBoss ? 'linear-gradient(180deg, #ffc36b, #e2571c 60%, #a62a12)' : 'linear-gradient(180deg, #ff9a9a, #d92b45 60%, #a01630)',
                    }}
                  />
                </div>
              </div>
            </div>

            {view === 'battle' && (
              <>
                <div className="skills-grid">
                  {SKILLS.map((s) => {
                    const cd = cooldowns[s.id];
                    const known = knownSkill(state, s.id);
                    const isUlt = s.id === 'class_ultimate';
                    return (
                      <button
                        key={s.id}
                        className={`skill-btn ${cd > 0 ? 'on-cd' : ''} ${weakKnown && hud.enemyWeak === s.id ? 'weak' : ''}`}
                        disabled={cd > 0 || !known}
                        onClick={() => actions.castSkill(s.id)}
                        title={isUlt && heroClass ? heroClass.ultDesc : s.desc}
                      >
                        <span className="skill-hotkey">{s.hotkey}</span>
                        <span className="skill-art">
                          <GameIcon name={skillIcon(s.id, state.heroClass)} size={52} />
                          {cd > 0 && (
                            <span className="skill-cd" style={{ '--left': cd / (s.cooldown * stats.cooldownMult) } as CSSProperties}>
                              {cd < 1 ? cd.toFixed(1) : Math.ceil(cd)}
                            </span>
                          )}
                        </span>
                        <span className="skill-name">{isUlt && heroClass ? heroClass.ultName : s.name}</span>
                        <span className="skill-sub">{known ? `Lv.${state.skillLevels[s.id]}` : `Lv.${CLASS_LEVELS[0]} 전직`}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="controls">
                  <div className="hustle-row">
                    <button
                      className={`auto-toggle ${state.shop.monthlyPass && state.autoSkill ? 'active' : ''}`}
                      aria-pressed={state.shop.monthlyPass && state.autoSkill}
                      onClick={() => {
                        if (!state.shop.monthlyPass) {
                          actions.toggle('autoSkill');
                          setActiveTab('shop');
                          setMenuOpen(true);
                          return;
                        }
                        actions.toggle('autoSkill');
                      }}
                      title={state.shop.monthlyPass ? '자동 스킬 켜기/끄기' : '건물주 편의 정액권 보유 시 해금'}
                    >
                      {state.shop.monthlyPass ? <Zap size={15} /> : <Lock size={14} />}
                      자동 스킬{' '}
                      <span className="wide-only">
                        {!state.shop.monthlyPass ? '(정액권)' : state.autoSkill ? '켜짐' : '꺼짐'}
                      </span>
                    </button>
                    <BoxButton state={state} actions={actions} />
                    <button className={`auto-toggle ${state.autoAdvance ? 'active' : ''}`} aria-pressed={state.autoAdvance} onClick={() => actions.toggle('autoAdvance')}>
                      <Compass size={15} /> 자동 진행 <span className="wide-only">{state.autoAdvance ? '켜짐' : '꺼짐'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {quest && (
              <button
                className="quest-strip"
                onClick={() => {
                  if (questDone) return actions.claimQuest();
                  setActiveTab('quests');
                  setMenuOpen(true);
                }}
              >
                <ScrollText size={15} />
                <span>
                  <b>{quest.title}</b> · {quest.goalText}
                </span>
                <b>
                  {questDone
                    ? '완료! 보상 받기'
                    : `${formatNum(goalValue(state, quest.goal))} / ${formatNum(quest.target)}`}
                </b>
              </button>
            )}

            <div className="combat-log" role="log">
              {logs.map((line, i) => (
                <div key={line.id} style={{ opacity: i === 0 ? 1 : 0.72 }}>
                  {line.text}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={`panel side ${menuOpen ? 'open' : ''}`}>
          <nav className="tabs-bar">
            {TABS.map(({ id, label, icon }) => (
              <button key={id} className={`tab-btn ${activeTab === id ? 'active' : ''}`} aria-current={activeTab === id} onClick={() => openTab(id)}>
                <GameIcon name={icon} size={28} /> {label}
                {(badges[id] ?? 0) > 0 && <span className="tab-dot">{Math.min(99, badges[id]!)}</span>}
              </button>
            ))}
          </nav>
          <div className="side-body" style={{ '--banner': `url(${banner[activeTab]})` } as CSSProperties}>
            <div className="side-head">
              <GameIcon name={TABS.find((t) => t.id === activeTab)!.icon} size={38} />
              <b>{TABS.find((t) => t.id === activeTab)!.label}</b>
              <button className="icon-btn" aria-label="메뉴 닫기" onClick={() => setMenuOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="tab-content" key={activeTab}>
              {activeTab === 'quests' && <QuestPanel state={state} actions={actions} />}
              {activeTab === 'hero' && <HeroPanel state={state} stats={stats} actions={actions} />}
              {activeTab === 'gear' && <GearPanel state={state} actions={actions} />}
              {activeTab === 'npcs' && (
                <NpcGuildPanel
                  state={state}
                  onRecruitNpc={actions.recruitNpc}
                  onUpgradeNpc={actions.upgradeNpc}
                  onToggleParty={actions.toggleParty}
                  onAutoParty={actions.autoParty}
                  onAssignNpc={actions.assignNpc}
                />
              )}
              {activeTab === 'adventure' && <AdventurePanel state={state} actions={actions} onFight={watchFight} />}
              {activeTab === 'relics' && <RelicPanel state={state} actions={actions} />}
              {activeTab === 'shop' && <ShopPanel state={state} stats={stats} actions={actions} />}
            </div>
          </div>
        </section>
      </div>

      {activeEvent && !eventOpen && (
        <button className="event-chip" aria-label={`손님이 찾아왔습니다: ${activeEvent.title}`} onClick={() => setEventOpen(true)}>
          <NpcPortrait race={activeEvent.race} size={50} />
          <span className="tab-dot">!</span>
        </button>
      )}

      <div className="toast-stack">
        {loot && (
          <div className="card loot-toast" role="status">
            <ItemDetail item={loot} compare={state.equipped[loot.slot]} heroClass={state.heroClass} />
            <div className="btn-group">
              {state.inventory.some((i) => i.id === loot.id) && (
                <button
                  className="btn-gold"
                  onClick={() => {
                    actions.equip(loot.id);
                    actions.closeLoot();
                  }}
                >
                  바로 착용
                </button>
              )}
              <button className="btn-outline" onClick={actions.closeLoot}>
                닫기
              </button>
            </div>
          </div>
        )}
        {activeEvent && !loot && (
          <div className={`event-banner ${eventOpen ? 'open' : ''}`}>
            <div className="item-detail">
              <NpcPortrait race={activeEvent.race} size={46} />
              <div>
                <b className="gold-text">
                  {activeEvent.title} · {activeEvent.npcName}
                </b>
                <div className="event-desc">{activeEvent.desc}</div>
              </div>
            </div>
            <div className="btn-group">
              {activeEvent.choices.map((c, idx) => (
                <button
                  key={c.label}
                  className="btn-gold"
                  onClick={() => {
                    actions.chooseEvent(idx as 0 | 1);
                    setEventOpen(false);
                  }}
                >
                  {c.label} ({c.effectText})
                </button>
              ))}
              <button className="btn-outline later" onClick={() => setEventOpen(false)}>
                나중에
              </button>
            </div>
          </div>
        )}
      </div>

      {rankingOpen && (
        <RankingModal
          state={state}
          stats={stats}
          actions={actions}
          onClose={() => setRankingOpen(false)}
        />
      )}

      {offline && (
        <div className="modal-backdrop">
          <div className="modal-box offline-box" role="dialog" aria-modal="true" aria-label="자리를 비운 동안의 보상">
            <h2>돌아오셨군요, {rank.name}님!</h2>
            <p>
              {Math.floor(offline.seconds / 3600) > 0 && `${Math.floor(offline.seconds / 3600)}시간 `}
              {Math.floor((offline.seconds % 3600) / 60)}분 동안 {zone.id + 1}구역 스테이지 {Math.min(lastStage(state.difficulty), state.stageInZone)}에서 계속 사냥했습니다. (최대 8시간)
            </p>
            {state.raid && <p className="raid-note">⚔️ 그사이 [{BUILDINGS.find((b) => b.id === state.raid!.buildingId)!.name}]이(가) 습격당했습니다! 타운에서 탈환하면 큰 보상을 받습니다.</p>}
            <div className="offline-gains">
              <b style={{ color: '#fde047' }}>+{formatNum(offline.gold)} G</b>
              <b style={{ color: '#a5b4fc' }}>+{formatNum(offline.xp)} 경험치</b>
            </div>
            <div className="btn-group" style={{ justifyContent: 'center' }}>
              <button className="btn-outline" onClick={actions.closeOffline}>
                그냥 받기
              </button>
              <button className="btn-gold" autoFocus onClick={actions.claimOfflineDouble}>
                <PlayCircle size={15} /> {state.shop.adFree ? '패스 즉시 2배 받기' : '광고 보고 2배 받기'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
