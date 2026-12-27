import React, { useMemo, useState } from 'react';
import { Crown, Edit3, Flag, Swords, Trophy, X } from 'lucide-react';
import { RANKS } from '../data/gameData';
import type { DerivedStats, SaveState } from '../types/game';
import { formatNum } from '../utils/format';
import { stageLabel } from '../utils/rpg';

type RankTab = 'power' | 'progress';

interface RivalLord {
  id: string;
  name: string;
  title: string;
  progress: number; // stages cleared since the start of the game
  power: number;
  isMe?: boolean;
}

const RIVAL_LORDS: RivalLord[] = [
  { id: 'r1', name: '황금황제 아우렐', title: '도시 황제', progress: 440, power: 18_000_000_000 },
  { id: 'r2', name: '적룡대공 카르마', title: '황금 대공', progress: 370, power: 2_500_000_000 },
  { id: 'r3', name: '흑요석 여왕 벨라', title: '황금 대공', progress: 305, power: 300_000_000 },
  { id: 'r4', name: '은행장 골드핑거', title: '황금 대공', progress: 250, power: 140_000_000 },
  { id: 'r5', name: '마탑주 세라핀', title: '변경 건물주', progress: 205, power: 28_000_000 },
  { id: 'r6', name: '드워프왕 바린', title: '변경 건물주', progress: 165, power: 5_000_000 },
  { id: 'r7', name: '숲의 건물주 리아', title: '변경 건물주', progress: 128, power: 900_000 },
  { id: 'r8', name: '상단주 마르코', title: '상가 건물주', progress: 104, power: 260_000 },
  { id: 'r9', name: '여우주모 하린', title: '상가 건물주', progress: 83, power: 90_000 },
  { id: 'r10', name: '대장장이 브람', title: '펍 주인', progress: 62, power: 14_000 },
  { id: 'r11', name: '고블린 팁스', title: '펍 주인', progress: 41, power: 3_200 },
  { id: 'r12', name: '골목상인 피터', title: '골목 노점상', progress: 23, power: 900 },
  { id: 'r13', name: '폐지왕 춘배', title: '골목 노점상', progress: 11, power: 120 },
  { id: 'r14', name: '백수 톰', title: '무일푼 백수', progress: 3, power: 20 },
];

interface Props {
  state: SaveState;
  stats: DerivedStats;
  onSetNickname: (name: string) => void;
  onClose: () => void;
}

export const RankingModal: React.FC<Props> = ({ state, stats, onSetNickname, onClose }) => {
  const [tab, setTab] = useState<RankTab>('power');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(state.nickname);

  const myEntry: RivalLord = useMemo(
    () => ({
      id: 'me',
      name: state.nickname,
      title: RANKS[stats.rankIndex].name,
      progress: state.bestProgress,
      power: Math.floor(stats.atk),
      isMe: true,
    }),
    [state.nickname, state.bestProgress, stats.rankIndex, stats.atk]
  );

  const board = useMemo(() => {
    return [...RIVAL_LORDS, myEntry].sort((a, b) => b[tab] - a[tab]);
  }, [myEntry, tab]);

  const myIndex = board.findIndex((x) => x.isMe);
  const myRank = myIndex + 1;
  const above = myIndex > 0 ? board[myIndex - 1] : null;
  const unit = tab === 'power' ? 'ATK' : '스테이지';

  const saveName = () => {
    if (draft.trim()) onSetNickname(draft.trim());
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
              <div className="muted-sm">{tab === 'power' ? '내 전투력' : '내 진행도'}</div>
              <b className="gold-text" style={{ fontSize: '1.05rem' }}>
                {formatNum(myEntry[tab])} {unit}
              </b>
            </div>
          </div>
        </div>

        {/* Category Switch */}
        <div className="btn-group" style={{ marginBottom: 10 }}>
          <button
            className={tab === 'power' ? 'btn-gold' : 'btn-outline'}
            onClick={() => setTab('power')}
          >
            <Swords size={14} /> 전투력
          </button>
          <button
            className={tab === 'progress' ? 'btn-gold' : 'btn-outline'}
            onClick={() => setTab('progress')}
          >
            <Flag size={14} /> 스테이지 진행도
          </button>
        </div>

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
                <b style={{ color: tab === 'power' ? '#fda4af' : '#fde047', whiteSpace: 'nowrap' }}>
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
