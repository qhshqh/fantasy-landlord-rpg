import { useEffect, useState, type CSSProperties } from 'react';
import { DUNGEON_WAVES } from './data/dungeonData';
import { dungeonDef } from './utils/dungeon';
import {
  Building2,
  ChevronDown,
  Compass,
  Lock,
  PlayCircle,
  ScrollText,
  Swords,
  Settings,
  Trophy,
  X,
  Zap,
  Award,
} from 'lucide-react';
import { BUILDINGS, RANKS, SKILLS, ZONES } from './data/gameData';
import { CLASS_LEVELS, CLASS_TIER_MULT, CLASSES, CODEX_STEPS, difficultyName, QUESTS } from './data/rpgData';
import { art, skillIcon } from './data/townData';
import { clock, formatNum, getBuildingCost, hasMonthlyPass } from './utils/format';
import { claimableCount, goalValue, isContentUnlocked, isUpgrade, KILLS_PER_STAGE, knownSkill, lastStage, nextStage, trialReady, xpNeeded } from './utils/rpg';
import { useGame } from './useGame';
import { gameplayStart, gameplayStop, isWebPortal } from './platform/sdk';
import { toggleLang, useLang } from './i18n/lang';
import { useDomTranslate } from './i18n/domTranslate';
import { BoxButton, BoxPrizeCard, PotionButtons } from './components/GateBox';
import { AdventurePanel } from './components/AdventurePanel';
import { DungeonPanel } from './components/DungeonPanel';
import { WalletButton } from './components/WalletButton';
import { BattleCanvas } from './components/BattleCanvas';
import { GearPanel } from './components/GearPanel';
import { HeroPanel } from './components/HeroPanel';
import { GameIcon } from './components/GameIcon';
import { ItemDetail } from './components/ItemDetail';
import { NpcGuildPanel } from './components/NpcGuildPanel';
import { NpcPortrait } from './components/NpcPortrait';
import { QuestPanel } from './components/QuestPanel';
import { RankingModal } from './components/RankingModal';
import { RankModal } from './components/RankModal';
import { RelicPanel } from './components/RelicPanel';
import { SettingsModal } from './components/SettingsModal';
import { ShopPanel } from './components/ShopPanel';
import { TownMap } from './components/TownMap';
import { useSound } from './useSound';
import { TutorialOverlay } from './components/TutorialOverlay';
import { DAILY_GIFT, GROWTH_PASSES } from './data/shopData';
import { nextTutorial, type Tutorial, type TutorialPlace } from './data/tutorialData';
import { rankSteps } from './utils/rank';
import { goodsLeft, monthlyGemsReady, passClaims } from './utils/shop';

