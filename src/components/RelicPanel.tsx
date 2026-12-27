import React, { useState, type CSSProperties } from 'react';
import { GameIcon } from './GameIcon';
import { RARITY_META } from '../data/gameData';
import { RELIC_DRAW10_GEMS, RELIC_DRAW_GEMS, RELIC_RARITY_WEIGHTS, RELIC_KINDS, RELICS } from '../data/rpgData';
import { SHARDS_PER_DRAW } from '../data/estateData';
import type { Rarity, RelicId, RelicPullResult, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { RelicSummon } from './RelicSummon';

const RELIC_IDS = Object.keys(RELICS) as RelicId[];
const RARITIES: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const drawCost = (count: 1 | 10) => (count === 10 ? RELIC_DRAW10_GEMS : RELIC_DRAW_GEMS);

export const RelicPanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const [filter, setFilter] = useState<Rarity | 'all'>('all');
  const [kind, setKind] = useState<string | null>(null);
  const [pull, setPull] = useState<{ results: RelicPullResult[]; count: 1 | 10; shards: boolean; turn: number } | null>(null);

  const ownedCount = RELIC_IDS.filter((id) => (state.relics[id] ?? 0) > 0).length;
  const totalLevels = RELIC_IDS.reduce((sum, id) => sum + (state.relics[id] ?? 0), 0);
  const shown = RELIC_IDS.filter((id) => filter === 'all' || RELICS[id].rarity === filter).filter(
    (id) => !kind || RELIC_KINDS.find((k) => k.name === kind)!.stats.some((stat) => RELICS[id].bonus[stat]) || (kind === '공격' && id === 'hourglass')
  );

  const canDraw = (count: 1 | 10, shards: boolean) => (shards ? state.consumables.relicShard >= SHARDS_PER_DRAW : state.gems >= drawCost(count));
  const handleDraw = (count: 1 | 10, shards = false) => {
    const res = actions.drawRelics(count, shards);
    if (res.length > 0) setPull({ results: res, count, shards, turn: (pull?.turn ?? 0) + 1 });
  };

  return (
    <>
      <div className="card gacha">
        <GameIcon name="ui-relics" size={92} />
        <div className="grow">
          <b className="gacha-title">고대 아티팩트 소환</b>
          <div className="muted-sm">같은 아티팩트가 나오면 Lv.+1 강화</div>
          <div className="gacha-odds">
            {RARITIES.map((r) => (
              <span key={r} style={{ color: RARITY_META[r].color }}>
                {RARITY_META[r].label} {RELIC_RARITY_WEIGHTS[r]}%
              </span>
            ))}
          </div>
        </div>
        <div className="gacha-buttons">
          <button className="btn-outline" disabled={state.gems < RELIC_DRAW_GEMS} onClick={() => handleDraw(1)}>
            1회 소환
            <small>
              <GameIcon name="ui-gem" size={16} /> {RELIC_DRAW_GEMS}
            </small>
          </button>
          <button className="btn-gold" disabled={state.gems < RELIC_DRAW10_GEMS} onClick={() => handleDraw(10)}>
            10회 소환 · 희귀 이상 확정
            <small>
              <GameIcon name="ui-gem" size={16} /> {RELIC_DRAW10_GEMS}
            </small>
          </button>
          {state.consumables.relicShard > 0 && (
            <button className="btn-outline" disabled={!canDraw(1, true)} onClick={() => handleDraw(1, true)}>
              파편으로 무료 소환
              <small>
                <GameIcon name="item-shard" size={16} /> {state.consumables.relicShard} / {SHARDS_PER_DRAW}
              </small>
            </button>
          )}
        </div>
      </div>

      {pull && (
        <RelicSummon
          key={pull.turn}
          results={pull.results}
          again={canDraw(pull.count, pull.shards) ? { label: `${pull.count}회 더 소환`, onClick: () => handleDraw(pull.count, pull.shards) } : null}
          onClose={() => setPull(null)}
        />
      )}

      <div className="section-title">
        <span>수집 도감</span>
        <span className="muted-sm">
          {ownedCount} / {RELIC_IDS.length}종 · 총 Lv.{totalLevels}
        </span>
      </div>
      <div className="chips">
        <button className="chip" aria-pressed={filter === 'all' && !kind} onClick={() => { setFilter('all'); setKind(null); }}>
          전체
        </button>
        {RARITIES.map((r) => (
          <button key={r} className="chip" aria-pressed={filter === r} style={{ '--chip': RARITY_META[r].color } as CSSProperties} onClick={() => setFilter(filter === r ? 'all' : r)}>
            {RARITY_META[r].label}
          </button>
        ))}
        {RELIC_KINDS.map(({ name }) => (
          <button key={name} className="chip" aria-pressed={kind === name} onClick={() => setKind(kind === name ? null : name)}>
            {name}
          </button>
        ))}
      </div>

      <div className="relic-grid">
        {shown.map((id) => {
          const r = RELICS[id];
          const lv = state.relics[id] ?? 0;
          return (
            <div key={id} className={`relic-card ${lv ? 'on' : ''}`} style={{ '--rare': RARITY_META[r.rarity].color } as CSSProperties}>
              <span className="relic-lv">{lv > 0 ? `Lv.${lv} / ${r.max}` : '미보유'}</span>
              <GameIcon name={r.icon} size={62} />
              <b>{r.name}</b>
              <small>레벨당 {r.desc}</small>
            </div>
          );
        })}
      </div>
    </>
  );
};
