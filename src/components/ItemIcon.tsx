import type React from 'react';
import { RARITY_META } from '../data/gameData';
import { WEAPON_KIND } from '../data/heroRig';
import { art } from '../data/townData';
import type { ClassId, EquipSlot, Rarity } from '../types/game';

interface ItemIconProps {
  slot: EquipSlot;
  rarity: Rarity;
  /** Weapons look like what this class swings. */
  heroClass: ClassId | null;
  size?: number;
}

export function ItemIcon({ slot, rarity, heroClass, size = 36 }: ItemIconProps) {
  const kind = slot === 'weapon' ? WEAPON_KIND[heroClass ?? 'novice'] : slot;
  return (
    <span className={`item-icon ${rarity} ${slot}`} style={{ width: size, height: size, '--rare': RARITY_META[rarity].color } as React.CSSProperties}>
      <img src={art.gear(kind, rarity)} alt="" loading="lazy" draggable={false} />
    </span>
  );
}
