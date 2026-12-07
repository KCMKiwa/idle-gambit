"use client";

import { memo, type CSSProperties } from "react";
import { hashString, usePlayed, useReducedMotion, type ReplayKey } from "./motion";

/** Wood chips: light wood, wood, dark wood and the cream of fresh cuts. */
export const WOOD_CHIP_COLORS: readonly string[] = ["#b97a48", "#a0683c", "#7a4c2a", "#fff0cf"];

export interface ChipBurstProps {
  /** Change it to throw a new handful of chips (the first value at mount throws nothing). */
  burstKey: ReplayKey;
  /** Where the chips start, in CSS pixels from the top-left corner of the positioned parent. */
  x: number;
  y: number;
  /** Number of chips, 1–16. Default 8. */
  count?: number;
  /** Chip colours. Default `WOOD_CHIP_COLORS`. */
  colors?: readonly string[];
  /** Mainly to the left (-1), both sides (0) or to the right (1). Default 0. */
  side?: -1 | 0 | 1;
}

interface Chip {
  dx: number;
  rise: number;
  fall: number;
  size: number;
  color: string;
  delay: number;
}

/** The chips of one burst: deterministic per key, so a re-render never reshuffles them. */
export function chipsFor(key: ReplayKey, count: number, colors: readonly string[], side: -1 | 0 | 1): Chip[] {
  const n = Math.max(1, Math.min(16, Math.floor(count)));
  let seed = hashString(String(key)) + 1;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed % 1000) / 1000;
  };
  const chips: Chip[] = [];
  for (let i = 0; i < n; i++) {
    const spread = side === 0 ? (i % 2 === 0 ? -1 : 1) : side;
    chips.push({
      dx: Math.round(spread * (14 + rnd() * 46)),
      rise: -Math.round(18 + rnd() * 30),
      fall: Math.round(22 + rnd() * 34),
      size: rnd() < 0.5 ? 4 : 6,
      color: colors[i % colors.length] ?? WOOD_CHIP_COLORS[0],
      delay: Math.round(rnd() * 40),
    });
  }
  return chips;
}

/**
 * Wood chips that fly from a point and fall: small ink-edged squares on CSS keyframes, inside the
 * parent (no canvas, so it works on any board or bench). For chips across the whole window use the
 * FX layer instead: `burstWoodChips(fx, at)` in `fx.ts`. Reduced motion: no chips.
 */
export const ChipBurst = memo(function ChipBurst({ burstKey, x, y, count = 8, colors = WOOD_CHIP_COLORS, side = 0 }: ChipBurstProps) {
  const played = usePlayed(burstKey);
  const reduced = useReducedMotion();
  if (!played || reduced) return null;
  return (
    <span key={String(burstKey)} className="ig-fa-chips" style={{ left: x, top: y }} aria-hidden="true" data-testid="chip-burst">
      {chipsFor(burstKey, count, colors, side).map((chip, i) => (
        <span
          key={i}
          className="ig-fa-chip"
          style={
            {
              "--dx": `${chip.dx}px`,
              "--rise": `${chip.rise}px`,
              "--fall": `${chip.fall}px`,
              width: chip.size,
              height: chip.size,
              backgroundColor: chip.color,
              animationDelay: `${chip.delay}ms`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
});
