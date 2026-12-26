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
type PerRarity<T> = Record<Rarity, T>;

export const HERO_RIG = {
  /** How tall the hero stands in battle, in world units. */
  height: 134,
  top: 101,
  feet: 950,
  poses: {
    idle: { centre: 345, hand: { x: 478, y: 313, angle: 22 }, head: { x: 346, y: 180, angle: 0 }, neck: { x: 325, y: 212, angle: 0 } },
    attack: { centre: 360, hand: { x: 691, y: 432, angle: 60 }, head: { x: 423, y: 388, angle: 3 }, neck: { x: 385, y: 408, angle: 3 } },
  },
  /** `grip` is how far above the bottom end the fist closes; `haft` is the middle of the handle. */
  weapons: {
    sword: { scale: 0.6, grip: 130, haft: { common: 76, rare: 92, epic: 92, legendary: 104 } },
    axe: { scale: 0.7, grip: 230, haft: { common: 79, rare: 65, epic: 84, legendary: 102 } },
    staff: { scale: 0.78, grip: 460, haft: { common: 56, rare: 67, epic: 91, legendary: 115 } },
    dagger: { scale: 0.65, grip: 95, haft: { common: 60, rare: 66, epic: 68, legendary: 87 } },
  } satisfies Record<WeaponKind, { scale: number; grip: number; haft: PerRarity<number> }>,
  /** `face` is the middle of the face opening; hair above `brim` (measured from the face) is hidden. */
  helm: {
    scale: 0.3,
    brim: -36,
    face: { common: [282, 300], rare: [292, 309], epic: [276, 325], legendary: [316, 330] } as PerRarity<[number, number]>,
  },
  cloak: {
    scale: 1.2,
    neck: { common: [450, 20], rare: [460, 20], epic: [460, 18], legendary: [482, 18] } as PerRarity<[number, number]>,
  },
};
