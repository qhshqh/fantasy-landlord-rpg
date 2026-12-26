import React from 'react';
import { Compass, Flame, Shield, Sparkles, Sword } from 'lucide-react';
import { EQUIPMENT_META, ZONES } from '../data/gameData';
import type { DerivedStats, EquipSlot, SaveState } from '../types/game';
import { formatNum, getEquipCost, getEquipTierName } from '../utils/format';

interface RpgUpgradePanelProps {
  state: SaveState;
  stats: DerivedStats;
  onUpgradeEquip: (slot: EquipSlot) => void;
  onSelectZone: (zoneId: number) => void;
}

const SLOT_ICONS: Record<EquipSlot, React.ReactNode> = {
  weapon: <Sword size={18} color="#f59e0b" />,
  armor: <Shield size={18} color="#38bdf8" />,
  ring: <Sparkles size={18} color="#c084fc" />,
  cloak: <Flame size={18} color="#34d399" />,
};

export const RpgUpgradePanel: React.FC<RpgUpgradePanelProps> = ({
  state,
  stats,
  onUpgradeEquip,
  onSelectZone,
}) => {
  return (
    <>
      {/* Hero Stats Overview */}
      <div className="card" style={{ background: 'rgba(13, 16, 26, 0.8)' }}>
        <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#ffe49c', marginBottom: 8 }}>
          영주 전투 & 경영 종합 능력치
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            fontSize: '0.78rem',
          }}
        >
          <div>
            <span style={{ color: 'var(--text-muted)' }}>공격력: </span>
            <b style={{ color: '#fbbf24' }}>{formatNum(stats.atk)}</b>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>최대 HP: </span>
            <b style={{ color: '#4ade80' }}>{formatNum(stats.maxHp)}</b>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>HP 회복: </span>
            <b style={{ color: '#34d399' }}>+{formatNum(stats.hpRegen)}/초</b>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>치명타율: </span>
            <b style={{ color: '#f472b6' }}>{stats.critRate.toFixed(1)}%</b>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>치명 피해: </span>
            <b style={{ color: '#fb7185' }}>{stats.critDmg.toFixed(0)}%</b>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>공격 속도: </span>
            <b style={{ color: '#38bdf8' }}>{stats.atkSpeed.toFixed(2)}/초</b>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>스킬 배율: </span>
            <b style={{ color: '#c084fc' }}>{Math.round(stats.skillDmgMult * 100)}%</b>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>골드 배율: </span>
            <b style={{ color: '#facc15' }}>{Math.round(stats.goldGainMult * 100)}%</b>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>처치 몬스터: </span>
            <b>{formatNum(state.monstersKilled)}</b>
          </div>
        </div>
      </div>

      {/* Equipment Upgrades */}
      <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#e2e8f0', marginTop: 2 }}>
        장비 강화
      </div>
      {(Object.keys(EQUIPMENT_META) as EquipSlot[]).map((slot) => {
        const meta = EQUIPMENT_META[slot];
        const lv = state.equipment[slot];
        const cost = getEquipCost(slot, lv);
        const tierName = getEquipTierName(slot, lv);
        const canAfford = state.gold >= cost;

        return (
          <div
            key={slot}
            className="card"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {SLOT_ICONS[slot]}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>{tierName}</span>
                  <span className="badge badge-gold">+{lv}</span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  {meta.name} · {meta.statDesc}
                </div>
              </div>
            </div>

            <button
              className="btn-gold"
              disabled={!canAfford}
              onClick={() => onUpgradeEquip(slot)}
            >
              강화 · {formatNum(cost)}G
            </button>
          </div>
        );
      })}

      {/* Zone Travel Selector */}
      <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#e2e8f0', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
        <Compass size={16} color="#f0c45c" /> 모험 구역 이동 (보스 처치 시 다음 구역 & 건물 해금)
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
        {ZONES.map((z) => {
          const unlocked = z.id <= state.maxUnlockedZone;
          const active = z.id === state.currentZone;
          const bossCleared = state.bossesDefeated.includes(z.id);

          return (
            <button
              key={z.id}
              className="card"
              disabled={!unlocked}
              onClick={() => onSelectZone(z.id)}
              style={{
                textAlign: 'left',
                cursor: unlocked ? 'pointer' : 'not-allowed',
                opacity: unlocked ? 1 : 0.45,
                borderColor: active ? 'var(--gold)' : undefined,
                background: active ? 'rgba(240,196,92,0.12)' : undefined,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 800, fontSize: '0.84rem', color: active ? '#ffe49c' : '#f1f5f9' }}>
                  {z.id + 1}. {z.name}
                </span>
                {bossCleared && <span style={{ fontSize: '0.68rem', color: '#34d399', fontWeight: 800 }}>정복 완료</span>}
              </div>
              <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: 3 }}>
                보스: {z.boss.name}
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
};
