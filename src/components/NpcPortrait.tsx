import { NPCS, RACES } from '../data/gameData';
import { art } from '../data/townData';
import type { RaceId } from '../types/game';

interface NpcPortraitProps {
  race: RaceId;
  /** Omit for one-off visitors: they borrow the face of someone of their race. */
  npcId?: string;
  size?: number;
}

export function NpcPortrait({ race, npcId, size = 44 }: NpcPortraitProps) {
  const id = npcId ?? NPCS.find((n) => n.race === race)!.id;
  const { color } = RACES[race];
  return (
    <span
      className="portrait"
      style={{ width: size, height: size, borderColor: color, background: `radial-gradient(circle at 35% 25%, ${color}88, #171522 85%)` }}
    >
      <img src={art.npc(id)} alt="" loading="lazy" />
    </span>
  );
}
