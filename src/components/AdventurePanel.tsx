import React from 'react';
import { ChevronsDown, ChevronsUp, Lock, RotateCcw } from 'lucide-react';
import { SKILLS, ZONES } from '../data/gameData';
import { CODEX_STEPS, difficultyName } from '../data/rpgData';
import { art } from '../data/townData';
import type { SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum } from '../utils/format';
import { isZoneUnlocked } from '../utils/rpg';

export const AdventurePanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const cleared = state.bossesDefeated.includes(ZONES.length - 1);
  return (
    <>
      <div className="card row-between">
        <div>
          <b className="gold-text">난이도: {difficultyName(state.difficulty)}</b>
          <div className="muted-sm">
            {cleared
              ? '적이 훨씬 강해지지만 골드·경험치·장비도 몇 단계 위입니다. 레벨·장비·건물은 그대로 가져갑니다.'
              : `${ZONES[ZONES.length - 1].boss.name}을(를) 쓰러뜨리면 다음 난이도가 열립니다.`}
          </div>
        </div>
        <div className="btn-group">
          {state.difficulty > 0 && (
            <button
              className="btn-outline"
              onClick={() => {
                if (cleared || window.confirm('이 난이도에서 열어 둔 구역은 다시 처음부터 열어야 합니다. 돌아갈까요?')) actions.changeDifficulty(-1);
              }}
            >
              <ChevronsDown size={13} /> {difficultyName(state.difficulty - 1)}
            </button>
          )}
          <button className="btn-gold" disabled={!cleared} onClick={() => actions.changeDifficulty(1)}>
            <ChevronsUp size={13} /> {difficultyName(state.difficulty + 1)} 도전
          </button>
        </div>
      </div>

      {ZONES.map((z) => {
        const unlocked = isZoneUnlocked(state, z.id);
        const active = z.id === state.currentZone;
        return (
          <div key={z.id} className={`card ${unlocked ? '' : 'locked'}`} style={active ? { borderColor: 'var(--gold)' } : undefined}>
            <div className="row-between">
              <div>
                <b className={active ? 'gold-text' : ''}>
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
      <button className="btn-outline reset-btn" onClick={actions.reset}>
        <RotateCcw size={14} /> 처음부터 다시 시작
      </button>
    </>
  );
};
