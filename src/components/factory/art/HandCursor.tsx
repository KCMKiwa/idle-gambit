"use client";

// The hand over the board (SPEC §15.3, §15.9): two CSS `cursor` values drawn from pixel art (an
// open hand, and a striking fist while the button is held), and an optional sweep trail of a few
// fading squares behind the pointer. Props only; CSS `ig-bd4-trail*`.
import { memo } from "react";
import { HAND_OPEN, HAND_PALETTE, HAND_STRIKE, type ArenaPoint } from "./boardArt";
import { useReducedMotion } from "./motion";
import { spriteSvg } from "./pixelUri";

/** Pixel scale of the cursor sprites: 16 × 16 → 32 × 32 px, the largest size every system shows. */
const CURSOR_SCALE = 2;

function cursorValue(svg: string, x: number, y: number, fallback: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`;
}

/** The open hand: hotspot on the middle fingertip's pad. */
export const HAND_CURSOR_OPEN = cursorValue(spriteSvg(HAND_OPEN, HAND_PALETTE, CURSOR_SCALE), 16, 4, "pointer");
/** The striking fist (button held): hotspot on the knuckles. */
export const HAND_CURSOR_STRIKE = cursorValue(spriteSvg(HAND_STRIKE, HAND_PALETTE, CURSOR_SCALE), 18, 6, "pointer");

/** The cursor for the board: the fist while the button is down. */
export function handCursor(down: boolean): string {
  return down ? HAND_CURSOR_STRIKE : HAND_CURSOR_OPEN;
}

/** Most trail squares drawn. */
export const MAX_TRAIL_POINTS = 8;

export interface TrailPoint extends ArenaPoint {
  /** A stable id per point (a counter): each square fades once, from its mount. */
  id: number | string;
}

export interface SweepTrailProps {
  /** Recent pointer points, oldest first, in px inside the positioned parent; only the last `MAX_TRAIL_POINTS` are drawn. */
  points: readonly TrailPoint[];
  /** Square side of the newest point, px. Default 14. */
  size?: number;
}

/** A short trail of fading squares behind a held sweep. Reduced motion: no trail. */
export const SweepTrail = memo(function SweepTrail({ points, size = 14 }: SweepTrailProps) {
  const reduced = useReducedMotion();
  if (reduced || points.length === 0) return null;
  const recent = points.slice(-MAX_TRAIL_POINTS);
  return (
    <span className="ig-bd4-trail" aria-hidden="true" data-testid="sweep-trail">
      {recent.map((p, i) => {
        const age = recent.length - 1 - i;
        const s = Math.max(4, Math.round(size - age * 1.5));
        return (
          <span
            key={p.id}
            className="ig-bd4-trail-dot"
            style={{ left: p.x - s / 2, top: p.y - s / 2, width: s, height: s, opacity: 1 - age / (MAX_TRAIL_POINTS + 2) }}
          />
        );
      })}
    </span>
  );
});
