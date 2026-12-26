import { art } from '../data/townData';

/** Painted icon from public/art/icons. Decorative: the text beside it says what it is. */
export const GameIcon = ({ name, size = 20 }: { name: string; size?: number }) => (
  <img className="game-icon" src={art.icon(name)} width={size} height={size} alt="" draggable={false} />
);
