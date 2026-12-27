import React, { useState, type CSSProperties } from 'react';
import { ArrowUp, Sparkles } from 'lucide-react';
import { EQUIPMENT_META, RARITY_META } from '../data/gameData';
import { CHEST_GEMS, INVENTORY_MAX, RARITY_ORDER, REROLL_GEMS } from '../data/rpgData';
import type { EquipSlot, Rarity, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum, getEquipCost, getEquipTierName } from '../utils/format';
import { CONSUMABLES, STONE_LEVELS } from '../data/estateData';
import { gearLook, isUpgrade, itemName, itemScore, sellPrice } from '../utils/rpg';
import { GameIcon } from './GameIcon';
import { HeroFigure } from './HeroFigure';
import { ItemDetail } from './ItemDetail';
import { ItemIcon } from './ItemIcon';
import { LevelButtons } from './LevelButtons';

const SIDES: [EquipSlot[], EquipSlot[]] = [
  ['helm', 'armor', 'boots'],
  ['weapon', 'cloak', 'ring'],
];
const AUTO_SELL: SaveState['autoSell'][] = ['off', 'common', 'rare', 'epic', 'legendary'];
const SLOT_NAMES: Record<EquipSlot, string> = { weapon: '무기', armor: '갑옷', helm: '투구', boots: '장화', ring: '반지', cloak: '망토' };

