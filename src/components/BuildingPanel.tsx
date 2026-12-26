import React, { useState } from 'react';
import { Building2, Lock, Plus, Sparkles, TrendingUp, Users, X } from 'lucide-react';
import { BUILDINGS, NPCS, RACES, ZONES } from '../data/gameData';
import type { BuildingId, DerivedStats, SaveState } from '../types/game';
import { formatNum, getBuildingCost, getBuildingUnlockedSlots } from '../utils/format';
import { NpcPortrait } from './NpcPortrait';

interface BuildingPanelProps {
  state: SaveState;
  stats: DerivedStats;
  onUpgradeBuilding: (id: BuildingId) => void;
  onAssignNpc: (npcId: string, buildingId: BuildingId | null) => void;
}

export const BuildingPanel: React.FC<BuildingPanelProps> = ({
  state,
  stats,
  onUpgradeBuilding,
  onAssignNpc,
}) => {
  const [pickingBuilding, setPickingBuilding] = useState<BuildingId | null>(null);

  const recruitedNpcs = NPCS.filter((n) => state.npcs[n.id]?.recruited);

  return (
    <>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '6px 10px',
          background: 'rgba(240, 196, 92, 0.08)',
          border: '1px solid rgba(240, 196, 92, 0.25)',
          borderRadius: 10,
          fontSize: '0.78rem',
          color: '#fde68a',
        }}
      >
        <span>
          <Sparkles size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
          팁: 같은 건물에 <b>서로 다른 종족 NPC</b>를 배치하면 <b>다종족 상권 보너스(+20%/종족)</b>가 발동합니다!
        </span>
      </div>

      {BUILDINGS.map((b) => {
        const bState = state.buildings[b.id];
        const unlocked = state.maxUnlockedZone >= b.unlockZone;
        const cost = getBuildingCost(b.id, bState.level);
        const canAfford = state.gold >= cost;
        const rent = stats.buildingRents[b.id] ?? 0;
        const syn = stats.buildingSynergies[b.id];
        const unlockedSlots = getBuildingUnlockedSlots(b.id, bState.level);

        return (
          <div key={b.id} className={`card ${!unlocked ? 'locked' : ''}`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <Building2 size={17} color={b.accentColor} />
                  <span style={{ fontWeight: 800, fontSize: '0.96rem' }}>{b.name}</span>
                  <span className="badge badge-gold">Lv.{bState.level}</span>
                  {syn.raceBonusPct > 0 && (
                    <span className="badge badge-synergy">
                      <Users size={11} /> 다종족 +{syn.raceBonusPct}%
                    </span>
                  )}
                  {syn.matchCount > 0 && (
                    <span className="badge badge-match">천직 x{syn.matchCount}</span>
                  )}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3 }}>
                  {b.subtitle}
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginTop: 7,
                    fontSize: '0.78rem',
                  }}
                >
                  <span style={{ color: '#facc15', fontWeight: 700 }}>
                    월세: {formatNum(rent)} G/초
                  </span>
                  <span style={{ color: '#6ee7b7', fontWeight: 600 }}>• {b.passiveDesc}</span>
                </div>
              </div>

              <div>
                {!unlocked ? (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: '0.74rem',
                      color: '#fca5a5',
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                    }}
                  >
                    <Lock size={13} /> {ZONES[b.unlockZone].name} 해금
                  </div>
                ) : (
                  <button
                    className="btn-gold"
                    disabled={!canAfford}
                    onClick={() => onUpgradeBuilding(b.id)}
                    style={{ minWidth: 112 }}
                  >
                    <TrendingUp size={14} />
                    {bState.level === 0 ? '매입' : '증축'} · {formatNum(cost)}G
                  </button>
                )}
              </div>
            </div>

            {/* NPC Tenant Slots */}
            {unlocked && bState.level > 0 && (
              <div className="npc-slots-row">
                {Array.from({ length: b.maxSlots }).map((_, idx) => {
                  const slotUnlocked = idx < unlockedSlots;
                  const npcId = bState.assignedNpcIds[idx];
                  const npcDef = npcId ? NPCS.find((n) => n.id === npcId) : null;
                  const isPreferred = npcDef && npcDef.preferredBuilding === b.id;

                  if (!slotUnlocked) {
                    const reqLv = idx === 1 ? 4 : 10;
                    return (
                      <div
                        key={idx}
                        className="npc-slot"
                        style={{ opacity: 0.45, cursor: 'default' }}
                        title={`건물 Lv.${reqLv} 달성 시 슬롯 해금`}
                      >
                        <Lock size={14} color="#94a3b8" />
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          Lv.{reqLv} 슬롯
                        </span>
                      </div>
                    );
                  }

                  if (npcDef) {
                    const race = RACES[npcDef.race];
                    return (
                      <div
                        key={idx}
                        className={`npc-slot filled ${isPreferred ? 'matched' : ''}`}
                        onClick={() => setPickingBuilding(b.id)}
                        title={`"${npcDef.quote}" — 클릭하여 변경`}
                      >
                        <NpcPortrait race={npcDef.race} size={34} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4 }}>
                            {npcDef.name}
                            {isPreferred && <span style={{ color: '#34d399', fontSize: '0.66rem' }}>★1.5x</span>}
                          </div>
                          <div style={{ fontSize: '0.67rem', color: race.color, fontWeight: 700 }}>
                            {race.name} · Lv.{state.npcs[npcDef.id].level}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={idx}
                      className="npc-slot"
                      onClick={() => setPickingBuilding(b.id)}
                    >
                      <Plus size={15} color="#f0c45c" />
                      <span style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>종족 NPC 배치</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* NPC Assignment Modal */}
      {pickingBuilding && (
        <div className="modal-backdrop" onClick={() => setPickingBuilding(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <div style={{ fontWeight: 900, fontSize: '1.02rem', color: '#ffe49c' }}>
                  {BUILDINGS.find((x) => x.id === pickingBuilding)?.name} — NPC 배치
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  천직 건물 배치 시 효과 1.5배 · 다른 종족 조합 시 다종족 보너스!
                </div>
              </div>
              <button className="icon-btn" onClick={() => setPickingBuilding(null)}>
                <X size={16} />
              </button>
            </div>

            {recruitedNpcs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                아직 고용한 NPC가 없습니다.<br />
                <b>[종족 NPC]</b> 탭에서 동료를 먼저 영입해 주세요!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {recruitedNpcs.map((n) => {
                  const nState = state.npcs[n.id];
                  const isHere = nState.assignedBuilding === pickingBuilding;
                  const isPref = n.preferredBuilding === pickingBuilding;
                  const race = RACES[n.race];
                  const curBuildingName = nState.assignedBuilding
                    ? BUILDINGS.find((x) => x.id === nState.assignedBuilding)?.name
                    : null;

                  return (
                    <div
                      key={n.id}
                      className="card"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        borderColor: isHere ? 'rgba(240,196,92,0.7)' : isPref ? 'rgba(52,211,153,0.45)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <NpcPortrait race={n.race} size={42} />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>{n.name}</span>
                            <span style={{ fontSize: '0.72rem', color: race.color, fontWeight: 700 }}>
                              [{race.name}]
                            </span>
                            {isPref && <span className="badge badge-match">천직 1.5배!</span>}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: '#cbd5e1', marginTop: 2 }}>{n.bonusDesc}</div>
                          {curBuildingName && !isHere && (
                            <div style={{ fontSize: '0.68rem', color: '#fbbf24', marginTop: 2 }}>
                              현재 배치: {curBuildingName}
                            </div>
                          )}
                        </div>
                      </div>

                      {isHere ? (
                        <button
                          className="btn-outline"
                          onClick={() => onAssignNpc(n.id, null)}
                        >
                          배치 해제
                        </button>
                      ) : (
                        <button
                          className="btn-gold"
                          onClick={() => {
                            onAssignNpc(n.id, pickingBuilding);
                            setPickingBuilding(null);
                          }}
                        >
                          배치하기
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
