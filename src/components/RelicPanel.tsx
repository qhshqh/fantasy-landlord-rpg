import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { GameIcon } from './GameIcon';
import { RARITY_META } from '../data/gameData';
import { RELIC_DRAW10_GEMS, RELIC_DRAW_GEMS, RELIC_RARITY_WEIGHTS, RELIC_KINDS, RELICS } from '../data/rpgData';
import type { Rarity, RelicId, RelicPullResult, SaveState } from '../types/game';
import type { GameActions } from '../useGame';

const RELIC_IDS = Object.keys(RELICS) as RelicId[];

export const RelicPanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const [filter, setFilter] = useState<Rarity | 'all'>('all');
  const [kind, setKind] = useState<string | null>(null);
  const [pullResults, setPullResults] = useState<RelicPullResult[] | null>(null);

  const ownedCount = RELIC_IDS.filter((id) => (state.relics[id] ?? 0) > 0).length;
  const totalLevels = RELIC_IDS.reduce((sum, id) => sum + (state.relics[id] ?? 0), 0);
  const shown = RELIC_IDS.filter((id) => filter === 'all' || RELICS[id].rarity === filter).filter(
    (id) => !kind || RELIC_KINDS.find((k) => k.name === kind)!.stats.some((stat) => RELICS[id].bonus[stat]) || (kind === '공격' && id === 'hourglass')
  );

  const handleDraw = (count: 1 | 10) => {
    const res = actions.drawRelics(count);
    if (res.length > 0) setPullResults(res);
  };

  return (
    <>
      {/* Gacha Banner */}
      <div className="card" style={{ borderColor: 'var(--border-gold)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row-between">
          <div>
            <b className="gold-text" style={{ fontSize: '0.96rem' }}>
              <Sparkles size={15} style={{ verticalAlign: -2, marginRight: 4 }} />
              고대 아티팩트 보석 소환
            </b>
            <div className="muted-sm">
              같은 아티팩트가 나오면 자동으로 <b>Lv.+1 강화</b>됩니다! (보유 {ownedCount}/{RELIC_IDS.length}종 · 총 Lv.{totalLevels})
            </div>
          </div>
        </div>

        <div className="btn-group">
          <button
            className="btn-gold"
            style={{ flex: 1 }}
            disabled={state.gems < RELIC_DRAW_GEMS}
            onClick={() => handleDraw(1)}
          >
            1회 소환 <GameIcon name="ui-gem" size={16} /> {RELIC_DRAW_GEMS}
          </button>
          <button
            className="btn-gold"
            style={{ flex: 1.25 }}
            disabled={state.gems < RELIC_DRAW10_GEMS}
            onClick={() => handleDraw(10)}
          >
            10회 소환 (희귀+ 확정) <GameIcon name="ui-gem" size={16} /> {RELIC_DRAW10_GEMS}
          </button>
        </div>

        <div className="muted-sm" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px' }}>
          <span>확률:</span>
          {(['common', 'rare', 'epic', 'legendary'] as Rarity[]).map((r) => (
            <span key={r} style={{ color: RARITY_META[r].color }}>
              {RARITY_META[r].label} {RELIC_RARITY_WEIGHTS[r]}%
            </span>
          ))}
        </div>
      </div>

      {/* Latest Pull Result Grid */}
      {pullResults && (
        <div className="card" style={{ borderColor: 'var(--gold)', background: 'rgba(20, 16, 36, 0.92)' }}>
          <div className="row-between" style={{ marginBottom: 8 }}>
            <b className="gold-text">소환 결과 ({pullResults.length}개)</b>
            <button className="icon-btn" aria-label="결과 닫기" onClick={() => setPullResults(null)}>
              <X size={14} />
            </button>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: pullResults.length === 1 ? '1fr' : 'repeat(auto-fill, minmax(112px, 1fr))',
              gap: 7,
            }}
          >
            {pullResults.map((res, idx) => {
              const def = RELICS[res.id];
              const rar = RARITY_META[def.rarity];
              const isNew = !res.refunded && res.prevLevel === 0;
              return (
                <div
                  key={`${res.id}-${idx}`}
                  style={{
                    padding: '8px 6px',
                    borderRadius: 10,
                    background: 'rgba(10, 12, 22, 0.72)',
                    border: `1.5px solid ${rar.color}`,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 3,
                    textAlign: 'center',
                  }}
                >
                  <GameIcon name={def.icon} size={42} />
                  <b style={{ fontSize: '0.76rem', color: rar.color }}>{def.name}</b>
                  {res.refunded ? (
                    <span className="badge badge-gold">만렙 환급 +5💎</span>
                  ) : isNew ? (
                    <span className="badge badge-match">NEW! Lv.1</span>
                  ) : (
                    <span className="badge badge-gold">
                      UP Lv.{res.prevLevel} → {res.newLevel}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rarity Filter */}
      <div className="btn-group">
        <button
          className="btn-outline"
          style={filter === 'all' ? { borderColor: 'var(--gold)', color: 'var(--gold)' } : undefined}
          onClick={() => setFilter('all')}
        >
          전체 ({RELIC_IDS.length})
        </button>
        {(['common', 'rare', 'epic', 'legendary'] as Rarity[]).map((r) => (
          <button
            key={r}
            className="btn-outline"
            style={filter === r ? { borderColor: RARITY_META[r].color, color: RARITY_META[r].color } : undefined}
            onClick={() => setFilter(r)}
          >
            {RARITY_META[r].label}
          </button>
        ))}
      </div>

      <div className="btn-group">
        {RELIC_KINDS.map(({ name }) => (
          <button
            key={name}
            className="btn-outline"
            aria-pressed={kind === name}
            style={kind === name ? { borderColor: 'var(--gold)', color: 'var(--gold)' } : undefined}
            onClick={() => setKind(kind === name ? null : name)}
          >
            {name}
          </button>
        ))}
      </div>

      {/* Relic Collection Codex */}
      <div className="two-col">
        {shown.map((id) => {
          const r = RELICS[id];
          const rar = RARITY_META[r.rarity];
          const lv = state.relics[id] ?? 0;
          return (
            <div
              key={id}
              className="card relic-card"
              style={{
                borderColor: lv > 0 ? `${rar.color}88` : undefined,
                opacity: lv > 0 ? 1 : 0.72,
              }}
            >
              <div className={`relic-icon ${lv ? 'on' : ''}`}>
                <GameIcon name={r.icon} size={56} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
                <span className="badge" style={{ color: rar.color, background: rar.bg }}>
                  {rar.label}
                </span>
                <b>{r.name}</b>
              </div>
              <span className="badge badge-gold">
                {lv > 0 ? `Lv.${lv} / ${r.max}` : '미보유'}
              </span>
              <div className="muted-sm">레벨당 {r.desc}</div>
            </div>
          );
        })}
      </div>
    </>
  );
};
