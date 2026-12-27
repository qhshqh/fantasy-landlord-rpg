import React, { useEffect, useState, type CSSProperties } from 'react';
import { Check, Lock, PlayCircle } from 'lucide-react';
import { ZONES } from '../data/gameData';
import { PIECES_PER_CONTRACT } from '../data/estateData';
import { CHEST_GEMS, difficultyName } from '../data/rpgData';
import { DAILY_GIFT, GEM_PACKS, GOODS, GROWTH_PASSES, growthGems, MONTHLY_DAILY_GEMS, MONTHLY_DAYS, MONTHLY_RENEW_DAYS, PACKS, type Good } from '../data/shopData';
import { art } from '../data/townData';
import { isWebPortal, requestRewardedAd } from '../platform/sdk';
import type { AdBoostKind, DerivedStats, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum } from '../utils/format';
import { contractPool, isWorldCleared, worldPower } from '../utils/rpg';
import { goodsLeft, monthlyDaysLeft, monthlyGemsReady, passClaims } from '../utils/shop';
import { GameIcon } from './GameIcon';

interface Props {
  state: SaveState;
  stats: DerivedStats;
  actions: GameActions;
}

const AD_BOOSTS: { kind: AdBoostKind; title: string; desc: string; color: string; icon: string }[] = [
  { kind: 'goldRush', title: '황금 러시', desc: isWebPortal ? '15분간 월세와 골드 2배' : '10분간 월세와 골드 2배', color: '#facc15', icon: 'goods-goldrush' },
  { kind: 'frenzy', title: '전투 광폭화', desc: isWebPortal ? '15분간 공격력 +45% · 공속 +35%' : '10분간 공격력 +45% · 공속 +35%', color: '#fb7185', icon: 'goods-frenzy' },
  { kind: 'freeGems', title: '무료 다이아', desc: '바로 쓰는 다이아 +20', color: '#38bdf8', icon: 'gems-1' },
];

const ALL_CATEGORIES = [
  { id: 'free', name: '무료', icon: 'goods-gift', hello: '어서 와요! 오늘의 선물부터 챙겨 가세요.' },
  { id: 'gems', name: '다이아', icon: 'gems-2', hello: '반짝이는 건 많을수록 좋죠. 첫 구매는 두 배로 드려요!' },
  { id: 'spend', name: '교환소', icon: 'goods-contract', hello: '다이아만 주면 뭐든 구해 드려요. 재료는 매일 새로 들어와요.' },
  { id: 'packs', name: '패키지', icon: 'goods-chest', hello: '정액권은 30일, 나머지는 한 번 사면 평생이에요.' },
  { id: 'pass', name: '성장 패스', icon: 'relic-crown', hello: '보스를 잡을 때마다 상을 드릴게요!' },
] as const;
const CATEGORIES = isWebPortal
  ? ALL_CATEGORIES.filter((c) => c.id !== 'gems' && c.id !== 'packs')
  : ALL_CATEGORIES;
const won = (n: number) => `₩${n.toLocaleString('ko-KR')}`;

