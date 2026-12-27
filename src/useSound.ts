import { useEffect } from 'react';
import type { SaveState } from './types/game';
import { sfx, type Track } from './utils/sound';

/** Keeps volume and music in step with the settings and the screen, and gives every button a soft tick. */
export function useSound(state: SaveState, track: Track) {
  const effects = state.muted ? 0 : state.settings.volume;
  const music = state.settings.musicVolume;
  useEffect(() => sfx.setLevels(effects, music), [effects, music]);
  useEffect(() => sfx.scene(track), [track]);

  useEffect(() => {
    const unlock = () => sfx.unlock();
    const tap = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('button:not(:disabled)')) sfx.tap();
    };
    const onVisibility = () => sfx.sleep(document.hidden);
    // Safari counts the end of a touch as the gesture, others its start
    const gestures = ['pointerdown', 'pointerup', 'keydown'] as const;
    gestures.forEach((g) => document.addEventListener(g, unlock));
    document.addEventListener('click', tap);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      gestures.forEach((g) => document.removeEventListener(g, unlock));
      document.removeEventListener('click', tap);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
}
