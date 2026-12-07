"use client";

import { memo, type CSSProperties } from "react";
import { Icon } from "@/components/art";
import { usePlayed, type ReplayKey } from "./motion";

export interface HitPipsProps {
  /** The boss's hits in all. */
  total: number;
  /** Hits still to land (full pips, from the left). */
  left: number;
  /** Change it when a hit lands: the pip that just emptied cracks. */
  hitKey?: ReplayKey;
  /** Change it when the boss heals (a missed check): the pip that just filled pops in. */
  healKey?: ReplayKey;
  /** CSS px per sprite pixel of the 12×12 pips. Default 2. */
  scale?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * The boss's hit pips above his board: red gems for hits still to land, hollow ones for landed
 * hits. A landing hit cracks its pip (a white flash that bursts), a heal pops the refilled one;
 * both are CSS keyed by the props. Reduced motion: the pips change without the flourish.
 */
export const HitPips = memo(function HitPips({ total, left, hitKey, healKey, scale = 2, className = "", style }: HitPipsProps) {
  const n = Math.max(0, Math.min(40, Math.floor(total) || 0));
  const full = Math.max(0, Math.min(n, Math.floor(left) || 0));
  const hit = usePlayed(hitKey);
  const healed = usePlayed(healKey);
  return (
    <span
      className={`ig-fa-pips ${className}`}
      style={style}
      role="meter"
      aria-label="Boss hits left"
      aria-valuemin={0}
      aria-valuemax={n}
      aria-valuenow={full}
      data-testid="hit-pips"
    >
      {Array.from({ length: n }, (_, i) => {
        const cracked = hit && i === full;
        const popped = healed && i === full - 1;
        return (
          <span
            key={cracked ? `h${i}-${String(hitKey)}` : popped ? `p${i}-${String(healKey)}` : i}
            className={`ig-fa-pip ${cracked ? "ig-fa-pip-hit" : ""} ${popped ? "ig-fa-pip-heal" : ""}`}
            data-full={i < full || undefined}
          >
            <Icon name={i < full ? "pipFull" : "pipEmpty"} scale={scale} />
          </span>
        );
      })}
    </span>
  );
});
