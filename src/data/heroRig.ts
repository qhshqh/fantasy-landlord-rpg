import type { ClassId, Rarity } from '../types/game';

export type WeaponKind = 'sword' | 'axe' | 'staff' | 'dagger';

export const WEAPON_KIND: Record<ClassId | 'novice', WeaponKind> = {
  novice: 'sword',
  knight: 'sword',
  berserker: 'axe',
  mage: 'staff',
  shadow: 'dagger',
};

/**
 * Where layers attach, in pixels of the 768x1024 body art and degrees (clockwise). Every body shares
 * these poses. Weapon, helm and cloak numbers are pixels of their own art.
 */
type PerRarity = Record<Rarity, [number, number]>;

export const HERO_RIG = {
  top: 140,
  feet: 878,
  poses: {
    idle: { centre: 390, hand: { x: 572, y: 412, angle: 24 }, head: { x: 394, y: 284, angle: 0 }, neck: { x: 392, y: 306, angle: -4 } },
    attack: { centre: 356, hand: { x: 616, y: 390, angle: 66 }, head: { x: 416, y: 336, angle: 6 }, neck: { x: 392, y: 352, angle: 8 } },
  },
  /** `grip` is how far above the bottom end the fist closes. */
  weapons: {
    sword: { scale: 1, grip: 82 },
    axe: { scale: 1, grip: 150 },
    staff: { scale: 0.92, grip: 330 },
    dagger: { scale: 1, grip: 82 },
  },
  /** `face` is the middle of the face opening; hair above `brim` (measured from the face) is hidden. */
  helm: { scale: 1, brim: -62, face: { common: [184, 184], rare: [252, 236], epic: [189, 232], legendary: [206, 230] } as PerRarity },
  cloak: { scale: 1.5, neck: { common: [292, 25], rare: [315, 25], epic: [336, 38], legendary: [341, 28] } as PerRarity },
};
