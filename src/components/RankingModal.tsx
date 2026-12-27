import React, { useMemo, useState } from 'react';
import { Crown, Edit3, Flag, Store, Swords, Trophy, X } from 'lucide-react';
import { RANKS } from '../data/gameData';
import { RIVAL_LORDS, type RivalLord } from '../data/estateData';
import type { DerivedStats, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum } from '../utils/format';
import { stageLabel } from '../utils/rpg';
import { DispatchTab } from './DispatchTab';

type RankTab = 'power' | 'progress' | 'points';
type RankRow = RivalLord & { isMe?: boolean };
const TABS: Record<RankTab, { label: string; mine: string; unit: string; color: string; icon: React.ReactNode }> = {
  power: { label: '전투력', mine: '내 전투력', unit: 'ATK', color: '#fda4af', icon: <Swords size={14} /> },
  progress: { label: '진행도', mine: '내 진행도', unit: '스테이지', color: '#fde047', icon: <Flag size={14} /> },
  points: { label: '상권 파견', mine: '내 상권 점수', unit: '점', color: '#7dd3fc', icon: <Store size={14} /> },
};


interface Props {
  state: SaveState;
  stats: DerivedStats;
  actions: GameActions;
  onClose: () => void;
}

export const RankingModal: React.FC<Props> = ({ state, stats, actions, onClose }) => {
  const [tab, setTab] = useState<RankTab>(state.dispatch && state.dispatch.endsAt <= Date.now() ? 'points' : 'power');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(state.nickname);

  const myEntry: RankRow = useMemo(
    () => ({
      id: 'me',
      name: state.nickname,
      title: RANKS[stats.rankIndex].name,
      progress: state.bestProgress,
      power: Math.floor(stats.atk),
      points: state.rankPoints,
      isMe: true,
    }),
    [state.nickname, state.bestProgress, state.rankPoints, stats.rankIndex, stats.atk]
  );

  const board = useMemo(() => {
    return ([...RIVAL_LORDS, myEntry] as RankRow[]).sort((a, b) => b[tab] - a[tab]);
  }, [myEntry, tab]);

  const myIndex = board.findIndex((x) => x.isMe);
  const myRank = myIndex + 1;
  const above = myIndex > 0 ? board[myIndex - 1] : null;
  const { unit } = TABS[tab];

  const saveName = () => {
    if (draft.trim()) actions.setNickname(draft.trim());
    setEditing(false);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box ranking-modal" role="dialog" aria-modal="true" aria-label="건물주 랭킹" onClick={(e) => e.stopPropagation()}>
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={20} color="#facc15" />
            <b style={{ fontSize: '1.08rem', color: '#ffe6a3' }}>도시 건물주 랭킹</b>
            <span className="badge badge-gold">시즌 1</span>
          </div>
          <button className="icon-btn" aria-label="닫기" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* My Rank Summary & Nickname */}
        <div
          className="card"
          style={{
            marginBottom: 12,
            borderColor: 'var(--border-gold)',
            background: 'rgba(240, 196, 92, 0.08)',
          }}
        >
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="badge badge-gold">내 순위 #{myRank}</span>
                {editing ? (
                  <span style={{ display: 'inline-flex', gap: 4 }}>
                    <input
                      value={draft}
                      maxLength={14}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && saveName()}
                      style={{
                        width: 120,
                        padding: '3px 7px',
                        borderRadius: 6,
                        border: '1px solid var(--gold)',
                        background: '#0d1120',
                        color: '#fff',
                        font: 'inherit',
                        fontSize: '0.82rem',
                      }}
                    />
                    <button className="btn-gold" style={{ padding: '3px 8px', fontSize: '0.74rem' }} onClick={saveName}>
                      저장
                    </button>
                  </span>
                ) : (
                  <>
                    <b style={{ fontSize: '0.95rem' }}>{state.nickname}</b>
                    <button
                      className="icon-btn"
                      style={{ padding: '2px 6px', fontSize: '0.7rem' }}
                      onClick={() => {
                        setDraft(state.nickname);
                        setEditing(true);
                      }}
                    >
                      <Edit3 size={12} /> 변경
                    </button>
                  </>
                )}
              </div>
              <div className="muted-sm" style={{ marginTop: 4 }}>
                {above
                  ? `다음 순위 [${above.name}] 추월까지 ${formatNum(Math.max(1, above[tab] - myEntry[tab]))} ${unit} 남음`
                  : '👑 도시 1위 건물주에 등극하셨습니다!'}
              </div>
            </div>
            <div>
              <div className="muted-sm">{TABS[tab].mine}</div>
              <b className="gold-text" style={{ fontSize: '1.05rem' }}>
                {formatNum(myEntry[tab])} {unit}
              </b>
            </div>
          </div>
        </div>

        {/* Category Switch */}
        <div className="btn-group" style={{ marginBottom: 10 }}>
          {(Object.keys(TABS) as RankTab[]).map((id) => (
            <button key={id} className={tab === id ? 'btn-gold' : 'btn-outline'} aria-pressed={tab === id} onClick={() => setTab(id)}>
              {TABS[id].icon} {TABS[id].label}
            </button>
          ))}
        </div>
        {tab === 'points' && <DispatchTab state={state} actions={actions} />}

        {/* Leaderboard Rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {board.map((row, idx) => {
            const rankNum = idx + 1;
            const medal = rankNum === 1 ? '🥇' : rankNum === 2 ? '🥈' : rankNum === 3 ? '🥉' : `#${rankNum}`;
            return (
              <div
                key={row.id}
                className="row-between"
                style={{
                  padding: '8px 11px',
                  borderRadius: 10,
                  background: row.isMe ? 'rgba(240, 196, 92, 0.16)' : 'rgba(11, 14, 24, 0.55)',
                  border: `1px solid ${row.isMe ? 'var(--gold)' : 'rgba(255,255,255,0.06)'}`,
                  fontSize: '0.84rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span style={{ width: 32, textAlign: 'center', fontWeight: 900, color: rankNum <= 3 ? '#facc15' : '#94a3b8' }}>
                    {medal}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <b style={{ color: row.isMe ? '#ffe6a3' : '#f1f5f9' }}>{row.name}</b>
                      {row.isMe && <span className="badge badge-match">나</span>}
                    </div>
                    <div className="muted-sm" style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                      <span style={{ whiteSpace: 'nowrap' }}>
                        <Crown size={10} style={{ verticalAlign: -1, marginRight: 3 }} />
                        {row.title}
                      </span>
                      <span>·</span>
                      <span style={{ whiteSpace: 'nowrap', wordBreak: 'keep-all' }}>{stageLabel(row.progress)}</span>
                    </div>
                  </div>
                </div>
                <b style={{ color: TABS[tab].color, whiteSpace: 'nowrap' }}>
                  {formatNum(row[tab])} {unit}
                </b>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
