import { bulkCost, formatNum } from '../utils/format';

interface LevelButtonsProps {
  label: string;
  level: number;
  max?: number;
  gold: number;
  costAt: (level: number) => number;
  onUp: (levels: number) => void;
}

/** One level or five at once, each with its total price. */
export function LevelButtons({ label, level, max = Infinity, gold, costAt, onUp }: LevelButtonsProps) {
  const steps = [...new Set([1, Math.min(5, max - level)])].filter((n) => n > 0);
  return (
    <div className="level-buttons">
      {steps.map((n) => {
        const cost = bulkCost(costAt, level, n);
        return (
          <button key={n} className="btn-gold" disabled={gold < cost} onClick={() => onUp(n)}>
            {label} +{n}
            <small>{formatNum(cost)}G</small>
          </button>
        );
      })}
    </div>
  );
}
