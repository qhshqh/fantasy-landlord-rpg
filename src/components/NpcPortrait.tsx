import React from 'react';
import type { RaceId } from '../types/game';
import { RACES } from '../data/gameData';

interface NpcPortraitProps {
  race: RaceId;
  size?: number;
  accent?: string;
}

export const NpcPortrait: React.FC<NpcPortraitProps> = ({ race, size = 44, accent }) => {
  const color = accent || RACES[race].color;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      style={{
        borderRadius: 10,
        background: `radial-gradient(circle at 30% 25%, ${color}44, #111522 80%)`,
        border: `1.5px solid ${color}88`,
        flexShrink: 0,
      }}
    >
      {/* Subtle ring */}
      <circle cx="32" cy="32" r="28" fill="none" stroke={color} strokeOpacity="0.22" strokeWidth="1.5" />

      {race === 'human' && (
        <g>
          {/* Cloak / Shoulders */}
          <path d="M12 60 Q32 45 52 60 Z" fill="#2563eb" />
          {/* Head */}
          <circle cx="32" cy="31" r="13" fill="#f3cfa7" />
          {/* Hair / Merchant Cap */}
          <path d="M18 27 Q32 10 46 27 Q32 22 18 27 Z" fill="#92400e" />
          <path d="M16 25 Q32 13 48 25" stroke="#f59e0b" strokeWidth="2.5" fill="none" />
          {/* Eyes & Smile */}
          <circle cx="27" cy="32" r="2" fill="#1e293b" />
          <circle cx="37" cy="32" r="2" fill="#1e293b" />
          <path d="M28 38 Q32 41 36 38" stroke="#7c2d12" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </g>
      )}

      {race === 'dwarf' && (
        <g>
          {/* Armor */}
          <path d="M10 60 Q32 44 54 60 Z" fill="#78350f" />
          {/* Face */}
          <circle cx="32" cy="29" r="12" fill="#eab68a" />
          {/* Horned Forged Helm */}
          <path d="M19 25 Q32 12 45 25 Z" fill="#64748b" stroke="#f59e0b" strokeWidth="1.5" />
          <path d="M19 22 Q11 16 14 10" stroke="#e2e8f0" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M45 22 Q53 16 50 10" stroke="#e2e8f0" strokeWidth="3" fill="none" strokeLinecap="round" />
          {/* Thick Braided Beard */}
          <path d="M19 32 Q32 54 45 32 Q32 37 19 32 Z" fill="#b45309" />
          <circle cx="27" cy="29" r="2" fill="#1e293b" />
          <circle cx="37" cy="29" r="2" fill="#1e293b" />
          <circle cx="32" cy="43" r="2.2" fill="#fbbf24" />
        </g>
      )}

      {race === 'elf' && (
        <g>
          <path d="M12 60 Q32 46 52 60 Z" fill="#065f46" />
          {/* Pointed Ears */}
          <polygon points="18,30 7,24 19,35" fill="#f7dec2" />
          <polygon points="46,30 57,24 45,35" fill="#f7dec2" />
          {/* Head */}
          <circle cx="32" cy="32" r="12.5" fill="#f7dec2" />
          {/* Flowing Hair */}
          <path d="M18 30 Q20 14 32 14 Q44 14 46 30 Q39 20 32 22 Q25 20 18 30 Z" fill="#fde68a" />
          {/* Emerald Circlet */}
          <path d="M21 24 Q32 20 43 24" stroke="#34d399" strokeWidth="2" fill="none" />
          <circle cx="32" cy="22" r="2.4" fill="#10b981" />
          {/* Eyes */}
          <circle cx="27" cy="33" r="2" fill="#047857" />
          <circle cx="37" cy="33" r="2" fill="#047857" />
          <path d="M29 39 Q32 41 35 39" stroke="#9a3412" strokeWidth="1.5" fill="none" />
        </g>
      )}

      {race === 'goblin' && (
        <g>
          <path d="M12 60 Q32 46 52 60 Z" fill="#3f6212" />
          {/* Big Goblin Ears */}
          <polygon points="19,30 4,22 18,37" fill="#84cc16" />
          <polygon points="45,30 60,22 46,37" fill="#84cc16" />
          {/* Head */}
          <ellipse cx="32" cy="33" rx="13" ry="11.5" fill="#84cc16" />
          {/* Gold Monocle */}
          <circle cx="37" cy="32" r="5" fill="#fde04733" stroke="#facc15" strokeWidth="1.8" />
          <circle cx="27" cy="32" r="2.3" fill="#fef08a" />
          <circle cx="27" cy="32" r="1.1" fill="#14532d" />
          <circle cx="37" cy="32" r="1.4" fill="#14532d" />
          {/* Cheeky Grin */}
          <path d="M25 39 Q32 44 39 39" stroke="#1a2e05" strokeWidth="2" fill="none" />
        </g>
      )}

      {race === 'orc' && (
        <g>
          <path d="M9 60 Q32 43 55 60 Z" fill="#7f1d1d" />
          {/* Broad Head */}
          <rect x="19" y="18" width="26" height="26" rx="10" fill="#4d7c0f" />
          {/* Brow */}
          <path d="M22 27 L30 29 M42 27 L34 29" stroke="#1a2e05" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="27" cy="31" r="2" fill="#ef4444" />
          <circle cx="37" cy="31" r="2" fill="#ef4444" />
          {/* Tusks */}
          <polygon points="24,42 26,35 28,42" fill="#f8fafc" />
          <polygon points="36,42 38,35 40,42" fill="#f8fafc" />
        </g>
      )}

      {race === 'beastkin' && (
        <g>
          <path d="M12 60 Q32 46 52 60 Z" fill="#c2410c" />
          {/* Fox/Cat Ears */}
          <polygon points="18,26 14,10 27,20" fill="#fb923c" />
          <polygon points="46,26 50,10 37,20" fill="#fb923c" />
          <polygon points="19,23 17,14 25,20" fill="#fed7aa" />
          <polygon points="45,23 47,14 39,20" fill="#fed7aa" />
          {/* Head */}
          <circle cx="32" cy="33" r="12.5" fill="#fde6d0" />
          <path d="M19 30 Q32 16 45 30 Q32 22 19 30 Z" fill="#ea580c" />
          <circle cx="27" cy="34" r="2.2" fill="#b45309" />
          <circle cx="37" cy="34" r="2.2" fill="#b45309" />
          <path d="M29 39 Q32 41 35 39" stroke="#9a3412" strokeWidth="1.6" fill="none" />
        </g>
      )}

      {race === 'demon' && (
        <g>
          <path d="M11 60 Q32 45 53 60 Z" fill="#4c1d95" />
          {/* Curved Demon Horns */}
          <path d="M22 23 Q13 13 20 7" stroke="#c084fc" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M42 23 Q51 13 44 7" stroke="#c084fc" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {/* Head */}
          <circle cx="32" cy="32" r="12.5" fill="#d8b4fe" />
          <path d="M19 28 Q32 15 45 28 Q32 22 19 28 Z" fill="#3b0764" />
          {/* Glowing Eyes */}
          <ellipse cx="27" cy="33" rx="2.6" ry="1.8" fill="#facc15" />
          <ellipse cx="37" cy="33" rx="2.6" ry="1.8" fill="#facc15" />
          <path d="M28 39 Q32 41 36 38" stroke="#581c87" strokeWidth="1.7" fill="none" />
        </g>
      )}

      {race === 'undead' && (
        <g>
          {/* Hood */}
          <path d="M12 60 Q14 14 32 12 Q50 14 52 60 Z" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
          {/* Skull */}
          <circle cx="32" cy="31" r="11" fill="#e2e8f0" />
          <rect x="26" y="38" width="12" height="7" rx="2" fill="#cbd5e1" />
          {/* Spectral Eyes */}
          <circle cx="27.5" cy="31" r="3" fill="#0f172a" />
          <circle cx="36.5" cy="31" r="3" fill="#0f172a" />
          <circle cx="27.5" cy="31" r="1.4" fill="#38bdf8" />
          <circle cx="36.5" cy="31" r="1.4" fill="#38bdf8" />
        </g>
      )}

      {race === 'dragonkin' && (
        <g>
          <path d="M10 60 Q32 44 54 60 Z" fill="#9f1239" />
          {/* Dragon Horns */}
          <path d="M21 22 L12 8 L26 19 Z" fill="#fbbf24" />
          <path d="M43 22 L52 8 L38 19 Z" fill="#fbbf24" />
          {/* Scaled Head */}
          <polygon points="32,17 45,28 41,44 23,44 19,28" fill="#e11d48" />
          <polygon points="32,20 40,29 37,42 27,42 24,29" fill="#fb7185" fillOpacity="0.35" />
          {/* Fierce Gold Eyes */}
          <polygon points="24,30 30,32 25,34" fill="#fde047" />
          <polygon points="40,30 34,32 39,34" fill="#fde047" />
        </g>
      )}
    </svg>
  );
};
