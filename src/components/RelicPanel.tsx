import React from 'react';
import { GameIcon } from './GameIcon';
import { RELICS, relicCost } from '../data/rpgData';
import type { RelicId, SaveState } from '../types/game';
import type { GameActions } from '../useGame';

export const RelicPanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => (
  <>
    <div className="card muted-sm">
      <GameIcon name="ui-gem" size={16} /> 보석은 보스 첫 처치, 정예 몬스터, 퀘스트, 의뢰, 업적에서 얻습니다. 유물 효과는 사라지지 않습니다.
    </div>
    <div className="two-col">
      {(Object.keys(RELICS) as RelicId[]).map((id) => {
        const r = RELICS[id];
        const lv = state.relics[id];
        const cost = relicCost(lv);
        const maxed = lv >= r.max;
        return (
          <div key={id} className="card relic-card">
            <div className={`relic-icon ${lv ? 'on' : ''}`}>
              <GameIcon name={`relic-${id}`} size={72} />
            </div>
            <b>{r.name}</b>
            <span className="badge badge-gold">
              Lv.{lv} / {r.max}
            </span>
            <div className="muted-sm">레벨당 {r.desc}</div>
            <button className="btn-gold" disabled={maxed || state.gems < cost} onClick={() => actions.upgradeRelic(id)}>
              {maxed ? (
                '최대'
              ) : (
                <>
                  강화 <GameIcon name="ui-gem" size={16} /> {cost}
                </>
              )}
            </button>
          </div>
        );
      })}
    </div>
  </>
);
