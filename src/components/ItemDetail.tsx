import React from 'react';
import { RARITY_META } from '../data/gameData';
import { AFFIXES, LEGENDS, POWER_DESC } from '../data/rpgData';
import type { ClassId, Item } from '../types/game';
import { formatNum } from '../utils/format';
import { itemName, itemScore } from '../utils/rpg';
import { ItemIcon } from './ItemIcon';

/** Name, main stats, affixes and legendary power. Shows the score difference when compared to a worn item. */
export const ItemDetail: React.FC<{ item: Item; compare?: Item; heroClass: ClassId | null }> = ({ item, compare, heroClass }) => {
  const rarity = RARITY_META[item.rarity];
  const diff = compare ? itemScore(item) - itemScore(compare) : null;
  return (
    <div className="item-detail">
      <ItemIcon slot={item.slot} rarity={item.rarity} heroClass={heroClass} size={60} />
      <div>
        <b style={{ color: rarity.color }}>{itemName(item, heroClass)}</b>
        <div className="muted-sm">
          {rarity.label} · 전투력 {formatNum(itemScore(item))}
          {diff !== null && diff !== 0 && (
            <b style={{ color: diff > 0 ? '#4ade80' : '#fb7185' }}>
              {' '}
              {diff > 0 ? '▲' : '▼'} {formatNum(Math.abs(diff))}
            </b>
          )}
        </div>
        <div className="affix-list">
          {item.atk > 0 && <span>공격력 {formatNum(item.atk)}</span>}
          {item.hp > 0 && <span>HP {formatNum(item.hp)}</span>}
          {item.def > 0 && <span>방어력 {formatNum(item.def)}</span>}
          {item.affixes.map((a) => (
            <span key={a.stat} className="affix">
              {AFFIXES.find((d) => d.stat === a.stat)?.name} +{a.value}%
            </span>
          ))}
        </div>
        {item.rarity === 'legendary' && <div className="legend-power">★ {POWER_DESC[LEGENDS[item.slot].power]}</div>}
      </div>
    </div>
  );
};
