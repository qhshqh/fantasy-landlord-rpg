import React, { useState } from 'react';
import { ArrowUp, Hammer, Sparkles } from 'lucide-react';
import { EQUIPMENT_META, RARITY_META } from '../data/gameData';
import { CHEST_GEMS, INVENTORY_MAX, RARITY_ORDER } from '../data/rpgData';
import type { EquipSlot, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum, getEquipCost, getEquipTierName } from '../utils/format';
import { gearLook, isUpgrade, itemName, itemScore, sellPrice } from '../utils/rpg';
import { GameIcon } from './GameIcon';
import { HeroFigure } from './HeroFigure';
import { ItemDetail } from './ItemDetail';
import { ItemIcon } from './ItemIcon';

const SIDES: [EquipSlot[], EquipSlot[]] = [
  ['helm', 'armor', 'boots'],
  ['weapon', 'cloak', 'ring'],
];
const SLOT_NAMES: Record<EquipSlot, string> = { weapon: '무기', armor: '갑옷', helm: '투구', boots: '장화', ring: '반지', cloak: '망토' };

export const GearPanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const [slot, setSlot] = useState<EquipSlot>('weapon');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const { heroClass } = state;
  const picked = state.inventory.find((i) => i.id === pickedId) ?? null;
  const bag = [...state.inventory].sort(
    (a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity) || itemScore(b) - itemScore(a)
  );
  const junk = bag.filter((i) => RARITY_ORDER.indexOf(i.rarity) <= 1 && !isUpgrade(state, i));
  const worn = state.equipped[slot];
  const level = state.equipment[slot];
  const cost = getEquipCost(slot, level);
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
        <div className="row-between forge-row">
          <div className="muted-sm">
            단조 <b className="gold-text">+{level}</b> · {EQUIPMENT_META[slot].statDesc}
            <br />
            착용 장비 성능 +{level * 4}%
          </div>
          <button className="btn-gold" disabled={state.gold < cost} onClick={() => actions.forge(slot)}>
            <Hammer size={14} /> 단조 {formatNum(cost)}G
          </button>
        </div>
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
      <div className="row-between bag-tools">
        <label className="muted-sm">
          자동 판매{' '}
          <select value={state.autoSell} onChange={(e) => actions.setAutoSell(e.target.value as SaveState['autoSell'])}>
            <option value="off">안 함</option>
            <option value="common">일반</option>
            <option value="rare">희귀 이하</option>
          </select>
        </label>
        <button className="btn-outline" disabled={junk.length === 0} onClick={() => actions.sell(junk.map((i) => i.id))}>
          안 쓰는 일반·희귀 {junk.length}개 판매 (+{formatNum(junk.reduce((n, i) => n + sellPrice(i), 0))}G)
        </button>
      </div>
    </>
  );
};
