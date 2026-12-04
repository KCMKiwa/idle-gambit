// Where the tutorial bubble sits: the lower left of the window (the centre stage's corner), unless
// that would cover the element the coach points at (or the training board, which the player needs
// to earn the Insight a step asks for); then the first free spot next to it. A step that points at
// the board itself tries the lower right corner first (over the side panel), so the lesson's info
// column beside the board stays readable. Pure.
import type { AnchorRect } from "./useAnchor";

export interface BubbleSize {
  width: number;
  height: number;
}

export interface BubblePlace {
  left: number;
  top: number;
}

/** Distance from the window edge. */
export const EDGE_PX = 16;
/** Gap between the bubble and the anchor. */
const GAP_PX = 10;
/** The ring stands this far outside the anchor (TutorialCoach). */
export const RING_PAD_PX = 6;

function overlaps(a: AnchorRect, place: BubblePlace, size: BubbleSize): boolean {
  const pad = RING_PAD_PX + 4;
  return !(
    place.left + size.width <= a.left - pad ||
    place.left >= a.left + a.width + pad ||
    place.top + size.height <= a.top - pad ||
    place.top >= a.top + a.height + pad
  );
}

function fits(place: BubblePlace, size: BubbleSize, vw: number, vh: number): boolean {
  return (
    place.left >= EDGE_PX - 0.5 &&
    place.top >= EDGE_PX - 0.5 &&
    place.left + size.width <= vw - EDGE_PX + 0.5 &&
    place.top + size.height <= vh - EDGE_PX + 0.5
  );
}

export interface PlaceOptions {
  /** Try the lower right corner first (steps that point at the training board). */
  cornerFirst?: boolean;
}

/**
 * `avoid`: other rects the bubble should keep clear of when it can (the training board while the
 * step points elsewhere, the lesson's info column while it points at the board). The anchor always
 * wins: when no spot clears both, only the anchor counts.
 */
export function placeBubble(
  anchor: AnchorRect | null,
  size: BubbleSize,
  vw: number,
  vh: number,
  avoid: readonly AnchorRect[] = [],
  options: PlaceOptions = {},
): BubblePlace {
  const bottom = vh - EDGE_PX - size.height;
  const home: BubblePlace = { left: EDGE_PX, top: bottom };
  if (!anchor) {
    if (avoid.length === 0) return home;
    const free = [home, { left: vw - EDGE_PX - size.width, top: bottom }];
    return free.find((c) => fits(c, size, vw, vh) && avoid.every((a) => !overlaps(a, c, size))) ?? home;
  }
  const clampLeft = (x: number) => Math.max(EDGE_PX, Math.min(x, vw - EDGE_PX - size.width));
  const corner: BubblePlace = { left: vw - EDGE_PX - size.width, top: bottom };
  const candidates: BubblePlace[] = [
    ...(options.cornerFirst ? [corner] : []),
    home,
    // Beside the anchor, on the bottom line.
    { left: anchor.left + anchor.width + GAP_PX + RING_PAD_PX, top: bottom },
    { left: anchor.left - GAP_PX - RING_PAD_PX - size.width, top: bottom },
    // Above or below it.
    { left: clampLeft(anchor.left), top: anchor.top - GAP_PX - RING_PAD_PX - size.height },
    { left: clampLeft(anchor.left), top: anchor.top + anchor.height + GAP_PX + RING_PAD_PX },
    // The window's other corners.
    corner,
    { left: EDGE_PX, top: EDGE_PX },
  ];
  const clear = (c: BubblePlace) => fits(c, size, vw, vh) && !overlaps(anchor, c, size);
  return (
    candidates.find((c) => clear(c) && avoid.every((a) => !overlaps(a, c, size))) ?? candidates.find(clear) ?? home
  );
}
