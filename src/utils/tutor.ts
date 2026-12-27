export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const CARD_HEIGHT = 236;
export const ARROW = 44;
const GAP = 8;

/** Whole screens are only lit up: an arrow or a card beside them would have no room. */
const isBig = (box: Box, screenHeight: number) => box.height > screenHeight * 0.25;

/** The card keeps one place for every step, and moves only when it would hide the small thing it talks about. */
export function cardTop(box: Box | null, screenHeight: number): number {
  const home = Math.max(GAP, (screenHeight - CARD_HEIGHT) * 0.46);
  if (!box || isBig(box, screenHeight) || box.top >= home + CARD_HEIGHT || box.top + box.height <= home) return home;
  const below = box.top + box.height + ARROW;
  const above = box.top - ARROW - CARD_HEIGHT;
  if (below + CARD_HEIGHT <= screenHeight) return below;
  return above >= 0 ? above : box.top + box.height / 2 < screenHeight / 2 ? screenHeight - CARD_HEIGHT - GAP : GAP;
}

/** Between the card and the thing it points at. */
export function arrowAt(box: Box, card: number, screenWidth: number, screenHeight: number): { top: number; left: number; up: boolean } | null {
  if (isBig(box, screenHeight)) return null;
  const up = box.top + box.height / 2 < card + CARD_HEIGHT / 2;
  const left = Math.max(GAP / 2, Math.min(screenWidth - ARROW - GAP / 2, box.left + box.width / 2 - ARROW / 2));
  return { top: up ? box.top + box.height : box.top - ARROW, left, up };
}
