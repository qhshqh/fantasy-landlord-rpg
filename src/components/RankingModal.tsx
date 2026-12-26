import React, { useMemo, useState } from 'react';
import { Building2, Coins, Crown, Edit3, Swords, Trophy, X } from 'lucide-react';
import { RANKS, ZONES } from '../data/gameData';
import type { DerivedStats, SaveState } from '../types/game';
import { formatNum } from '../utils/format';

type RankTab = 'wealth' | 'rent' | 'power';

interface RivalLord {
  id: string;
  name: string;
  title: string;
  zone: number;
  wealth: number;
  rent: number;
  power: number;
  isMe?: boolean;
}

const RIVAL_LORDS: RivalLord[] = [
  { id: 'r1', name: '황금황제 아우렐', title: '도시 황제', zone: 5, wealth: 85_000_000, rent: 420_000, power: 180_000 },
  { id: 'r2', name: '적룡대공 카르마', title: '황금 대공', zone: 5, wealth: 24_000_000, rent: 145_000, power: 72_000 },
  { id: 'r3', name: '흑요석 여왕 벨라', title: '황금 대공', zone: 5, wealth: 8_200_000, rent: 64_000, power: 31_000 },
  { id: 'r4', name: '은행장 골드핑거', title: '황금 대공', zone: 4, wealth: 2_600_000, rent: 28_000, power: 12_500 },
  { id: 'r5', name: '마탑주 세라핀', title: '변경 건물주', zone: 4, wealth: 950_000, rent: 11_000, power: 5_800 },
  { id: 'r6', name: '드워프왕 바린', title: '변경 건물주', zone: 3, wealth: 340_000, rent: 4_200, power: 2_400 },
  { id: 'r7', name: '숲의 건물주 리아', title: '변경 건물주', zone: 3, wealth: 145_000, rent: 1_850, power: 1_100 },
  { id: 'r8', name: '상단주 마르코', title: '상가 건물주', zone: 2, wealth: 52_000, rent: 620, power: 480 },
  { id: 'r9', name: '여우주모 하린', title: '상가 건물주', zone: 2, wealth: 21_000, rent: 240, power: 230 },
  { id: 'r10', name: '대장장이 브람', title: '펍 주인', zone: 1, wealth: 7_500, rent: 95, power: 115 },
  { id: 'r11', name: '고블린 팁스', title: '펍 주인', zone: 1, wealth: 2_900, rent: 36, power: 58 },
  { id: 'r12', name: '골목상인 피터', title: '골목 노점상', zone: 0, wealth: 850, rent: 12, power: 28 },
  { id: 'r13', name: '폐지왕 춘배', title: '골목 노점상', zone: 0, wealth: 320, rent: 4, power: 16 },
  { id: 'r14', name: '백수 톰', title: '무일푼 백수', zone: 0, wealth: 90, rent: 1, power: 10 },
];

interface Props {
  state: SaveState;
  stats: DerivedStats;
  onSetNickname: (name: string) => void;
  onClose: () => void;
}

export const RankingModal: React.FC<Props> = ({ state, stats, onSetNickname, onClose }) => {
  const [tab, setTab] = useState<RankTab>('wealth');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(state.nickname);

  const myEntry: RivalLord = useMemo(
    () => ({
      id: 'me',
      name: state.nickname,
      title: RANKS[stats.rankIndex].name,
      zone: state.maxUnlockedZone,
      wealth: Math.floor(state.totalGoldEarned),
      rent: Math.floor(stats.totalRentPerSec),
      power: Math.floor(stats.atk),
      isMe: true,
    }),
    [state.nickname, state.maxUnlockedZone, state.totalGoldEarned, stats.rankIndex, stats.totalRentPerSec, stats.atk]
  );

  const board = useMemo(() => {
    return [...RIVAL_LORDS, myEntry].sort((a, b) => b[tab] - a[tab]);
  }, [myEntry, tab]);

  const myIndex = board.findIndex((x) => x.isMe);
  const myRank = myIndex + 1;
  const above = myIndex > 0 ? board[myIndex - 1] : null;
  const unit = tab === 'wealth' ? 'G' : tab === 'rent' ? 'G/초' : 'ATK';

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
            <div style={{ textAlign: 'right' }}>
              <div className="muted-sm">{tab === 'wealth' ? '총 누적 자산' : tab === 'rent' ? '초당 건물 월세' : '건물주 전투력'}</div>
              <b className="gold-text" style={{ fontSize: '1.05rem' }}>
                {formatNum(myEntry[tab])} {unit}
              </b>
            </div>
          </div>
        </div>

        {/* Category Switch */}
        <div className="btn-group" style={{ marginBottom: 10 }}>
          <button
            className={tab === 'wealth' ? 'btn-gold' : 'btn-outline'}
            onClick={() => setTab('wealth')}
          >
            <Coins size={14} /> 총 자산
          </button>
          <button
            className={tab === 'rent' ? 'btn-gold' : 'btn-outline'}
            onClick={() => setTab('rent')}
          >
            <Building2 size={14} /> 초당 월세
          </button>
          <button
            className={tab === 'power' ? 'btn-gold' : 'btn-outline'}
            onClick={() => setTab('power')}
          >
            <Swords size={14} /> 전투력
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
                    <div className="muted-sm">
                      <Crown size={10} style={{ verticalAlign: -1, marginRight: 3 }} />
                      {row.title} · {ZONES[row.zone]?.name ?? '1구역'}
                    </div>
                  </div>
                </div>
                <b style={{ color: tab === 'power' ? '#fda4af' : tab === 'rent' ? '#6ee7b7' : '#fde047', whiteSpace: 'nowrap' }}>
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
