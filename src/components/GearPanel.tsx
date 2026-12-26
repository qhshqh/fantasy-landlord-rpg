import React, { useState } from 'react';
import { ArrowUp, Hammer, PackageOpen, Sparkles } from 'lucide-react';
import { EQUIPMENT_META, RARITY_META } from '../data/gameData';
import { CHEST_GEMS, INVENTORY_MAX, RARITY_ORDER } from '../data/rpgData';
import type { EquipSlot, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum, getEquipCost, getEquipTierName } from '../utils/format';
import { isUpgrade, itemScore, sellPrice } from '../utils/rpg';
import { ItemDetail } from './ItemDetail';
import { ItemIcon } from './ItemIcon';

const SLOTS = Object.keys(EQUIPMENT_META) as EquipSlot[];

export const GearPanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = state.inventory.find((i) => i.id === pickedId) ?? null;
  const bag = [...state.inventory].sort(
    (a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity) || itemScore(b) - itemScore(a)
  );
  const junk = bag.filter((i) => RARITY_ORDER.indexOf(i.rarity) <= 1 && !isUpgrade(state, i));

  return (
    <>
      <div className="section-title">
        <span>착용 장비 & 단조</span>
        <button className="btn-gold" onClick={actions.equipBest} disabled={!bag.some((i) => isUpgrade(state, i))}>
          <Sparkles size={13} /> 추천 장착
        </button>
      </div>
      {SLOTS.map((slot) => {
        const meta = EQUIPMENT_META[slot];
        const lv = state.equipment[slot];
        const cost = getEquipCost(slot, lv);
        const worn = state.equipped[slot];
        return (
          <div key={slot} className="card row-between">
            <div style={{ minWidth: 0 }}>
              {worn ? (
                <ItemDetail item={worn} />
              ) : (
                <div className="item-detail">
                  <div className="empty-slot">
                    <ItemIcon slot={slot} rarity="common" size={46} />
                  </div>
                  <div>
                    <b>{getEquipTierName(slot, lv)}</b>
                    <div className="muted-sm">비어 있음 · 사냥에서 얻은 장비를 착용하세요</div>
                  </div>
                </div>
              )}
              <div className="muted-sm" style={{ marginTop: 5 }}>
                단조 <b className="gold-text">+{lv}</b> · {meta.statDesc} · 착용 장비 성능 +{lv * 4}%
              </div>
            </div>
            <button className="btn-gold" disabled={state.gold < cost} onClick={() => actions.forge(slot)}>
              <Hammer size={13} /> {formatNum(cost)}G
            </button>
          </div>
        );
      })}

      <div className="section-title">
        <span>
          가방 {state.inventory.length} / {INVENTORY_MAX}
        </span>
        <button className="btn-gold" disabled={state.gems < CHEST_GEMS} onClick={actions.openChest} title="영웅 등급 85%, 전설 등급 15%">
          <PackageOpen size={13} /> 영웅 상자 💎{CHEST_GEMS}
        </button>
      </div>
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

      {picked && (
        <div className="card picked-item" style={{ borderColor: RARITY_META[picked.rarity].color }}>
          <ItemDetail item={picked} compare={state.equipped[picked.slot]} />
          <div className="btn-group">
            <button className="btn-gold" onClick={() => actions.equip(picked.id)}>
              착용
            </button>
            <button className="btn-outline" onClick={() => actions.sell([picked.id])}>
              판매 +{formatNum(sellPrice(picked))}G
            </button>
          </div>
        </div>
      )}
      <div className="bag-grid">
        {bag.map((item) => (
          <button
            key={item.id}
            className={`bag-cell ${item.id === pickedId ? 'active' : ''}`}
            style={{ borderColor: RARITY_META[item.rarity].color }}
            onClick={() => setPickedId(item.id)}
            title={item.name}
            aria-label={`${RARITY_META[item.rarity].label} ${item.name}${isUpgrade(state, item) ? ', 지금 장비보다 좋음' : ''}`}
          >
            <ItemIcon slot={item.slot} rarity={item.rarity} size={40} />
            {isUpgrade(state, item) && <ArrowUp className="up-arrow" size={15} />}
          </button>
        ))}
        {bag.length === 0 && <div className="muted-sm">아직 비어 있어요. 정예 몬스터와 보스는 장비를 반드시 떨어뜨립니다!</div>}
      </div>
    </>
  );
};
