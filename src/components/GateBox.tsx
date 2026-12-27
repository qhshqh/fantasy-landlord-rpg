import { Repeat } from 'lucide-react';
import { isWebPortal } from '../platform/sdk';
import { RARITY_META } from '../data/gameData';
import { BOX_LEVELS, CONSUMABLES } from '../data/estateData';
import type { SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import type { BoxPrize } from '../utils/estate';
import { boxLevel, scoreGainPct } from '../utils/estate';
import { formatNum, hasMonthlyPass } from '../utils/format';
import { itemName, sellPrice } from '../utils/rpg';
import { GameIcon } from './GameIcon';
import { ItemDetail } from './ItemDetail';

interface BoxProps {
  state: SaveState;
  actions: GameActions;
}

/** The big button under the fight. While an item waits, the next tap is on its card instead. */
export function BoxButton({ state, actions }: BoxProps) {
  const level = boxLevel(state.boxesOpened);
  const next = BOX_LEVELS[level];
  const autoBox = state.autoBox && (isWebPortal || hasMonthlyPass(state));
  return (
    <div className="box-bar">
      <button className="btn-gold box-open" disabled={state.gateBoxes < 1 || state.boxItem !== null} onClick={actions.openBox}>
        <GameIcon name="ui-box" size={36} />
        <span>
          전리품 상자 열기 <b>{formatNum(state.gateBoxes)}</b>
          <small>
            상자 Lv.{level}
            {next ? ` · 다음까지 ${next - state.boxesOpened}개` : ' (최고)'}
          </small>
        </span>
      </button>
      <button className={`auto-toggle ${autoBox ? 'active' : ''}`} aria-pressed={autoBox} onClick={actions.toggleAutoBox} aria-label="상자 연속 자동 개봉">
        <Repeat size={14} /> 연속
      </button>
    </div>
  );
}

/** What came out of the last box, floating over the foot of the fight. */
export function BoxPrizeCard({ state, prize, actions }: BoxProps & { prize: BoxPrize | null }) {
  const item = state.boxItem;
  if (item) {
    const gain = scoreGainPct(state, item);
    const better = gain === null || gain > 0;
    return (
      <div className="card box-card" role="status" key={item.id} style={{ borderColor: RARITY_META[item.rarity].color }}>
        <ItemDetail item={item} heroClass={state.heroClass} />
        <b className={`box-gain ${better ? 'up' : 'down'}`}>
          {gain === null ? '빈 부위에 착용 ▲' : `지금 장비보다 전투력 ${gain > 0 ? '+' : ''}${gain.toFixed(1)}% ${better ? '▲' : '▼'}`}
        </b>
        <div className="btn-group">
          <button className={better ? 'btn-gold' : 'btn-outline'} onClick={() => actions.settleBox('equip')}>
            바로 교체
          </button>
          <button className={better ? 'btn-outline' : 'btn-gold'} onClick={() => actions.settleBox('sell')}>
            즉시 판매 +{formatNum(sellPrice(item))}G
          </button>
          <button className="btn-outline" onClick={() => actions.settleBox('keep')}>
            가방
          </button>
        </div>
      </div>
    );
  }
  if (!prize) return null;
  return (
    <div className="box-chip" role="status" key={state.boxesOpened}>
      {prize.kind === 'item' ? (
        <span style={{ color: RARITY_META[prize.item.rarity].color }}>{itemName(prize.item, state.heroClass)}</span>
      ) : (
        <>
          <GameIcon name={prize.kind === 'gold' ? 'ui-gold' : 'ui-gem'} size={26} /> {prize.kind === 'gold' ? `잭팟! +${formatNum(prize.amount)}G` : `다이아 +${prize.amount}`}
        </>
      )}
    </div>
  );
}

/** One-tap potions beside the fight; each shows only while there is one to drink. */
export function PotionButtons({ state, actions }: BoxProps) {
  const potions = [
    { id: 'elixir', onClick: actions.useElixir },
    { id: 'food', onClick: actions.useFood },
  ] as const;
  return (
    <div className="potions">
      {potions
        .filter(({ id }) => state.consumables[id] > 0)
        .map(({ id, onClick }) => (
          <button key={id} onClick={onClick} title={CONSUMABLES[id].desc} aria-label={`${CONSUMABLES[id].name} 사용: ${CONSUMABLES[id].desc}`}>
            <GameIcon name={CONSUMABLES[id].icon} size={38} />
            <b>{state.consumables[id]}</b>
          </button>
        ))}
    </div>
  );
}