export const GearPanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const [slot, setSlot] = useState<EquipSlot>('weapon');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const { heroClass } = state;
  const picked = state.inventory.find((i) => i.id === pickedId) ?? null;
  const bag = [...state.inventory].sort(
    (a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity) || itemScore(b) - itemScore(a)
  );
  // The clean-up button covers common and rare, or more when auto-sell is set higher
  const junkLimit = Math.max(1, RARITY_ORDER.indexOf(state.autoSell as Rarity));
  const junkLabel = state.autoSell === 'legendary' ? '모든 등급' : `${RARITY_META[RARITY_ORDER[junkLimit]].label} 이하`;
  const junk = bag.filter((i) => RARITY_ORDER.indexOf(i.rarity) <= junkLimit && !isUpgrade(state, i));
  const autoSellLabel = state.autoSell === 'common' ? '일반' : junkLabel; // the button below sells at least 희귀 이하
  const sellJunk = () => {
    if (junkLimit > 1 && !window.confirm(`안 쓰는 ${junkLabel} 장비 ${junk.length}개를 모두 팔까요? 되돌릴 수 없습니다.`)) return;
    actions.sell(junk.map((i) => i.id));
  };
  const worn = state.equipped[slot];
  const level = state.equipment[slot];
  const look = gearLook(state.equipped);

  const slotButton = (id: EquipSlot) => {
    const item = state.equipped[id];
    return (
      <button key={id} className={`doll-slot ${slot === id ? 'active' : ''}`} aria-pressed={slot === id} onClick={() => setSlot(id)}>
        <span className={item ? '' : 'empty-slot'}>
          <ItemIcon slot={id} rarity={item?.rarity ?? 'common'} heroClass={heroClass} size={58} />
        </span>
        <span className="doll-label">
          {SLOT_NAMES[id]} <b>+{state.equipment[id]}</b>
        </span>
      </button>
    );
  };

  return (
    <>
      <div className="doll">
        <div>{SIDES[0].map(slotButton)}</div>
        <div className="doll-stage">
          <HeroFigure heroClass={heroClass} gear={picked ? { ...look, [picked.slot]: picked.rarity } : look} />
          <span className="doll-note">
            {picked ? '입어 보는 중' : `전투력 ${formatNum(Object.values(state.equipped).reduce((n, i) => n + itemScore(i), 0))}`}
          </span>
        </div>
        <div>{SIDES[1].map(slotButton)}</div>
      </div>

      <div className="card">
        {worn ? (
          <ItemDetail item={worn} heroClass={heroClass} />
        ) : (
          <div>
            <b>{getEquipTierName(slot, level)}</b>
            <div className="muted-sm">비어 있음 · 사냥에서 얻은 장비를 착용하세요</div>
          </div>
        )}
        {worn?.rolled && (
          <div className="reroll">
            <div className="muted-sm">새 옵션이 나왔어요. 바꿀까요?</div>
            <ItemDetail item={{ ...worn, affixes: worn.rolled }} compare={worn} heroClass={heroClass} />
            <div className="btn-group">
              <button className="btn-gold" onClick={() => actions.settleReroll(slot, true)}>
                새 옵션으로
              </button>
              <button className="btn-outline" onClick={() => actions.settleReroll(slot, false)}>
                그대로 두기
              </button>
            </div>
          </div>
        )}
        {worn && (
          <button className="btn-outline stone-btn" disabled={state.gems < REROLL_GEMS[worn.rarity]} onClick={() => actions.rerollAffixes(slot)}>
            옵션 {worn.rolled ? '다시 뽑기' : '재설정'} <GameIcon name="ui-gem" size={18} /> <b>{REROLL_GEMS[worn.rarity]}</b>
          </button>
        )}
        <div className="row-between forge-row">
          <div className="muted-sm">
            단조 <b className="gold-text">+{level}</b> · {EQUIPMENT_META[slot].statDesc}
            <br />
            착용 장비 성능 +{level * 4}%
          </div>
          <LevelButtons label="단조" level={level} gold={state.gold} costAt={(l) => getEquipCost(slot, l)} onUp={(n) => actions.forge(slot, n)} />
        </div>
        {(Object.keys(STONE_LEVELS) as (keyof typeof STONE_LEVELS)[])
          .filter((stone) => state.consumables[stone] > 0)
          .map((stone) => (
            <button key={stone} className="btn-outline stone-btn" onClick={() => actions.forgeWithStone(slot, stone)}>
              <GameIcon name={CONSUMABLES[stone].icon} size={24} /> {CONSUMABLES[stone].name}으로 무료 단조 +{STONE_LEVELS[stone]} <b>({state.consumables[stone]}개)</b>
            </button>
          ))}
      </div>

      <div className="section-title">
        <span>
          가방 {state.inventory.length} / {INVENTORY_MAX}
        </span>
        <button className="btn-gold" onClick={actions.equipBest} disabled={!bag.some((i) => isUpgrade(state, i))}>
          <Sparkles size={14} /> 추천 장착
        </button>
      </div>

      {picked && (
        <div className="card picked-item" style={{ borderColor: RARITY_META[picked.rarity].color }}>
          <ItemDetail item={picked} compare={state.equipped[picked.slot]} heroClass={heroClass} />
          <div className="btn-group">
            <button
              className="btn-gold"
              onClick={() => {
                actions.equip(picked.id);
                setSlot(picked.slot);
                setPickedId(null);
              }}
            >
              착용
            </button>
            <button className="btn-outline" onClick={() => actions.sell([picked.id])}>
              판매 +{formatNum(sellPrice(picked))}G
            </button>
            <button className="btn-outline" onClick={() => setPickedId(null)}>
              취소
            </button>
          </div>
        </div>
      )}
      <div className="bag-grid">
        {bag.map((item) => (
          <button
            key={item.id}
            className={`bag-cell ${item.id === pickedId ? 'active' : ''}`}
            onClick={() => setPickedId(item.id === pickedId ? null : item.id)}
            title={itemName(item, heroClass)}
            aria-label={`${RARITY_META[item.rarity].label} ${itemName(item, heroClass)}${isUpgrade(state, item) ? ', 지금 장비보다 좋음' : ''}`}
          >
            <ItemIcon slot={item.slot} rarity={item.rarity} heroClass={heroClass} size={54} />
            {isUpgrade(state, item) && <ArrowUp className="up-arrow" size={16} strokeWidth={4} />}
          </button>
        ))}
        {bag.length === 0 && <div className="muted-sm">아직 비어 있어요. 정예 몬스터와 보스는 장비를 반드시 떨어뜨립니다!</div>}
      </div>

      <button className="card chest-card" disabled={state.gems < CHEST_GEMS} onClick={actions.openChest}>
        <GameIcon name="ui-chest" size={58} />
        <span>
          <b>영웅 상자</b>
          <span className="muted-sm">영웅 등급 85% · 전설 등급 15%</span>
        </span>
        <span className="price">
          <GameIcon name="ui-gem" size={18} /> {CHEST_GEMS}
        </span>
      </button>
      <div className="card autosell">
        <b>자동 판매</b>
        <div className="set-tabs" role="group" aria-label="자동으로 팔 등급">
          {AUTO_SELL.map((r) => (
            <button key={r} aria-pressed={state.autoSell === r} style={{ '--tint': r === 'off' ? '#cbd5e1' : RARITY_META[r].color } as CSSProperties} onClick={() => actions.setAutoSell(r)}>
              {r === 'off' ? '끄기' : RARITY_META[r].label}
            </button>
          ))}
        </div>
        <p>
          {state.autoSell === 'off' ? '얻은 장비를 모두 가방에 넣어요.' : `새로 얻은 ${autoSellLabel} 장비를 바로 팔아요. 지금 낀 것보다 좋은 장비는 팔지 않아요.`}
        </p>
        <button className="btn-outline" disabled={junk.length === 0} onClick={sellJunk}>
          {`안 쓰는 ${junkLabel} ${junk.length}개 판매 (+${formatNum(junk.reduce((n, i) => n + sellPrice(i), 0))}G)`}
        </button>
      </div>
    </>
  );
};
