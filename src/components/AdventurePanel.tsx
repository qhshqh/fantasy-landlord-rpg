import React from 'react';
import { Lock } from 'lucide-react';
import { SKILLS, ZONES } from '../data/gameData';
import { CODEX_STEPS, difficultyName } from '../data/rpgData';
import { art } from '../data/townData';
import type { SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum } from '../utils/format';
import { isZoneUnlocked, lastStage } from '../utils/rpg';
import { GATE_BOXES, GATE_GEMS } from '../data/estateData';
import { GameIcon } from './GameIcon';

export const AdventurePanel: React.FC<{ state: SaveState; actions: GameActions; onFight: () => void }> = ({ state, actions, onFight }) => {
  return (
    <>
      <div className="card">
        <b className="card-title">
          {difficultyName(state.difficulty)} {state.currentZone + 1}구역 · 스테이지 {Math.min(lastStage(state.difficulty), state.stageInZone)} / {lastStage(state.difficulty)}
        </b>
        <div className="muted-sm">
          {ZONES.length}구역 보스까지 이기면 {difficultyName(state.difficulty + 1)} 1구역으로 이어집니다.
        </div>
      </div>

      <div className="card row-between">
        <GameIcon name="item-key" size={54} />
        <div className="grow">
          <b className="gold-text">균열 보스 던전</b>
          <div className="muted-sm">
            영웅 이상 장비 · 보석 {GATE_GEMS} · 전리품 상자 {GATE_BOXES}개. 열쇠는 이겼을 때만 사라집니다. (스카이 하버의 하역장·아레나에서 생산)
          </div>
        </div>
        <button
          className="btn-gold"
          disabled={state.consumables.gateKey < 1}
          onClick={() => {
            actions.startGateBattle();
            onFight();
          }}
        >
          입장
          <small>열쇠 {state.consumables.gateKey}</small>
        </button>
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