export const ShopPanel: React.FC<Props> = ({ state, stats, actions }) => {
  const nobodyLeft = contractPool(state).length === 0;
  const [category, setCategory] = useState<(typeof ALL_CATEGORIES)[number]['id']>('free');
  const [pass, setPass] = useState(Math.min(GROWTH_PASSES.length - 1, state.difficulty));
  const [now, setNow] = useState(Date.now);
  const [watching, setWatching] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const triggerAd = async (kind: AdBoostKind) => {
    setWatching(kind);
    const ok = await requestRewardedAd(state.shop.adFree);
    setWatching(null);
    if (ok) actions.claimAdBoost(kind);
  };

  const triggerPassDouble = async (world: number) => {
    setWatching(`pass-${world}`);
    const ok = await requestRewardedAd(state.shop.adFree);
    setWatching(null);
    if (ok) actions.claimGrowthTier(world, true);
  };

  const warpGold = Math.max(1500, Math.floor(stats.totalRentPerSec * 1800));

  const buyable = (good: Good) => goodsLeft(state, good, now) > 0 && state.gems >= good.cost;
  const giftLeft = goodsLeft(state, DAILY_GIFT, now) > 0;
  const monthlyDays = monthlyDaysLeft(state, now);
  const passDef = GROWTH_PASSES[pass];
  const passOwned = isWebPortal ? pass <= state.difficulty : state.shop.growthPasses.includes(pass);
  const passWorlds = ZONES.map((z) => worldPower(pass, z.id));

  return (
    <div className="shop">
      <div className="shop-hero" style={{ '--art': `url(${art.shop('hero')})` } as CSSProperties}>
        <p key={category}>
          <small>홍연</small>
          {CATEGORIES.find((c) => c.id === category)!.hello}
        </p>
      </div>
      <nav className="shop-tabs" aria-label="상점 분류">
        {CATEGORIES.map((c) => (
          <button key={c.id} aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
            <GameIcon name={c.icon} size={36} />
            {c.name}
            {((c.id === 'free' && giftLeft) || (c.id === 'packs' && monthlyGemsReady(state, now))) && <span className="tab-dot">!</span>}
          </button>
        ))}
      </nav>
      {!isWebPortal && (category === 'gems' || category === 'packs' || category === 'pass') && <div className="shop-note">시험판입니다. 실제 결제 없이 바로 지급됩니다.</div>}

      {category === 'free' && (
        <>
          <div className="shop-feature gift">
            <GameIcon name={DAILY_GIFT.icon} size={104} />
            <div className="grow">
              <small>매일 자정에 새로 도착</small>
              <b>{DAILY_GIFT.name}</b>
              <p>{DAILY_GIFT.desc}</p>
              <button className="btn-gold" disabled={!giftLeft} onClick={() => actions.buyGood(DAILY_GIFT)}>
                {giftLeft ? '무료로 받기' : '내일 또 만나요'}
              </button>
            </div>
          </div>
          <h3 className="shop-title">
            보너스 {state.shop.adFree && <span className="badge badge-match">광고 제거 적용 중</span>}
          </h3>
          <div className="shop-grid three">
            {AD_BOOSTS.map((b) => {
              const leftSec = Math.ceil(Math.max(0, (state.shop.adCooldowns[b.kind] ?? 0) - now) / 1000);
              return (
                <div key={b.kind} className="ware" style={{ '--tint': b.color } as CSSProperties}>
                  <GameIcon name={b.icon} size={84} />
                  <b>{b.title}</b>
                  <p>{b.desc}</p>
                  <button className="btn-gold" disabled={leftSec > 0 || watching !== null} onClick={() => triggerAd(b.kind)}>
                    {watching === b.kind ? (
                      '받는 중...'
                    ) : leftSec > 0 ? (
                      `${Math.floor(leftSec / 60)}:${String(leftSec % 60).padStart(2, '0')}`
                    ) : (
                      <>
                        <PlayCircle size={14} /> {state.shop.adFree ? '바로 받기' : '광고 보기'}
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {category === 'gems' && (
        <div className="gem-packs">
          {GEM_PACKS.map((p) => {
            const total = p.gems + p.bonus;
            const first = !state.shop.gemPacksBought.includes(p.id);
            return (
            <button key={p.id} className="gem-pack" onClick={() => actions.buyGems(p.id)}>
              {first && <span className="gem-tag">첫 구매 1+1</span>}
              {p.bonus > 0 && <span className="gem-bonus">+{Math.round((p.bonus / p.gems) * 100)}%</span>}
              <GameIcon name={`gems-${p.id}`} size={104} />
              <span className="muted-sm">{p.name}</span>
              <b>
                {first && <s>{total.toLocaleString('ko-KR')}</s>} {(first ? total * 2 : total).toLocaleString('ko-KR')}개
              </b>
              <span className="btn-gold">{won(p.won)}</span>
            </button>
            );
          })}
        </div>
      )}

      {category === 'spend' && (
        <>
          <div className="shop-feature contract">
            <GameIcon name="goods-contract" size={104} />
            <div className="grow">
              <small>지금 열린 구역에서 1명</small>
              <b>길드원 계약서</b>
              <p>바로 영입해요. 모두 영입했으면 한 명의 레벨이 1 올라요.</p>
              <div className="btn-group">
                <button className="btn-gold" disabled={state.gems < 40 || nobodyLeft} onClick={() => actions.summonNpcContract()}>
                  <GameIcon name="ui-gem" size={18} /> 40
                </button>
                {state.consumables.contract > 0 && (
                  <button className="btn-outline" disabled={state.consumables.contract < PIECES_PER_CONTRACT || nobodyLeft} onClick={() => actions.summonNpcContract(true)}>
                    <GameIcon name="item-contract" size={18} /> {state.consumables.contract} / {PIECES_PER_CONTRACT}
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="shop-grid">
            <Ware icon="goods-clock" name="황금 시계" desc={`월세 30분치 +${formatNum(warpGold)}G`} cost={25} disabled={state.gems < 25} onBuy={actions.buyTimeWarp} />
            <Ware icon="goods-chest" name="고급 장비 상자" desc="희귀~전설 장비 1개" cost={CHEST_GEMS} disabled={state.gems < CHEST_GEMS} onBuy={actions.openChest} />
          </div>
          <h3 className="shop-title">
            오늘의 재료 <small>자정에 다시 채워져요</small>
          </h3>
          <div className="shop-grid three">
            {GOODS.map((g) => (
              <Ware key={g.id} icon={g.icon} name={g.name} desc={g.desc} cost={g.cost} left={goodsLeft(state, g, now)} limit={g.limit} disabled={!buyable(g)} onBuy={() => actions.buyGood(g)} />
            ))}
          </div>
        </>
      )}

      {category === 'packs' &&
        PACKS.map((p) => (
          <div key={p.id} className="pack" style={{ '--art': `url(${art.shop(p.id)})`, '--tint': p.color } as CSSProperties}>
            <b>{p.name}</b>
            <ul>
              {p.perks.map((perk) => (
                <li key={perk}>{perk}</li>
              ))}
            </ul>
            {p.id === 'monthlyPass' ? (
              <div className="btn-group">
                {monthlyDays > 0 && <span className="badge badge-match">{monthlyDays}일 남음</span>}
                {monthlyGemsReady(state, now) && (
                  <button className="btn-gold" onClick={actions.claimMonthlyGems}>
                    오늘의 다이아 +{MONTHLY_DAILY_GEMS} 받기
                  </button>
                )}
                {monthlyDays <= MONTHLY_RENEW_DAYS && (
                  <button className="btn-gold" onClick={() => actions.buyBmPack(p.id)}>
                    {won(p.won)} / {MONTHLY_DAYS}일{monthlyDays > 0 && ' 연장'}
                  </button>
                )}
              </div>
            ) : !state.shop[p.id] ? (
              <button className="btn-gold" onClick={() => actions.buyBmPack(p.id)}>
                {won(p.won)}
              </button>
            ) : (
              <span className="badge badge-match">
                <Check size={12} /> 보유 중
              </span>
            )}
          </div>
        ))}

      {category === 'pass' && (
        <>
          <nav className="pass-tabs" aria-label="성장 패스 난이도">
            {GROWTH_PASSES.map((p, d) => (
              <button key={p.won} aria-pressed={pass === d} style={{ '--tint': p.tint } as CSSProperties} onClick={() => setPass(d)}>
                {difficultyName(d)}
                {passClaims(state, d).length > 0 && <span className="tab-dot">{passClaims(state, d).length}</span>}
              </button>
            ))}
          </nav>
          <div key={pass} className="pack" style={{ '--art': `url(${art.shop(`pass-${pass}`)})`, '--tint': passDef.tint } as CSSProperties}>
            <b>{difficultyName(pass)} {isWebPortal ? '무료 보스 보상' : '성장 패스'}</b>
            <ul>
              {!isWebPortal && <li>즉시 다이아 +{passDef.gems}</li>}
              <li>구역 보스마다 다이아와 고급 장비</li>
              <li>{isWebPortal ? '광고 시청 시 다이아 2배 수령 가능!' : `모두 받으면 다이아 ${(passWorlds.reduce((sum, w) => sum + growthGems(w), passDef.gems)).toLocaleString('ko-KR')}개`}</li>
            </ul>
            {passOwned ? (
              <span className="badge badge-match">
                <Check size={12} /> {isWebPortal ? '무료 개방' : '보유 중'}
              </span>
            ) : isWebPortal ? (
              <span className="badge badge-gold">{difficultyName(pass)}에 도착하면 열려요</span>
            ) : (
              <button className="btn-gold" disabled={pass > state.difficulty} onClick={() => actions.buyGrowthPass(pass)}>
                {pass > state.difficulty ? `${difficultyName(pass)}에 도착하면 열려요` : won(passDef.won)}
              </button>
            )}
          </div>
          <ol className="pass-track">
            {passWorlds.map((w, i) => {
              const cleared = isWorldCleared(state, w);
              const claimed = state.shop.growthClaimed.includes(w);
              const { name, boss } = ZONES[i];
              return (
                <li key={w} className={claimed ? 'claimed' : cleared ? 'cleared' : ''}>
                  <i>{claimed ? <Check size={18} /> : i + 1}</i>
                  <img src={art.monster(boss.name)} alt="" />
                  <div className="grow">
                    <b>{name}</b>
                    <small>{boss.name} 처치</small>
                  </div>
                  <span className="pass-prize">
                    <GameIcon name="ui-gem" size={24} /> {growthGems(w)}
                    <GameIcon name="goods-chest" size={28} />
                  </span>
                  {claimed ? (
                    <span className="badge badge-match">완료</span>
                  ) : !cleared || !passOwned ? (
                    <button className="btn-outline" disabled>
                      <Lock size={14} aria-label="미달성" />
                    </button>
                  ) : isWebPortal ? (
                    <div className="btn-group" style={{ gap: 4 }}>
                      <button className="btn-outline" disabled={watching !== null} onClick={() => actions.claimGrowthTier(w, false)}>
                        받기
                      </button>
                      <button className="btn-gold" disabled={watching !== null} onClick={() => void triggerPassDouble(w)}>
                        <PlayCircle size={12} /> {watching === `pass-${w}` ? '...' : '2배'}
                      </button>
                    </div>
                  ) : (
                    <button className="btn-gold" onClick={() => actions.claimGrowthTier(w, false)}>
                      받기
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
};

interface WareProps {
  icon: string;
  name: string;
  desc: string;
  cost: number;
  left?: number;
  limit?: number;
  disabled: boolean;
  onBuy: () => void;
}
const Ware = ({ icon, name, desc, cost, left, limit, disabled, onBuy }: WareProps) => (
  <div className={`ware ${left === 0 ? 'sold' : ''}`}>
    {limit !== undefined && (
      <span className="ware-left">
        {left}/{limit}
      </span>
    )}
    <GameIcon name={icon} size={limit === undefined ? 96 : 70} />
    <b>{name}</b>
    <p>{desc}</p>
    <button className="btn-gold" disabled={disabled} onClick={onBuy}>
      {left === 0 ? (
        '품절'
      ) : (
        <>
          <GameIcon name="ui-gem" size={18} /> {cost}
        </>
      )}
    </button>
  </div>
);
