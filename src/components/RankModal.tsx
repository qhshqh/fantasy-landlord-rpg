import { Check, X } from 'lucide-react';
import { RANKS } from '../data/gameData';
import type { DerivedStats, SaveState } from '../types/game';
import { plainNum, rankSteps } from '../utils/rank';
import { stageLabel } from '../utils/rpg';
import { GameIcon } from './GameIcon';

interface Props {
  state: SaveState;
  stats: DerivedStats;
  onClose: () => void;
}

export const RankModal = ({ state, stats, onClose }: Props) => {
  const steps = rankSteps(state, stats.atk);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box ranks" role="dialog" aria-modal="true" aria-label="직위" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2>직위</h2>
          <button className="icon-btn" aria-label="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="rank-now">
          <GameIcon name={`rank-${state.rank}`} size={84} />
          <div>
            <small>{state.nickname}</small>
            <b>{RANKS[state.rank].name}</b>
            <p>{steps.length > 0 ? `세 가지를 모두 채우면 ‘${RANKS[state.rank + 1].name}’로 승급해요.` : '가장 높은 직위에 올랐어요!'}</p>
          </div>
        </div>
        {steps.map((step) => (
          <div key={step.label} className={`rank-step ${step.ratio >= 1 ? 'done' : ''}`}>
            <div className="row-between">
              <b>{step.label}</b>
              <span>
                {step.now} / {step.need} {step.ratio >= 1 && <Check size={14} aria-label="달성" />}
              </span>
            </div>
            <div className="rank-track">
              <i style={{ width: `${step.ratio * 100}%` }} />
            </div>
          </div>
        ))}
        <ol className="rank-list">
          {RANKS.map((r, i) => (
            <li key={r.name} className={i === state.rank ? 'now' : i < state.rank ? 'past' : ''} aria-current={i === state.rank ? 'step' : undefined}>
              <GameIcon name={`rank-${i}`} size={40} />
              <div>
                <b>{r.name}</b>
                <small>{i === 0 ? '모두 여기서 시작해요' : `전투력 ${plainNum(r.power)} · ${stageLabel(r.progress)} · 월세 ${plainNum(r.rent)}G`}</small>
              </div>
              {i <= state.rank && <Check size={16} aria-label="달성" />}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