const TABS = [
  { id: 'quests', label: '퀘스트', icon: 'ui-quests' },
  { id: 'hero', label: '영웅', icon: 'ui-hero' },
  { id: 'gear', label: '장비', icon: 'ui-gear' },
  { id: 'npcs', label: '길드원', icon: 'ui-npcs' },
  { id: 'dungeon', label: '던전', icon: 'ui-dungeon' },
  { id: 'relics', label: '아티팩트', icon: 'ui-relics' },
  { id: 'shop', label: '상점', icon: 'ui-chest' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** What the battle view calls a fight outside the stages; dungeons go by their own name. */
const SPECIAL_TEXT = {
  raid: { sub: '건물 탈환 전투!', intro: '습격대장 등장' },
  gate: { sub: '균열 보스전!', intro: '균열 보스 등장' },
  trial: { sub: '승급 심사!', intro: '승급 심사 시작' },
  dungeon: { sub: '던전 전투!', intro: '던전 입장' },
};
const TUTORIAL_REST_MS = 12_000;

const percent = (value: number, max: number) => `${Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100))}%`;

export function App() {
  const lang = useLang();
  useDomTranslate(lang);
  const { state, stats, hud, cooldowns, buffTimers, logs, activeEvent, loot, offline, prize, slot, snapshotRef, actions } = useGame();
  const [activeTab, setActiveTab] = useState<TabId>('quests');
  const [view, setView] = useState<'battle' | 'town'>('battle');
  // Phones only: the menu slides up over the game and events wait behind a small icon.
  // On wide screens CSS keeps both visible.
  const [menuOpen, setMenuOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [seenTier, setSeenTier] = useState(state.classTier); // a higher tier than this is news to celebrate
  const [rankingOpen, setRankingOpen] = useState(false);
  const [rankOpen, setRankOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorial, setTutorial] = useState<Tutorial | null>(null);
  const [tutorialRest, setTutorialRest] = useState(false);
  useSound(state, view === 'town' ? 'town' : hud.enemyIsBoss ? 'boss' : 'battle');
  // One lesson at a time, never over another window or a special fight, with a breather in between
  if (!tutorial && !tutorialRest && !offline && !mapOpen && !rankingOpen && !rankOpen && !settingsOpen && !eventOpen && state.classTier <= seenTier && !hud.special) {
    const next = nextTutorial(state);
    // Menus open windows of their own: a guild member's page, a summon
    if (next && !document.querySelector('[aria-modal="true"]')) setTutorial(next);
  }
  useEffect(() => {
    if (!tutorialRest) return;
    const id = setTimeout(() => setTutorialRest(false), TUTORIAL_REST_MS);
    return () => clearTimeout(id);
  }, [tutorialRest]);
  const closeTutorial = () => {
    actions.finishTutorial(tutorial!.id);
    setTutorial(null);
    setTutorialRest(true);
  };
  const showPlace = (place: TutorialPlace) => {
    const game = place === 'battle' || place === 'town';
    if (game) setView(place);
    else setActiveTab(place);
    setMenuOpen(!game);
  };
  /** Special bosses are met in the battle view, whatever is open. */
  const watchFight = () => {
    setView('battle');
    setMenuOpen(false);
  };
  const openTab = (id: TabId) => {
    setMenuOpen(id !== activeTab || !menuOpen);
    setActiveTab(id);
  };

  const rank = RANKS[state.rank];
  const nextRank = RANKS[state.rank + 1];
  const steps = rankSteps(state, stats.atk);
  const rankPercent = nextRank ? Math.floor((steps.reduce((sum, step) => sum + step.ratio, 0) / steps.length) * 100) : 100;
  const zone = ZONES[state.currentZone];
  const dungeon = hud.run && dungeonDef(hud.run.id);
  const monthly = isWebPortal || hasMonthlyPass(state);
  const heroClass = state.heroClass ? CLASSES[state.heroClass] : null;
  const heroTitle = heroClass ? heroClass.tierNames[state.classTier] : rank.name;
  const weakKnown = (state.codex[hud.enemyKey] ?? 0) >= CODEX_STEPS[0];
  const quest = QUESTS[state.questIndex];
  const questDone = quest && goalValue(state, quest.goal) >= quest.target;
  const canPickClass = !state.heroClass && state.heroLevel >= CLASS_LEVELS[0];

  const shopClaimable = GROWTH_PASSES.flatMap((_, d) => passClaims(state, d)).length;

  const badges: Partial<Record<TabId, number>> = {
    quests: claimableCount(state),
    hero: state.statPoints + state.skillPoints + (canPickClass || trialReady(state) ? 1 : 0),
    gear: state.inventory.filter((i) => isUpgrade(state, i)).length,
    shop: shopClaimable + goodsLeft(state, DAILY_GIFT, Date.now()) + (monthlyGemsReady(state, Date.now()) ? 1 : 0),
  };

  const banner: Record<TabId, string> = {
    quests: art.zone(0),
    hero: state.heroClass ? art.classArt(state.heroClass, state.classTier) : art.zone(1),
    gear: art.zone(3),
    npcs: art.zone(2),
    dungeon: art.dungeon('ruins'),
    relics: art.zone(5),
    shop: art.zone(4),
  };

  const canBuild = BUILDINGS.some(
    (b) => isContentUnlocked(state, b.unlockZone) && state.gold >= getBuildingCost(b.id, state.buildings[b.id].level)
  );

  return (
    <div className="app-shell">
      <header className="top-header">
        <h1 className="brand-title font-fantasy">CROWN & COIN</h1>
        <button
          className="brand-group"
          onClick={() => setRankOpen(true)}
          aria-label={`${state.nickname}, 직위 ${rank.name}, ${nextRank ? `다음 직위까지 ${rankPercent}%` : '최고 직위'}`}
        >
          <GameIcon name={`rank-${state.rank}`} size={52} />
          <span className="rank-plate">
            <b>{state.nickname}</b>
            <small>{rank.name}</small>
            <span className="rank-track">
              <i style={{ width: `${rankPercent}%` }} />
            </span>
          </span>
        </button>

        <div className="resource-bar">
          <WalletButton state={state} rentPerSec={stats.totalRentPerSec} />
          <button className="res-chip gem" aria-label={`다이아 ${formatNum(state.gems)}, 상점 열기`} onClick={() => openTab('shop')}>
            <GameIcon name="ui-gem" size={34} />
            <div>
              <span className="res-label">다이아</span>
              <span className="res-val" style={{ color: '#9be8ff' }}>{formatNum(state.gems)}</span>
            </div>
          </button>
          <div className="res-chip power" role="group" aria-label={`전투력 ${formatNum(stats.atk)}`}>
            <GameIcon name="ui-power" size={34} />
            <div>
              <span className="res-label">전투력</span>
              <span className="res-val" style={{ color: '#fda4af' }}>{formatNum(stats.atk)}</span>
            </div>
          </div>
        </div>

        <div className="header-actions">
          <button
            className="icon-btn"
            data-no-i18n="true"
            onClick={toggleLang}
            aria-label={lang === 'en' ? 'Switch to Korean' : 'Switch to English'}
            title={lang === 'en' ? 'Switch to Korean' : 'Switch to English'}
            style={{ fontWeight: 800, fontSize: '0.75rem', padding: '0 8px' }}
          >
            {lang === 'en' ? 'EN' : '한'}
          </button>
          <button className="icon-btn rank-open" onClick={() => { gameplayStop(); setRankingOpen(true); }} aria-label="건물주 랭킹">
            <Trophy size={16} color="#facc15" /> <span className="wide-only">랭킹</span>
            {state.dispatch && state.dispatch.endsAt <= Date.now() && <span className="tab-dot">!</span>}
          </button>
          <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="설정">
            <Settings size={18} /> <span className="wide-only">설정</span>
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
                <BattleCanvas snapshotRef={snapshotRef} settings={state.settings} />
                <div className="zone-overlay-top">
                  <button className="zone-badge" aria-haspopup="dialog" onClick={() => setMapOpen(true)}>
                    <div className="zone-title">
                      {dungeon ? `${dungeon.name} ${hud.run!.floor}층` : `${difficultyName(state.difficulty)} ${zone.id + 1}구역 · ${zone.name}`} <ChevronDown size={14} />
                    </div>
                    <div className="zone-sub">
                      {hud.special
                        ? hud.run ? `전투 ${hud.run.wave} / ${DUNGEON_WAVES}${hud.enemyIsBoss ? ' · 던전 보스전!' : ''}` : SPECIAL_TEXT[hud.special].sub
                        : hud.enemyIsBoss
                        ? '구역 보스전!'
                        : `스테이지 ${state.stageInZone} / ${lastStage(state.difficulty)} · ${nextStage(state) === state.stageInZone ? '반복 사냥 중' : `처치 ${hud.stageKills} / ${KILLS_PER_STAGE}`}`}
                    </div>
                  </button>
                  {hud.special ? (
                    <button className="btn-outline leave-btn" onClick={actions.leaveFight}>
                      나가기
                    </button>
                  ) : (
                    <div className="boss-buttons">
                      {state.bossFailed && (
                        <button className="boss-btn" onClick={actions.retryBoss}>
                          <Swords size={15} /> 보스 재도전
                        </button>
                      )}
                      {trialReady(state) && (
                        <button className="boss-btn trial" onClick={actions.startTrial}>
                          <Award size={15} /> 승급 심사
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
                <div key={`${state.difficulty}-${zone.id}-${hud.enemyIsBoss}-${hud.special}-${hud.run?.floor}`} className={`zone-intro ${hud.enemyIsBoss ? 'boss' : ''}`} aria-hidden="true">
                  <small>{dungeon ? (hud.enemyIsBoss ? '던전 보스 등장' : '던전 입장') : hud.special ? SPECIAL_TEXT[hud.special].intro : hud.enemyIsBoss ? '구역 보스 등장' : `${difficultyName(state.difficulty)} · ${zone.id + 1}구역`}</small>
                  <b>{hud.enemyIsBoss ? hud.enemyName : dungeon ? `${dungeon.name} ${hud.run!.floor}층` : zone.name}</b>
                </div>
                <div className="buff-overlay">
                  {buffTimers.goldRush > 0 && <span className="badge badge-gold">{`수익 2배 ${clock(buffTimers.goldRush)}`}</span>}
                  {buffTimers.blessing > 0 && <span className="badge badge-match">{`각성 ${Math.ceil(buffTimers.blessing)}초`}</span>}
                  {buffTimers.elixir > 0 && <span className="badge badge-synergy">{`보스 피해 +50% ${clock(buffTimers.elixir)}`}</span>}
                  {buffTimers.food > 0 && <span className="badge badge-match">{`회복 2배 ${clock(buffTimers.food)}`}</span>}
                  {buffTimers.frenzy > 0 && <span className="badge badge-synergy">{`광폭화 ${clock(buffTimers.frenzy)}`}</span>}
                  {buffTimers.study > 0 && <span className="badge badge-match">{`경험치 2배 ${clock(buffTimers.study)}`}</span>}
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
                      className={`auto-toggle ${monthly && state.autoSkill ? 'active' : ''}`}
                      aria-pressed={monthly && state.autoSkill}
                      onClick={() => {
                        if (!monthly) {
                          actions.toggle('autoSkill');
                          setActiveTab('shop');
                          setMenuOpen(true);
                          return;
                        }
                        actions.toggle('autoSkill');
                      }}
                      title={monthly ? '자동 스킬 켜기/끄기' : '건물주 편의 정액권 보유 시 해금'}
                    >
                      {monthly ? <Zap size={15} /> : <Lock size={14} />}
                      자동 스킬{' '}
                      <span className="wide-only">
                        {!monthly ? '(정액권)' : state.autoSkill ? '켜짐' : '꺼짐'}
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
              {activeTab === 'hero' && <HeroPanel state={state} stats={stats} actions={actions} onFight={watchFight} />}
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
              {activeTab === 'dungeon' && <DungeonPanel state={state} actions={actions} onFight={watchFight} />}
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

      {rankOpen && <RankModal state={state} stats={stats} onClose={() => setRankOpen(false)} />}
      {settingsOpen && <SettingsModal state={state} stats={stats} actions={actions} onClose={() => setSettingsOpen(false)} />}

      {tutorial && !offline && (
        <TutorialOverlay
          key={tutorial.id}
          tutorial={tutorial}
          onPlace={showPlace}
          onDone={closeTutorial}
          onSkipAll={() => {
            actions.setSettings({ tutorial: false });
            closeTutorial();
          }}
        />
      )}

      {mapOpen && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setMapOpen(false)}>
          <div className="modal-box map-box" role="dialog" aria-modal="true" aria-label="모험" onKeyDown={(e) => e.key === 'Escape' && setMapOpen(false)}>
            <div className="row-between map-head">
              <h2>모험</h2>
              <button className="icon-btn" aria-label="모험 닫기" autoFocus onClick={() => setMapOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <AdventurePanel
              state={state}
              onSelectZone={(id) => {
                actions.selectZone(id);
                setMapOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {rankingOpen && (
        <RankingModal
          state={state}
          stats={stats}
          actions={actions}
          onClose={() => {
            setRankingOpen(false);
            gameplayStart();
          }}
        />
      )}

      {heroClass && state.classTier > seenTier && (
        <div className="modal-backdrop">
          <div className="modal-box promotion" role="dialog" aria-modal="true" aria-label={`${heroTitle} 승급`}>
            <img src={art.classArt(heroClass.id, state.classTier)} alt="" />
            <small>{`승급 심사 통과 · ${state.classTier + 1}단계`}</small>
            <h2 style={{ color: heroClass.color }}>{heroTitle}</h2>
            <p>
              {`직업 능력이 ${CLASS_TIER_MULT[seenTier]}배에서 ${CLASS_TIER_MULT[state.classTier]}배로 커졌습니다!`}
            </p>
            <button className="btn-gold" autoFocus onClick={() => setSeenTier(state.classTier)}>
              확인
            </button>
          </div>
        </div>
      )}

      {offline && (
        <div className="modal-backdrop">
          <div className="modal-box offline-box" role="dialog" aria-modal="true" aria-label="자리를 비운 동안의 보상">
            <h2>{`돌아오셨군요, ${state.nickname}님!`}</h2>
            <p>
              {`${Math.floor(offline.seconds / 3600) > 0 ? `${Math.floor(offline.seconds / 3600)}시간 ` : ''}${Math.floor((offline.seconds % 3600) / 60)}분 동안 ${zone.id + 1}구역 스테이지 ${Math.min(lastStage(state.difficulty), state.stageInZone)}에서 계속 사냥했습니다. (최대 8시간)`}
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
              <button className="btn-gold" autoFocus onClick={() => void actions.claimOfflineDouble()}>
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
