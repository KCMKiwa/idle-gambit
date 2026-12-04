"use client";

import { memo, type CSSProperties } from "react";
import { BLITZ_MS, BLITZ_MULTIPLIER } from "@/lib/game";
import { Icon } from "@/components/art";

export interface BlitzChipProps {
  /** Blitz time left (`blitzRemainingMs(state, now)`). */
  remainingMs: number;
  /** Full length, for the bar. */
  totalMs?: number;
  multiplier?: number;
}

/**
 * The Blitz timer for the top bar (`TopBar extra`): flame, "BLITZ ×7", the seconds left and a
 * bar that shrinks to nothing. Renders nothing once Blitz is over.
 */
export const BlitzChip = memo(function BlitzChip({
  remainingMs,
  totalMs = BLITZ_MS,
  multiplier = BLITZ_MULTIPLIER,
}: BlitzChipProps) {
  if (!(remainingMs > 0)) return null;
  const seconds = Math.ceil(remainingMs / 1000);
  const fraction = totalMs > 0 ? Math.min(1, remainingMs / totalMs) : 0;
  return (
    <div
      className={`ig-blitz-chip ${seconds <= 5 ? "ig-blitz-chip-low" : ""}`}
      role="status"
      aria-label={`Blitz: production ×${multiplier}, ${seconds} seconds left`}
      data-testid="blitz-chip"
    >
      <span className="ig-blitz-flame">
        <Icon name="flame" scale={2} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-3 leading-none">
          <span className="ig-text-outline text-[17px] font-bold tracking-wider text-brass">BLITZ ×{multiplier}</span>
          <span className="text-[15px] font-semibold text-text tabular-nums">{seconds}s</span>
        </span>
        <span className="ig-bar ig-blitz-bar" style={{ "--bar-color": "var(--brass)", "--bar-seg": "8px" } as CSSProperties}>
          <span className="ig-bar-fill block" style={{ transform: `scaleX(${fraction})` }} />
        </span>
      </span>
    </div>
  );
});
