import React, { useState, type CSSProperties } from 'react';
import { Hammer, Lock, MapPin, Swords, UserPlus, X } from 'lucide-react';
import { BUILDINGS, NPCS, RACES, RARITY_META } from '../data/gameData';
import { difficultyName, PARTY_MAX, ZONES_PER_DIFFICULTY } from '../data/rpgData';
import { art } from '../data/townData';
import type { BuildingId, RaceId, SaveState } from '../types/game';
import { formatNum, getBuildingUnlockedSlots, getNpcMaxLevel, getNpcUpgradeCost, npcBonusText } from '../utils/format';
import { isAway } from '../utils/estate';
import { isContentUnlocked, worldName } from '../utils/rpg';
import { LevelButtons } from './LevelButtons';
import { NpcPortrait } from './NpcPortrait';

interface NpcGuildPanelProps {
  state: SaveState;
  onRecruitNpc: (npcId: string) => void;
  onUpgradeNpc: (npcId: string, levels: number) => void;
  onToggleParty: (npcId: string) => void;
  onAutoParty: () => void;
  onAssignNpc: (npcId: string, target: BuildingId | null) => void;
}

const ROLE_DESC = {
  melee: '근접 · 공격력 35% 피해',
  ranged: '원거리 · 항상 치명타',
  magic: '마법 · 공격하며 HP 3% 회복',
};

