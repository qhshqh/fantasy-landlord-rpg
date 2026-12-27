import React, { useEffect, useState } from 'react';
import { Check, Gem, PlayCircle } from 'lucide-react';
import { NPCS, ZONES } from '../data/gameData';
import { PIECES_PER_CONTRACT } from '../data/estateData';
import { CHEST_GEMS } from '../data/rpgData';
import type { AdBoostKind, DerivedStats, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum, getNpcMaxLevel } from '../utils/format';
import { GameIcon } from './GameIcon';

interface Props {
  state: SaveState;
  stats: DerivedStats;
  actions: GameActions;
}

const AD_BOOSTS: { kind: AdBoostKind; title: string; desc: string; color: string; icon: string }[] = [
  { kind: 'goldRush', title: '황금 러시 (10분)', desc: '모든 건물 월세 & 몬스터 골드 2배', color: '#facc15', icon: 'ui-gold' },
  { kind: 'frenzy', title: '전투 광폭화 (10분)', desc: '공격력 +45%, 공격속도 +35%', color: '#fb7185', icon: 'skill-berserker' },
  { kind: 'freeGems', title: '무료 보석 상자', desc: '보석 +20개 즉시 지급', color: '#38bdf8', icon: 'ui-gem' },
];

export const ShopPanel: React.FC<Props> = ({ state, stats, actions }) => {
  const allNpcsMaxed = NPCS.every((n) => state.npcs[n.id].recruited && state.npcs[n.id].level >= getNpcMaxLevel(n));
  const [now, setNow] = useState(Date.now);
  const [watching, setWatching] = useState<AdBoostKind | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const triggerAd = (kind: AdBoostKind) => {
    if (state.shop.adFree) {
      actions.claimAdBoost(kind);
      return;
    }
    setWatching(kind);
    setTimeout(() => {
      actions.claimAdBoost(kind);
      setWatching(null);
    }, 900);
  };

  const warpGold = Math.max(1500, Math.floor(stats.totalRentPerSec * 1800));

  return (
    <div className="list-rows shop">
      {/* 1. Rewarded Ad / Free Daily Boosts */}
      <div className="section-title">
        <span>무료 버프 & 보상 {state.shop.adFree && <span className="badge badge-match">광고 제거 적용 중</span>}</span>
      </div>
      {AD_BOOSTS.map((b) => {
        const leftMs = Math.max(0, (state.shop.adCooldowns[b.kind] ?? 0) - now);
        const leftSec = Math.ceil(leftMs / 1000);
        const ready = leftSec <= 0;
        const busy = watching === b.kind;

        return (
          <div key={b.kind} className="card row-between">
            <GameIcon name={b.icon} size={54} />
            <div className="grow">
              <b style={{ color: b.color }}>{b.title}</b>
              <div className="muted-sm">{b.desc}</div>
            </div>
            <button
              className="btn-gold"
              disabled={!ready || watching !== null}
              onClick={() => triggerAd(b.kind)}
            >
              {busy ? (
                '보상 수령 중...'
              ) : !ready ? (
                `${Math.floor(leftSec / 60)}:${String(leftSec % 60).padStart(2, '0')}`
              ) : (
                <>
                  <PlayCircle size={14} /> {state.shop.adFree ? '즉시 받기' : '광고 보고 받기'}
                </>
              )}
            </button>
          </div>
        );
      })}

      {/* 2. Gem Shop (Summon / Time Warp / Chest) */}
      <div className="section-title">
        <span>보석 상점</span>
        <span className="badge badge-gold">
          <Gem size={12} /> {formatNum(state.gems)}
        </span>
      </div>

      <div className="card row-between">
        <GameIcon name="ui-npcs" size={54} />
        <div className="grow">
          <b className="gold-text">
            다종족 영웅 계약서
          </b>
          <div className="muted-sm">미영입 길드원 1명 즉시 영입 (전원 보유 시 만렙이 아닌 길드원 1명 Lv.+1)</div>
        </div>
        <div className="price-stack">
          <button className="btn-gold" disabled={state.gems < 40 || allNpcsMaxed} onClick={() => actions.summonNpcContract()}>
            <GameIcon name="ui-gem" size={18} /> 40
          </button>
          {state.consumables.contract > 0 && (
            <button className="btn-outline" disabled={state.consumables.contract < PIECES_PER_CONTRACT || allNpcsMaxed} onClick={() => actions.summonNpcContract(true)}>
              <GameIcon name="item-contract" size={18} /> {state.consumables.contract} / {PIECES_PER_CONTRACT}
            </button>
          )}
        </div>
      </div>

      <div className="card row-between">
        <GameIcon name="relic-hourglass" size={54} />
        <div className="grow">
          <b style={{ color: '#fde047' }}>
            황금 시계 (30분 월세)
          </b>
          <div className="muted-sm">즉시 +{formatNum(warpGold)} G 획득</div>
        </div>
        <button className="btn-gold" disabled={state.gems < 25} onClick={actions.buyTimeWarp}>
          <GameIcon name="ui-gem" size={18} /> 25
        </button>
      </div>

      <div className="card row-between">
        <GameIcon name="ui-chest" size={54} />
        <div className="grow">
          <b style={{ color: '#c084fc' }}>
            고급 장비 보급 상자
          </b>
          <div className="muted-sm">희귀~전설 등급 장비 1개 즉시 획득</div>
        </div>
        <button className="btn-gold" disabled={state.gems < CHEST_GEMS} onClick={actions.openChest}>
          <GameIcon name="ui-gem" size={18} /> {CHEST_GEMS}
        </button>
      </div>

      {/* 3. BM Packages (Prototype / Test Mode) */}
      <div className="section-title">
        <span>프리미엄 패키지 & 정액권</span>
        <span className="muted-sm">프로토타입 테스트</span>
      </div>

      <div
        className="card row-between"
        style={{ borderColor: state.shop.monthlyPass ? 'rgba(52,211,153,0.55)' : 'var(--gold)' }}
      >
        <GameIcon name="relic-seal" size={54} />
        <div className="grow">
          <b style={{ color: '#6ee7b7' }}>
            건물주 편의 정액권 (30일)
          </b>
          <div className="muted-sm">
            <b>자동 스킬 · 상자 연속 자동 개봉 해금</b> · 즉시 보석 +120 · 매일 보석 +30 · 월세 +10% · 경험치 +15%
          </div>
        </div>
        {state.shop.monthlyPass ? (
          state.shop.lastMonthlyGemDay === new Date().toISOString().slice(0, 10) ? (
            <span className="badge badge-match">
              <Check size={12} /> 구독 중
            </span>
          ) : (
            <button className="btn-gold" onClick={actions.claimMonthlyGems}>
              일일 보석 +30
            </button>
          )
        ) : (
          <button className="btn-gold" onClick={() => actions.buyBmPack('monthlyPass')}>
            ₩5,900/월
          </button>
        )}
      </div>

      <div className="card row-between" style={{ borderColor: state.shop.adFree ? 'rgba(52,211,153,0.5)' : 'var(--border-gold)' }}>
        <GameIcon name="relic-crown" size={54} />
        <div className="grow">
          <b className="gold-text">
            광고 제거 영구 패스
          </b>
          <div className="muted-sm">모든 광고 보상 즉시 수령 · 영구 월세 +15% · 보석 +100</div>
        </div>
        {state.shop.adFree ? (
          <span className="badge badge-match">
            <Check size={12} /> 보유 중
          </span>
        ) : (
          <button className="btn-gold" onClick={() => actions.buyBmPack('adFree')}>
            ₩6,900
          </button>
        )}
      </div>

      <div className="card row-between">
        <GameIcon name="ui-hero" size={54} />
        <div className="grow">
          <b style={{ color: '#fb923c' }}>
            초보 건물주 스타터 팩 (1회)
          </b>
          <div className="muted-sm">보석 +300 · 초기 자금 지원 · 영구 공격력 +20%</div>
        </div>
        {state.shop.starterPack ? (
          <span className="badge badge-match">
            <Check size={12} /> 구매 완료
          </span>
        ) : (
          <button className="btn-gold" onClick={() => actions.buyBmPack('starterPack')}>
            ₩2,900
          </button>
        )}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row-between">
          <div>
            <b style={{ color: '#d8b4fe' }}>건물주 성장 패스 (보스 정복 보상)</b>
            <div className="muted-sm">즉시 보석 +150 · 구역 보스 처치마다 대량 보석 + 고급 장비!</div>
          </div>
          {state.shop.growthPass ? (
            <span className="badge badge-synergy">활성화됨</span>
          ) : (
            <button className="btn-gold" onClick={() => actions.buyBmPack('growthPass')}>
              ₩9,900
            </button>
          )}
        </div>

        <div className="two-col">
          {ZONES.map((z) => {
            const cleared = state.difficulty > 0 || state.bossesDefeated.includes(z.id);
            const claimed = state.shop.growthClaimed.includes(z.id);
            const gems = 60 + z.id * 25;
            return (
              <div
                key={z.id}
                style={{
                  padding: '7px 9px',
                  borderRadius: 9,
                  background: 'rgba(10, 12, 20, 0.55)',
                  border: `1px solid ${claimed ? 'rgba(52,211,153,0.4)' : 'rgba(255,255,255,0.08)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  fontSize: '0.74rem',
                }}
              >
                <div>
                  <b>{z.id + 1}구역 보스</b>
                  <div className="muted-sm">보석 +{gems} · 상자</div>
                </div>
                {claimed ? (
                  <span className="badge badge-match">완료</span>
                ) : (
                  <button
                    className="btn-outline"
                    disabled={!state.shop.growthPass || !cleared}
                    onClick={() => actions.claimGrowthTier(z.id)}
                  >
                    {cleared ? '받기' : '미달성'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
