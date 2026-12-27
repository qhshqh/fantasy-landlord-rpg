import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { RARITY_META } from '../data/gameData';
import { RELICS } from '../data/rpgData';
import type { Rarity, RelicPullResult } from '../types/game';
import { sfx } from '../utils/sound';
import { GameIcon } from './GameIcon';

const ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const CHARGE_MS = 1500; // the summon-charge sound lasts as long
/** How long a card is admired before the next one turns. */
const PAUSE_MS: Record<Rarity, number> = { common: 170, rare: 240, epic: 620, legendary: 1100 };
const SPARKS = 18;

interface Props {
  results: RelicPullResult[];
  again: { label: string; onClick: () => void } | null;
  onClose: () => void;
}

const rarityOf = (r: RelicPullResult) => RELICS[r.id].rarity;

function resultText({ refunded, prevLevel, newLevel }: RelicPullResult): string {
  if (refunded) return '만렙 · 다이아 +5';
  return prevLevel === 0 ? 'NEW!' : `Lv.${prevLevel} → ${newLevel}`;
}

/** The summoning: a circle gathers light in the colour of the best relic, bursts, and the cards turn one by one. */
export function RelicSummon({ results, again, onClose }: Props) {
  // -1 while the circle charges, then how many cards are face up
  const [opened, setOpened] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? results.length : -1));
  const doneRef = useRef<HTMLButtonElement>(null);
  const best = ORDER[Math.max(...results.map((r) => ORDER.indexOf(rarityOf(r))))];
  const charging = opened < 0;
  const done = opened >= results.length;

  useEffect(() => {
    if (done) {
      doneRef.current?.focus();
      return;
    }
    if (charging) sfx.summonCharge();
    const wait = charging ? CHARGE_MS : opened === 0 ? 420 : PAUSE_MS[rarityOf(results[opened - 1])];
    const id = setTimeout(() => {
      if (charging) sfx.summonBurst();
      else sfx.reveal(rarityOf(results[opened]));
      setOpened(opened + 1);
    }, wait);
    return () => clearTimeout(id);
  }, [opened, charging, done, results]);

  const skip = () => {
    if (done) return;
    sfx.stopSummon();
    if (charging) sfx.summonBurst();
    else sfx.reveal(best);
    setOpened(charging ? 0 : results.length);
  };

  return createPortal(
    <div
      className={`summon ${best} ${charging ? 'charging' : 'burst'}`}
      style={{ '--rare': RARITY_META[best].color } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label="아티팩트 소환"
      onClick={skip}
      onKeyDown={(e) => e.key === 'Escape' && (done ? onClose() : skip())}
    >
      <div className="summon-rays" />
      {charging && (
        <div className="summon-circle">
          <i /> <i /> <i />
          <GameIcon name="ui-relics" size={96} />
          {Array.from({ length: SPARKS }, (_, i) => (
            <span key={i} style={{ '--turn': `${(i * 360) / SPARKS}deg`, '--wait': `${(i % 6) * 0.13}s` } as CSSProperties} />
          ))}
        </div>
      )}
      {!charging && (
        <>
          <div className="summon-flash" />
          <ul className={`summon-cards ${results.length === 1 ? 'single' : ''}`} aria-live="polite">
            {results.map((r, i) => {
              const { name, icon, rarity } = RELICS[r.id];
              const up = i < opened;
              return (
                <li key={i} className={`summon-card ${rarity} ${up ? 'up' : ''}`} style={{ '--rare': RARITY_META[rarity].color, '--i': i } as CSSProperties}>
                  <div className="summon-back">
                    <GameIcon name="ui-relics" size={34} />
                  </div>
                  {up && (
                    <div className="summon-front">
                      <small>{RARITY_META[rarity].label}</small>
                      <GameIcon name={icon} size={results.length === 1 ? 128 : 52} />
                      <b>{name}</b>
                      <em className={r.prevLevel === 0 && !r.refunded ? 'new' : ''}>{resultText(r)}</em>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="summon-foot" onClick={(e) => done && e.stopPropagation()}>
        {done ? (
          <>
            <button ref={doneRef} className="btn-outline" onClick={onClose}>
              확인
            </button>
            {again && (
              <button className="btn-gold" onClick={again.onClick}>
                {again.label}
              </button>
            )}
          </>
        ) : (
          <span>화면을 누르면 건너뜁니다</span>
        )}
      </div>
    </div>,
    document.body
  );
}
