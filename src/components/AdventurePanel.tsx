import React from 'react';
import { Lock } from 'lucide-react';
import { SKILLS, ZONES } from '../data/gameData';
import { CODEX_STEPS, difficultyName } from '../data/rpgData';
import { art } from '../data/townData';
import type { SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum } from '../utils/format';
import { isZoneUnlocked, lastStage, openDifficulties } from '../utils/rpg';

export const AdventurePanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const open = openDifficulties(state);
  return (
    <>
      <div className="card">
        <b className="card-title">난이도 · {difficultyName(state.difficulty)}</b>
        <div className="muted-sm">
          구역마다 스테이지 {lastStage(state.difficulty)}개. {ZONES.length}구역 보스까지 이기면 자동으로 {difficultyName(state.difficulty + 1)} 1구역이 시작됩니다.
        </div>
        {open.length > 1 && (
          <div className="btn-group difficulty-row">
            {open.map((d) => (
              <button key={d} className="btn-outline" aria-pressed={d === state.difficulty} onClick={() => actions.changeDifficulty(d)}>
                {difficultyName(d)}
              </button>
            ))}
          </div>
        )}
      </div>

      {ZONES.map((z) => {
        const unlocked = isZoneUnlocked(state, z.id);
        const active = z.id === state.currentZone;
        return (
          <div key={z.id} className={`card zone-card ${unlocked ? '' : 'locked'} ${active ? 'active' : ''}`}>
            <div className="zone-art row-between" style={{ backgroundImage: `url(${art.zone(z.id)})` }}>
              <div>
                <b>
                  {z.id + 1}. {z.name}
                </b>{' '}
                {state.bossesDefeated.includes(z.id) && <span className="badge badge-match">정복</span>}
                <div className="muted-sm">{z.subtitle}</div>
              </div>
              {active ? (
                <span className="badge badge-gold">탐험 중</span>
              ) : (
                <button className="btn-gold" disabled={!unlocked} onClick={() => actions.selectZone(z.id)}>
                  {unlocked ? '이동' : <Lock size={13} />}
                </button>
              )}
            </div>
            <div className="codex-row">
              {[...z.monsters, z.boss].map((m) => {
                const kills = state.codex[m.name] ?? 0;
                const step = CODEX_STEPS.filter((s) => kills >= s).length;
                const next = CODEX_STEPS[step];
                return (
                  <div key={m.name} className={`codex-cell ${kills ? '' : 'unknown'}`} style={{ borderColor: `${m.color}88` }}>
                    <img src={art.monster(m.name)} alt="" loading="lazy" />
                    <b style={{ color: kills ? m.accent : undefined }}>
                      {m.isBoss ? '👑 ' : ''}
                      {kills ? m.name : '???'}
                    </b>
                    <span>
                      {'★'.repeat(step)}
                      {'☆'.repeat(CODEX_STEPS.length - step)} {formatNum(kills)}
                      {next ? `/${next}` : ''}
                    </span>
                    <span>약점: {step > 0 ? SKILLS.find((s) => s.id === m.weak)?.name : `${CODEX_STEPS[0]}마리 처치 시 공개`}</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="muted-sm">몬스터 도감 ★ 하나마다 공격력 +0.5%, 골드 +1%. 약점 스킬로 때리면 피해 1.5배!</div>
    </>
  );
};
