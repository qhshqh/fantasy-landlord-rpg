import { useEffect, useState, type CSSProperties } from 'react';
import { NPCS } from '../data/gameData';
import { art } from '../data/townData';
import type { Tutorial, TutorialPlace, TutorialStep } from '../data/tutorialData';
import { ARROW, arrowAt, CARD_HEIGHT, cardTop, type Box } from '../utils/tutor';

interface Props {
  tutorial: Tutorial;
  onPlace: (place: TutorialPlace) => void;
  onDone: () => void;
  onSkipAll: () => void;
}
/** What a step lights up, and the part of it the arrow points at. */
interface Spot {
  light: Box;
  point: Box;
}

const PAD = 5;
const MEASURE_MS = 80;

const toBox = (rects: DOMRect[]): Box => {
  const top = Math.round(Math.min(...rects.map((r) => r.top))) - PAD;
  const left = Math.round(Math.min(...rects.map((r) => r.left))) - PAD;
  return {
    top,
    left,
    width: Math.round(Math.max(...rects.map((r) => r.right))) + PAD - left,
    height: Math.round(Math.max(...rects.map((r) => r.bottom))) + PAD - top,
  };
};
const measure = (selector?: string): Spot | null => {
  const rects = selector ? [...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0) : [];
  return rects.length > 0 ? { light: toBox(rects), point: toBox(rects.slice(0, 1)) } : null;
};

/** Dims the game, lights up one part of it at a time and explains it. */
export function TutorialOverlay({ tutorial, onPlace, onDone, onSkipAll }: Props) {
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState<{ step: TutorialStep; spot: Spot | null } | null>(null);
  const step = tutorial.steps[index];
  const spot = found?.step === step ? found.spot : null;
  const top = cardTop(spot?.point ?? null, window.innerHeight);
  const arrow = spot && arrowAt(spot.point, top, window.innerWidth, window.innerHeight);
  const npc = NPCS.find((n) => n.id === tutorial.npc)!;
  const last = index === tutorial.steps.length - 1;

  useEffect(() => {
    if (step.at) onPlace(step.at);
    // Menus slide in and the map loads, so light a part up only once it has stopped moving
    let before = '';
    let shown = '';
    const id = setInterval(() => {
      const now = measure(step.target);
      const key = JSON.stringify(now);
      if (key === before && key !== shown) {
        shown = key;
        setFound({ step, spot: now });
      }
      before = key;
    }, MEASURE_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new step moves the screen
  }, [step]);

  return (
    <div className={`tutor ${spot ? '' : 'plain'}`} role="dialog" aria-modal="true" aria-label={tutorial.title} onKeyDown={(e) => e.key === 'Escape' && onDone()}>
      {spot && <div className="tutor-light" style={spot.light} />}
      {/* Waits for the first look at the screen, so it opens in its place */}
      {found && <div className="tutor-card" style={{ '--top': `${top}px`, minHeight: CARD_HEIGHT } as CSSProperties}>
        <img src={art.npc(npc.id)} alt="" />
        <div className="tutor-body">
          <small>
            {npc.name} · {npc.title}
          </small>
          <b>{tutorial.title}</b>
          <p aria-live="polite">{step.text}</p>
        </div>
        <div className="tutor-foot">
          <button className="tutor-skip" onClick={onSkipAll}>
            모두 건너뛰기
          </button>
          {!last && (
            <button className="tutor-skip" onClick={onDone}>
              건너뛰기
            </button>
          )}
          <button key={index} className="btn-gold" autoFocus onClick={() => (last ? onDone() : setIndex(index + 1))}>
            {last ? '알겠어요!' : `다음 ${index + 1}/${tutorial.steps.length}`}
          </button>
        </div>
      </div>}
      {arrow && (
        <div className="tutor-arrow" aria-hidden="true" style={{ top: arrow.top, left: arrow.left, width: ARROW, height: ARROW, rotate: arrow.up ? '180deg' : undefined }}>
          <svg viewBox="0 0 44 44">
            <path d="M15 4h14v17h10L22 40 5 21h10z" />
          </svg>
        </div>
      )}
    </div>
  );
}