export const NpcGuildPanel: React.FC<NpcGuildPanelProps> = ({
  state,
  onRecruitNpc,
  onUpgradeNpc,
  onToggleParty,
  onAutoParty,
  onAssignNpc,
}) => {
  const [raceFilter, setRaceFilter] = useState<RaceId | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = NPCS.filter((n) => raceFilter === 'all' || n.race === raceFilter).sort((a, b) => a.unlockZone - b.unlockZone || a.recruitCost - b.recruitCost);
  const recruitedCount = NPCS.filter((n) => state.npcs[n.id]?.recruited).length;
  const selected = selectedId ? NPCS.find((n) => n.id === selectedId) ?? null : null;

  return (
    <>
      {/* Summary & Auto-Party */}
      <div className="row-between">
        <div className="tally">
          <span>길드원 <b>{recruitedCount}</b> / {NPCS.length}</span>
          <span>출전 <b>{state.party.length}</b> / {PARTY_MAX}</span>
        </div>
        <button className="btn-gold" disabled={recruitedCount === 0} onClick={onAutoParty}>
          <Swords size={14} /> 자동 출전
        </button>
      </div>

      {/* Race Filter */}
      <div className="chips">
        <button
          className="chip"
          aria-pressed={raceFilter === 'all'}
          onClick={() => setRaceFilter('all')}
        >
          전체
        </button>
        {(Object.keys(RACES) as RaceId[]).map((r) => (
          <button
            key={r}
            className="chip"
            aria-pressed={raceFilter === r}
            style={{ '--chip': RACES[r].color } as CSSProperties}
            onClick={() => setRaceFilter(r)}
          >
            {RACES[r].name}
          </button>
        ))}
      </div>

      {/* Compact Multi-Column Portrait Grid */}
      <div className="npc-grid">
        {filtered.map((n) => {
          const nState = state.npcs[n.id];
          const unlocked = isContentUnlocked(state, n.unlockZone);
          const race = RACES[n.race];
          const rarity = RARITY_META[n.rarity];
          const inParty = state.party.includes(n.id);
          const canRecruit = unlocked && !nState.recruited && state.gold >= n.recruitCost;
          const isMatched = nState?.assignedBuilding === n.preferredBuilding;

          return (
            <button
              key={n.id}
              className={`npc-tile ${!unlocked ? 'locked' : ''} ${nState.recruited ? '' : 'stranger'}`}
              style={{ '--rare': rarity.color } as CSSProperties}
              onClick={() => setSelectedId(n.id)}
            >
              <div className="npc-tile-badges">
                {inParty && <span className="badge badge-match">출전</span>}
                {isAway(state, n.id) && <span className="badge badge-synergy">파견</span>}
                {isMatched && <span className="badge badge-gold">천직</span>}
                {canRecruit && <span className="badge badge-recruit">영입 가능</span>}
                {!unlocked && <Lock size={12} color="#fca5a5" />}
              </div>
              <img src={art.npc(n.id)} alt="" loading="lazy" draggable={false} />
              <div className="npc-tile-name">{n.name}</div>
              <div className="npc-tile-sub" style={{ color: race.color }}>
                {race.name} · <span style={{ color: rarity.color }}>{rarity.label}</span>
              </div>
              <div className="npc-tile-foot">
                {!unlocked
                  ? `${difficultyName(Math.floor(n.unlockZone / ZONES_PER_DIFFICULTY))} ${(n.unlockZone % ZONES_PER_DIFFICULTY) + 1}구역`
                  : nState?.recruited
                    ? nState.level >= getNpcMaxLevel(n) ? `Lv.${nState.level} 만렙` : `Lv.${nState.level} / ${getNpcMaxLevel(n)}`
                    : `${formatNum(n.recruitCost)}G`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Detailed Companion Status Modal */}
      {selected && (() => {
        const n = selected;
        const nState = state.npcs[n.id];
        const unlocked = isContentUnlocked(state, n.unlockZone);
        const race = RACES[n.race];
        const rarity = RARITY_META[n.rarity];
        const prefBuilding = BUILDINGS.find((b) => b.id === n.preferredBuilding)!;
        const assignedBuilding = nState.assignedBuilding
          ? BUILDINGS.find((b) => b.id === nState.assignedBuilding)
          : null;
        const maxLevel = getNpcMaxLevel(n);
        const maxed = nState.level >= maxLevel;
        const inParty = state.party.includes(n.id);
        const away = isAway(state, n.id);
        const prefState = state.buildings[n.preferredBuilding];
        const canSendPref =
          nState.recruited &&
          !away &&
          nState.assignedBuilding !== n.preferredBuilding &&
          prefState.level > 0 &&
          prefState.assignedNpcIds.length < getBuildingUnlockedSlots(n.preferredBuilding, prefState.level);

        return (
          <div className="modal-backdrop" onClick={() => setSelectedId(null)}>
            <div className="modal-box" role="dialog" aria-modal="true" aria-label={`${n.name} 상세 정보`} onClick={(e) => e.stopPropagation()}>
              <div className="row-between" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <NpcPortrait race={n.race} npcId={n.id} size={68} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <b style={{ fontSize: '1.08rem', color: '#ffe6a3' }}>{n.name}</b>
                      <span className="badge" style={{ color: race.color, background: `${race.color}1e`, border: `1px solid ${race.color}55` }}>
                        {race.name}
                      </span>
                      <span className="badge" style={{ color: rarity.color, background: rarity.bg }}>
                        {rarity.label}
                      </span>
                      {nState.recruited && <span className="badge badge-gold">Lv.{nState.level} / {maxLevel}</span>}
                    </div>
                    <div className="muted-sm" style={{ marginTop: 3 }}>{n.title}</div>
                  </div>
                </div>
                <button className="icon-btn" aria-label="닫기" onClick={() => setSelectedId(null)}>
                  <X size={16} />
                </button>
              </div>

              <p className="sheet-quote" style={{ marginBottom: 12 }}>“{n.quote}”</p>

              <dl className="sheet-facts" style={{ marginBottom: 14 }}>
                <dt>보유 효과</dt>
                <dd style={{ color: '#e2e8f0', fontWeight: 600 }}>{npcBonusText(n, nState.level)}</dd>
                {nState.recruited && !maxed && (
                  <>
                    <dt>다음 레벨</dt>
                    <dd style={{ color: '#86efac' }}>{npcBonusText(n, nState.level + 1)}</dd>
                  </>
                )}
                <dt>만렙</dt>
                <dd>{`${rarity.label} 등급 Lv.${maxLevel}`}</dd>
                <dt>전투 역할</dt>
                <dd style={{ color: '#93c5fd' }}>{ROLE_DESC[n.combatRole]}</dd>
                <dt>천직 건물</dt>
                <dd style={{ color: '#6ee7b7' }}>{`${prefBuilding.name} (배치 시 효과 1.5배)`}</dd>
                <dt>현재 상태</dt>
                <dd>
                  <MapPin size={12} style={{ verticalAlign: -2, marginRight: 3 }} />
                  {!nState.recruited
                    ? unlocked
                      ? '미영입 (영입 가능)'
                      : `${worldName(n.unlockZone)} 해금 필요`
                    : assignedBuilding
                      ? `${assignedBuilding.name} 근무 중${assignedBuilding.id === n.preferredBuilding ? ' (천직 1.5배!)' : ''}`
                      : away
                        ? '라이벌 상권에 파견 중 (효과 50%)'
                        : '타운 대기 중 (효과 50%)'}
                </dd>
              </dl>

              {!unlocked ? (
                <div className="sheet-lock">
                  <Lock size={14} /> {`${worldName(n.unlockZone)} 구역에 도달하면 영입할 수 있습니다.`}
                </div>
              ) : !nState.recruited ? (
                <button
                  className="btn-gold wide"
                  disabled={state.gold < n.recruitCost}
                  onClick={() => onRecruitNpc(n.id)}
                >
                  <UserPlus size={15} /> {`길드원 영입 · ${formatNum(n.recruitCost)} G`}
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {maxed ? (
                    <button className="btn-gold wide" disabled>{`만렙 달성 (Lv.${maxLevel})`}</button>
                  ) : (
                    <LevelButtons label="레벨" level={nState.level} max={maxLevel} gold={state.gold} costAt={(l) => getNpcUpgradeCost(n.recruitCost, l)} onUp={(levels) => onUpgradeNpc(n.id, levels)} />
                  )}
                  <div className="btn-group">
                    <button
                      className={`auto-toggle ${inParty ? 'active' : ''}`}
                      style={{ flex: 1, justifyContent: 'center' }}
                      disabled={away || (!inParty && state.party.length >= PARTY_MAX)}
                      onClick={() => onToggleParty(n.id)}
                    >
                      <Swords size={14} /> {inParty ? '출전 중 (빼기)' : `전투 출전 (${state.party.length}/${PARTY_MAX})`}
                    </button>
                    {canSendPref && (
                      <button
                        className="btn-outline"
                        onClick={() => onAssignNpc(n.id, n.preferredBuilding)}
                      >
                        <Hammer size={13} /> 천직 건물 배치
                      </button>
                    )}
                    {assignedBuilding && (
                      <button
                        className="btn-outline"
                        onClick={() => onAssignNpc(n.id, null)}
                      >
                        배치 해제
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </>
  );
};
