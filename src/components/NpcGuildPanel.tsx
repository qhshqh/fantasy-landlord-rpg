import React, { useState } from 'react';
import { ArrowUpCircle, Lock, MapPin, Sparkles, Swords, UserPlus } from 'lucide-react';
import { BUILDINGS, NPCS, RACES, RARITY_META, ZONES } from '../data/gameData';
import { PARTY_MAX } from '../data/rpgData';
import type { RaceId, SaveState } from '../types/game';
import { formatNum, getNpcUpgradeCost } from '../utils/format';
import { isContentUnlocked } from '../utils/rpg';
import { NpcPortrait } from './NpcPortrait';

interface NpcGuildPanelProps {
  state: SaveState;
  onRecruitNpc: (npcId: string) => void;
  onUpgradeNpc: (npcId: string) => void;
  onToggleParty: (npcId: string) => void;
  onAutoAssign: () => void;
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
  onAutoAssign,
}) => {
  const [raceFilter, setRaceFilter] = useState<RaceId | 'all'>('all');

  const filtered = NPCS.filter((n) => raceFilter === 'all' || n.race === raceFilter);
  const recruitedCount = NPCS.filter((n) => state.npcs[n.id]?.recruited).length;

  return (
    <>
      {/* Summary & Race Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <div style={{ fontSize: '0.8rem', color: '#fde68a', fontWeight: 700 }}>
          영입한 동료 {recruitedCount} / {NPCS.length}명 · 전투 파티 {state.party.length} / {PARTY_MAX}명
        </div>
        <button className="btn-gold" disabled={recruitedCount === 0} onClick={onAutoAssign}>
          <Sparkles size={14} /> 영지 자동 배치
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        <button
          className="btn-outline"
          style={
            raceFilter === 'all'
              ? { borderColor: 'var(--gold)', color: 'var(--gold)', background: 'rgba(240,196,92,0.12)' }
              : undefined
          }
          onClick={() => setRaceFilter('all')}
        >
          전체
        </button>
        {(Object.keys(RACES) as RaceId[]).map((r) => (
          <button
            key={r}
            className="btn-outline"
            style={
              raceFilter === r
                ? { borderColor: RACES[r].color, color: RACES[r].color, background: `${RACES[r].color}20` }
                : undefined
            }
            onClick={() => setRaceFilter(r)}
          >
            {RACES[r].name}
          </button>
        ))}
      </div>

      {filtered.map((n) => {
        const nState = state.npcs[n.id];
        const unlocked = isContentUnlocked(state, n.unlockZone);
        const race = RACES[n.race];
        const rarity = RARITY_META[n.rarity];
        const prefBuilding = BUILDINGS.find((b) => b.id === n.preferredBuilding)!;
        const assignedBuilding = nState.assignedBuilding
          ? BUILDINGS.find((b) => b.id === nState.assignedBuilding)
          : null;
        const upgCost = getNpcUpgradeCost(n.recruitCost, nState.level);

        return (
          <div key={n.id} className={`card ${!unlocked ? 'locked' : ''}`}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <NpcPortrait race={n.race} npcId={n.id} size={68} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 900, fontSize: '0.94rem' }}>{n.name}</span>
                  <span
                    className="badge"
                    style={{ color: race.color, background: `${race.color}1e`, border: `1px solid ${race.color}55` }}
                  >
                    {race.name}
                  </span>
                  <span
                    className="badge"
                    style={{ color: rarity.color, background: rarity.bg }}
                  >
                    {rarity.label}
                  </span>
                  {nState.recruited && (
                    <span className="badge badge-gold">Lv.{nState.level}</span>
                  )}
                </div>

                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  {n.title} · <span style={{ color: '#93c5fd' }}>천직: {prefBuilding.name}</span>
                </div>

                <div style={{ fontSize: '0.78rem', color: '#e2e8f0', marginTop: 5, fontWeight: 600 }}>
                  {n.bonusDesc}
                </div>

                <div style={{ fontSize: '0.72rem', color: '#fde68a', fontStyle: 'italic', marginTop: 4 }}>
                  "{n.quote}"
                </div>

                <div className="muted-sm" style={{ marginTop: 4 }}>전투: {ROLE_DESC[n.combatRole]}</div>

                {nState.recruited && (
                  <div style={{ fontSize: '0.72rem', color: assignedBuilding ? '#6ee7b7' : '#fbbf24', marginTop: 5, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} />
                    {assignedBuilding
                      ? `배치 중: ${assignedBuilding.name}${assignedBuilding.id === n.preferredBuilding ? ' (천직 1.5배 적용!)' : ''}`
                      : '미배치 (효과 50% · [내 영지] 지도에서 배치하세요)'}
                  </div>
                )}
              </div>

              <div className="npc-actions">
                {!unlocked ? (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: '0.72rem',
                      color: '#fca5a5',
                      padding: '6px 9px',
                      borderRadius: 8,
                      background: 'rgba(239,68,68,0.12)',
                    }}
                  >
                    <Lock size={12} /> {ZONES[n.unlockZone].name}
                  </div>
                ) : !nState.recruited ? (
                  <button
                    className="btn-gold"
                    disabled={state.gold < n.recruitCost}
                    onClick={() => onRecruitNpc(n.id)}
                  >
                    <UserPlus size={14} /> 영입 · {formatNum(n.recruitCost)}G
                  </button>
                ) : (
                  <button
                    className="btn-gold"
                    disabled={state.gold < upgCost}
                    onClick={() => onUpgradeNpc(n.id)}
                  >
                    <ArrowUpCircle size={14} /> 강화 · {formatNum(upgCost)}G
                  </button>
                )}
                {nState.recruited && (
                  <button
                    className={`auto-toggle ${state.party.includes(n.id) ? 'active' : ''}`}
                    aria-pressed={state.party.includes(n.id)}
                    disabled={!state.party.includes(n.id) && state.party.length >= PARTY_MAX}
                    onClick={() => onToggleParty(n.id)}
                  >
                    <Swords size={13} /> {state.party.includes(n.id) ? '참전 중' : '파티에 넣기'}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
};
