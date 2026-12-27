import React, { useState, type CSSProperties } from 'react';
import { GameIcon } from './GameIcon';
import { RARITY_META } from '../data/gameData';
import { RELIC_KINDS, relicDrawCost, relicOdds, RELICS } from '../data/rpgData';
import { SHARDS_PER_DRAW } from '../data/estateData';
import type { Rarity, RelicId, RelicPullResult, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { RelicSummon } from './RelicSummon';

const RELIC_IDS = Object.keys(RELICS) as RelicId[];
const RARITIES: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const LEGENDS = RELIC_IDS.filter((id) => RELICS[id].rarity === 'legendary');
type DrawKind = 'normal' | 'shards' | 'limited';
const percent = (n: number) => `${n.toFixed(1)}%`;

function Odds({ odds }: { odds: Partial<Record<RelicId, number>> }) {
  return (
    <div className="gacha-odds">
      {RARITIES.map((r) => (
        <span key={r} style={{ color: RARITY_META[r].color }}>
          {RARITY_META[r].label} {percent(RELIC_IDS.reduce((sum, id) => sum + (RELICS[id].rarity === r ? (odds[id] ?? 0) : 0), 0))}
        </span>
      ))}
    </div>
  );
}

export const RelicPanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const [tab, setTab] = useState<'owned' | 'summon'>('summon');
  const [filter, setFilter] = useState<Rarity | 'all'>('all');
  const [kind, setKind] = useState<string | null>(null);
  const [pull, setPull] = useState<{ results: RelicPullResult[]; count: 1 | 10; kind: DrawKind; turn: number } | null>(null);

  const ownedCount = RELIC_IDS.filter((id) => (state.relics[id] ?? 0) > 0).length;
  const totalLevels = RELIC_IDS.reduce((sum, id) => sum + (state.relics[id] ?? 0), 0);
  const shown = RELIC_IDS.filter((id) => filter === 'all' || RELICS[id].rarity === filter).filter(
    (id) => !kind || RELIC_KINDS.find((k) => k.name === kind)!.stats.some((stat) => RELICS[id].bonus[stat]) || (kind === '공격' && id === 'hourglass')
  );

  const odds = relicOdds(state.relics);
  // A pick that reached its highest level can no longer come out
  const wish = state.wishRelic && odds[state.wishRelic] ? state.wishRelic : null;
  const wishOdds = relicOdds(state.relics, wish);

  const canDraw = (count: 1 | 10, kind: DrawKind) =>
    kind === 'shards' ? state.consumables.relicShard >= SHARDS_PER_DRAW : state.gems >= relicDrawCost(count, kind === 'limited') && (kind === 'normal' || wish !== null);
  const handleDraw = (count: 1 | 10, kind: DrawKind) => {
    const res = actions.drawRelics(count, kind);
    if (res.length > 0) setPull({ results: res, count, kind, turn: (pull?.turn ?? 0) + 1 });
  };
  const drawButtons = (kind: 'normal' | 'limited') =>
    ([1, 10] as const).map((count) => (
      <button key={count} className={count === 10 ? 'btn-gold' : 'btn-outline'} disabled={!canDraw(count, kind)} onClick={() => handleDraw(count, kind)}>
        {count === 10 ? '10회 소환 · 희귀 이상 확정' : '1회 소환'}
        <small>
          <GameIcon name="ui-gem" size={16} /> {relicDrawCost(count, kind === 'limited')}
        </small>
      </button>
    ));

  return (
    <>
      <nav className="set-tabs relic-tabs" aria-label="아티팩트">
        <button aria-pressed={tab === 'owned'} onClick={() => setTab('owned')}>
          보유 {ownedCount} / {RELIC_IDS.length}
        </button>
        <button aria-pressed={tab === 'summon'} onClick={() => setTab('summon')}>
          소환
        </button>
      </nav>
      {tab === 'summon' && (
        <>
          <div className="card gacha">
            <GameIcon name="ui-relics" size={92} />
            <div className="grow">
              <b className="gacha-title">고대 아티팩트 소환</b>
              <div className="muted-sm">같은 아티팩트가 나오면 Lv.+1 강화</div>
              <Odds odds={odds} />
            </div>
            <div className="gacha-buttons">
              {drawButtons('normal')}
              {state.consumables.relicShard > 0 && (
                <button className="btn-outline" disabled={!canDraw(1, 'shards')} onClick={() => handleDraw(1, 'shards')}>
                  파편으로 무료 소환
                  <small>
                    <GameIcon name="item-shard" size={16} /> {state.consumables.relicShard} / {SHARDS_PER_DRAW}
                  </small>
                </button>
              )}
            </div>
          </div>
          <div className="card gacha limited">
            <div className="grow">
              <b className="gacha-title">한정 소환</b>
              <div className="muted-sm">원하는 전설을 고르면 그 아티팩트가 더 잘 나와요</div>
              <Odds odds={wishOdds} />
            </div>
            <div className="wish-grid" role="group" aria-label="확률을 올릴 전설">
              {LEGENDS.map((id) => (
                <button key={id} aria-pressed={wish === id} disabled={!odds[id]} onClick={() => actions.setWishRelic(id)}>
                  <GameIcon name={RELICS[id].icon} size={50} />
                  <b>{RELICS[id].name}</b>
                  <small>{odds[id] ? percent(wishOdds[id]!) : '최고 레벨'}</small>
                </button>
              ))}
            </div>
            <p className="wish-note" role="status">
              {wish ? (
                <>
                  <b>{RELICS[wish].name}</b> 확률 {percent(odds[wish]!)} → <b>{percent(wishOdds[wish]!)}</b>
                  <br />
                  레벨당 {RELICS[wish].desc}
                </>
              ) : (
                '위에서 전설 하나를 골라 주세요'
              )}
            </p>
            <div className="gacha-buttons">{drawButtons('limited')}</div>
          </div>
        </>
      )}

      {pull && (
        <RelicSummon
          key={pull.turn}
          results={pull.results}
          again={canDraw(pull.count, pull.kind) ? { label: `${pull.count}회 더 소환`, onClick: () => handleDraw(pull.count, pull.kind) } : null}
          onClose={() => setPull(null)}
        />
      )}

      {tab === 'owned' && (
        <>
          <div className="section-title">
            <span>수집 도감</span>
            <span className="muted-sm">총 Lv.{totalLevels}</span>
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
      )}
    </>
  );
};
