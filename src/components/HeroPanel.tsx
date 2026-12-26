import React from 'react';
import { Lock, RotateCcw } from 'lucide-react';
import { SKILLS } from '../data/gameData';
import {
  CLASS_CHANGE_GEMS,
  CLASS_LEVELS,
  CLASSES,
  HERO_STATS,
  MAX_SKILL_LEVEL,
  SKILL_DMG_PER_LEVEL,
  STAT_RESET_GEMS,
} from '../data/rpgData';
import { art, skillIcon } from '../data/townData';
import type { ClassId, DerivedStats, HeroStat, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum } from '../utils/format';
import { classTier, gearLook, knownSkill, xpNeeded } from '../utils/rpg';
import { GameIcon } from './GameIcon';
import { HeroFigure } from './HeroFigure';

interface Props {
  state: SaveState;
  stats: DerivedStats;
  actions: GameActions;
}

export const HeroPanel: React.FC<Props> = ({ state, stats, actions }) => {
  const heroClass = state.heroClass ? CLASSES[state.heroClass] : null;
  const canChoose = state.heroLevel >= CLASS_LEVELS[0];
  const nextTier = CLASS_LEVELS.find((l) => state.heroLevel < l);
  const need = xpNeeded(state.heroLevel);

  const sheet: [string, string, string][] = [
    ['공격력', formatNum(stats.atk), '#fbbf24'],
    ['최대 HP', formatNum(stats.maxHp), '#4ade80'],
    ['HP 회복', `${formatNum(stats.hpRegen)}/초`, '#34d399'],
    ['치명타율', `${stats.critRate.toFixed(1)}%`, '#f472b6'],
    ['치명타 피해', `${stats.critDmg.toFixed(0)}%`, '#fb7185'],
    ['공격속도', `${stats.atkSpeed.toFixed(2)}/초`, '#38bdf8'],
    ['스킬 피해', `${Math.round(stats.skillDmgMult * 100)}%`, '#c084fc'],
    ['보스 피해', `${Math.round(stats.bossDmgMult * 100)}%`, '#f87171'],
    ['골드 획득', `${Math.round(stats.goldGainMult * 100)}%`, '#facc15'],
    ['경험치', `${Math.round(stats.xpMult * 100)}%`, '#a5b4fc'],
    ['장비 드롭', `${Math.round(stats.dropMult * 100)}%`, '#fdba74'],
  ];

  return (
    <>
      <div className="card hero-card">
        <HeroFigure className="hero-portrait" heroClass={state.heroClass} gear={gearLook(state.equipped)} />
        <div className="row-between">
          <b className="gold-text">
            Lv.{state.heroLevel} {heroClass ? heroClass.tierNames[classTier(state.heroLevel)] : '모험가'}
          </b>
          <span className="muted-sm">
            경험치 {formatNum(state.heroXp)} / {formatNum(need)}
          </span>
        </div>
        <div className="bar-track" style={{ margin: '7px 0 10px' }}>
          <div className="bar-fill" style={{ width: `${(state.heroXp / need) * 100}%`, background: 'linear-gradient(90deg,#6366f1,#a5b4fc)' }} />
        </div>
        <div className="stat-sheet">
          {sheet.map(([label, value, color]) => (
            <div key={label}>
              <span>{label}</span>
              <b style={{ color }}>{value}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="section-title">
        <span>
          능력치 <span className="badge badge-gold">남은 점수 {state.statPoints}</span>
        </span>
        <button className="btn-outline" disabled={state.gems < STAT_RESET_GEMS} onClick={actions.resetStats}>
          <RotateCcw size={12} /> 초기화 <GameIcon name="ui-gem" size={15} /> {STAT_RESET_GEMS}
        </button>
      </div>
      <div className="card list-rows">
        {(Object.keys(HERO_STATS) as HeroStat[]).map((key) => {
          const def = HERO_STATS[key];
          return (
            <div key={key} className="row-between">
              <div>
                <b style={{ color: def.color }}>{def.name}</b> <b>{state.heroStats[key]}</b>
                <div className="muted-sm">1점당 {def.desc}</div>
              </div>
              <div className="btn-group">
                {[1, 10].map((n) => (
                  <button key={n} className="btn-gold" disabled={state.statPoints < 1} aria-label={`${def.name} ${n} 올리기`} onClick={() => actions.addStat(key, n)}>
                    +{n}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="section-title">
        <span>
          직업 <span className="muted-sm">직업 능력은 승급하면 1.8배, 2.6배로 커집니다</span>
        </span>
        <span className="muted-sm">
          {nextTier ? `Lv.${nextTier}에 ${heroClass ? '승급' : '전직'}` : '최고 단계 달성'}
        </span>
      </div>
      <div className="two-col">
        {(Object.keys(CLASSES) as ClassId[]).map((id) => {
          const c = CLASSES[id];
          const current = state.heroClass === id;
          const price = state.heroClass ? CLASS_CHANGE_GEMS : 0;
          return (
            <div key={id} className={`card class-card ${canChoose ? '' : 'locked'}`} style={current ? { borderColor: c.color } : undefined}>
              <div className="class-art">
                <img src={art.classArt(id)} alt="" loading="lazy" />
                <b style={{ color: c.color }}>{c.tierNames[0]}</b>
              </div>
              <div className="muted-sm">승급: {c.tierNames.slice(1).join(' → ')}</div>
              <div className="muted-sm">{c.desc}</div>
              <div className="ult-line">
                <b>궁극기 · {c.ultName}</b>
                <br />
                {c.ultDesc}
              </div>
              {current ? (
                <span className="badge badge-match">현재 직업</span>
              ) : (
                <button className="btn-gold" disabled={!canChoose || state.gems < price} onClick={() => actions.chooseClass(id)}>
                  {!canChoose ? (
                    <>
                      <Lock size={12} /> Lv.{CLASS_LEVELS[0]} 필요
                    </>
                  ) : price ? (
                    <>
                      전직 변경 <GameIcon name="ui-gem" size={16} /> {price}
                    </>
                  ) : (
                    '이 길을 걷는다'
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="section-title">
        <span>
          스킬 <span className="badge badge-gold">남은 점수 {state.skillPoints}</span>
        </span>
      </div>
      <div className="card list-rows">
        {SKILLS.map((k) => {
          const lv = state.skillLevels[k.id];
          const known = knownSkill(state, k.id);
          const isUlt = k.id === 'class_ultimate';
          return (
            <div key={k.id} className="row-between" style={{ opacity: known ? 1 : 0.5 }}>
              <GameIcon name={skillIcon(k.id, state.heroClass)} size={46} />
              <div className="grow">
                <b style={{ color: k.color }}>{isUlt && heroClass ? heroClass.ultName : k.name}</b>{' '}
                <span className="badge badge-gold">Lv.{lv}</span>
                <div className="muted-sm">
                  {isUlt && heroClass ? heroClass.ultDesc : k.desc}
                  {k.id === 'lords_blessing'
                    ? ' · 레벨당 회복 +1%, 지속 +0.2초'
                    : ` · 레벨당 피해 +${SKILL_DMG_PER_LEVEL * 100}%`}
                </div>
              </div>
              <div className="btn-group">
                {lv >= MAX_SKILL_LEVEL ? (
                  <span className="badge badge-gold">최대</span>
                ) : (
                  [...new Set([1, Math.min(5, MAX_SKILL_LEVEL - lv)])].map((n) => (
                    <button key={n} className="btn-gold" disabled={!known || state.skillPoints < n} aria-label={`${k.name} ${n} 올리기`} onClick={() => actions.addSkill(k.id, n)}>
                      +{n}
                    </button>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
