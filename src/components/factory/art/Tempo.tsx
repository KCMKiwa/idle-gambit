"use client";

import { memo, type CSSProperties } from "react";
import { FLAME_PALETTE, Icon, TEMPO_FLAMES } from "@/components/art";
import { usePlayed, useReducedMotion, type ReplayKey } from "./motion";
import { spriteUrl } from "./pixelUri";

export const TEMPO_BAR_WIDTH = 260;
export const TEMPO_BAR_HEIGHT = 14;

/** `×1.8 gold`: the Tempo multiplier with one decimal (never below ×1.0). */
export function tempoLabel(multiplier: number): string {
  const m = Number.isFinite(multiplier) ? Math.max(1, multiplier) : 1;
  return `×${m.toFixed(1)} gold`;
}

export interface TempoMeterProps {
  /** The meter, 0..1 (clamped). */
  value: number;
  /** The gold multiplier it gives now (1 … Tempo cap). */
  multiplier: number;
  /** At 100 %: the bar burns and flickers. */
  onFire: boolean;
  /** The flame icon in front of the bar. Default true. */
  showIcon?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * The Tempo flame meter of the top bar (SPEC §14.4, §14.6): a 260×14 bar that fills left to
 * right in flame orange, the multiplier as `×1.8 gold` after it. On fire it turns white-hot,
 * pixel flames lick along its top and it flickers (still under reduced motion).
 */
export const TempoMeter = memo(function TempoMeter({ value, multiplier, onFire, showIcon = true, className = "", style }: TempoMeterProps) {
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const pct = Math.round(v * 100);
  return (
    <span
      className={`ig-tr-tempo ${onFire ? "ig-tr-tempo-fire" : ""} ${className}`}
      style={style}
      role="meter"
      aria-label="Tempo"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={`${pct} %, ${tempoLabel(multiplier)}`}
      data-fire={onFire ? "true" : undefined}
    >
      {showIcon ? (
        <span className="ig-tr-tempo-icon">
          <Icon name="flame" scale={2} />
        </span>
      ) : null}
      <span className="ig-tr-tempo-bar" style={{ width: TEMPO_BAR_WIDTH, height: TEMPO_BAR_HEIGHT }}>
        <span className="ig-tr-tempo-fill" style={{ transform: `scaleX(${v})` }} data-testid="tempo-fill" />
        {onFire ? (
          <span className="ig-tr-tempo-flames" data-testid="tempo-flames">
            <span className="ig-tr-flick-a" style={{ backgroundImage: spriteUrl(TEMPO_FLAMES[0], FLAME_PALETTE, 2) }} />
            <span className="ig-tr-flick-b" style={{ backgroundImage: spriteUrl(TEMPO_FLAMES[1], FLAME_PALETTE, 2) }} />
          </span>
        ) : null}
      </span>
      <span className="ig-tr-tempo-label" data-testid="tempo-label">
        {tempoLabel(multiplier)}
      </span>
    </span>
  );
});

export interface TrophyChipProps {
  /** Trophies owned (a number is written with thousands separators). */
  count: number | string;
  /** Change it when Trophies come in: the chip bumps. */
  bumpKey?: ReplayKey;
  /** Tooltip / accessible name. Default "Trophies". */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** The Trophy chip next to the gold (SPEC §14.6): the trophy icon and the count. */
export const TrophyChip = memo(function TrophyChip({ count, bumpKey, label = "Trophies", className = "", style }: TrophyChipProps) {
  const bumped = usePlayed(bumpKey);
  const reduced = useReducedMotion();
  const text = typeof count === "number" ? Math.max(0, Math.floor(Number.isFinite(count) ? count : 0)).toLocaleString("en-US") : count;
  return (
    <span
      key={bumped ? `b${String(bumpKey)}` : "b"}
      className={`ig-tr-trophy ${bumped && !reduced ? "ig-tr-bump" : ""} ${className}`}
      style={style}
      title={label}
      aria-label={`${label}: ${text}`}
      role="img"
      data-testid="trophy-chip"
    >
      <Icon name="trophy" scale={2} />
      <span className="ig-tr-trophy-count">{text}</span>
    </span>
  );
});
