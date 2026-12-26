import type React from 'react';
import type { EquipSlot, Rarity } from '../types/game';
import { RARITY_META } from '../data/gameData';

const shapes = {
  weapon: 'M16 43L40 8 56 5 53 21 22 47Z M10 32L32 54 26 56 7 37Z M15 42L5 54 10 59 22 49Z',
  armor: 'M20 8Q32 25 44 8L59 16 54 30 46 26 49 54 32 59 15 54 18 26 10 30 5 16Z',
  helm: 'M9 32Q9 6 32 6Q55 6 55 32V49L37 58V40L49 30 32 35 15 30 27 40V58L9 49Z',
  boots: 'M9 8H30L27 30 36 35V43H7Z M33 17H54L50 41 60 47V56H30Z',
  ring: 'M32 17a21 21 0 1 0 .1 0 M32 25a13 13 0 1 0 .1 0 M17 13L24 5H40L47 13 32 29Z',
  cloak: 'M22 8Q32 2 42 8L48 20 58 56 39 51 30 59 6 54 16 20Z',
};
const facets = {
  weapon:'M20 41L52 10 46 21Z', armor:'M12 17L32 27 52 17 32 39Z',
  helm:'M32 8L38 23 32 32 26 23Z', boots:'M13 14H25L12 32ZM36 23H49L35 43Z',
  ring:'M23 13L32 7 41 13 32 24Z', cloak:'M31 18L19 50 25 24 40 24 47 46Z',
};

export const ItemIcon: React.FC<{ slot: EquipSlot; rarity: Rarity; size?: number }> = ({slot,rarity,size=36}) => {
  const {color,bg}=RARITY_META[rarity];
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" strokeLinejoin="round">
    <rect width="64" height="64" rx="12" fill={bg}/>
    <path d={shapes[slot]} fill={color} fillRule="evenodd" stroke="#111629" strokeWidth="2"/>
    <path d={facets[slot]} fill="#fff" fillOpacity=".8"/>
    {rarity!=='common' && <path d="M52 3L55 10 62 13 55 16 52 23 49 16 42 13 49 10Z" fill="white" stroke={color} strokeWidth="2"/>}
    {(rarity==='epic'||rarity==='legendary') && <path d="M3 23V4H22L9 10Z M42 60H61V41L55 54Z" fill={color}/>}
    {rarity==='legendary' && <path d="M3 46L9 50 13 42 17 50 23 46 20 58H6Z" fill="#fff1a2" stroke="#ab5913" strokeWidth="2"/>}
  </svg>;
};
