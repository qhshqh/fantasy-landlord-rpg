import { useEffect, useRef } from 'react';
import type { ClassId, Gear } from '../types/game';
import type { HeroPose } from '../data/heroRig';
import { heroSprite } from './battle/heroSprite';

interface HeroFigureProps {
  heroClass: ClassId | null;
  gear: Gear;
  pose?: HeroPose;
  className?: string;
}

/** The hero in the gear they wear, for menus and the town map. */
export function HeroFigure({ heroClass, gear, pose = 'idle', className = '' }: HeroFigureProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { weapon, armor, helm, cloak } = gear;
  useEffect(() => {
    let raf = 0;
    const paint = () => {
      const sprite = heroSprite(heroClass, { weapon, armor, helm, cloak }, pose);
      const canvas = ref.current;
      if (!sprite || !canvas) {
        raf = requestAnimationFrame(paint);
        return;
      }
      // Shrinking here keeps small figures smooth; the browser's own scaling leaves jagged edges
      const scale = Math.min(1, ((canvas.clientHeight || sprite.height) * window.devicePixelRatio) / sprite.height);
      canvas.width = Math.round(sprite.width * scale);
      canvas.height = Math.round(sprite.height * scale);
      const c = canvas.getContext('2d')!;
      c.imageSmoothingQuality = 'high';
      c.drawImage(sprite, 0, 0, canvas.width, canvas.height);
    };
    paint();
    return () => cancelAnimationFrame(raf);
  }, [heroClass, weapon, armor, helm, cloak, pose]);
  return <canvas ref={ref} className={`hero-figure ${className}`} aria-hidden="true" />;
}
