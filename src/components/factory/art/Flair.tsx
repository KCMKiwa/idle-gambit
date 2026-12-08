"use client";

// The feedback of version 3.1 (SPEC §14.4, §14.6): the BRILLIANT!! stamp on a board card with its
// card shake, the rainbow IMMORTAL!!! over the hall, the Perfect Cut spark at the bench and the
// "on fire" flame border. Presentational: a changed key plays the effect once in CSS; the parent
// adds the particles (`brilliantFountain`, `immortalFx`, `perfectCutFx` in fx.ts) and the sound.
// Reduced motion: no shake, no flash; the stamps stand still for their time instead.
import { memo, useState, type CSSProperties, type ReactNode } from "react";
import { FIRE_EDGE, FLAME_PALETTE, Icon } from "@/components/art";
import { NodeIcon } from "./NodeIcon";
import { usePlayed, useReducedMotion, type ReplayKey } from "./motion";
import { spriteUrl } from "./pixelUri";

/** How long the IMMORTAL!!! stamp stays over the hall. */
export const IMMORTAL_MS = 1500;
/** How long the BRILLIANT!! stamp stays on a card. */
export const BRILLIANT_MS = 1300;

export interface BrilliantStampProps {
  /** Change it on a Brilliant checkmate: flash, stamp. */
  playKey?: ReplayKey;
  /** Side of the board card's mini board (96 / 144 / 240): the stamp's size follows. */
  size?: number;
  /** The stamp's text. Default `BRILLIANT!!`. */
  text?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * BRILLIANT!! over a board card: a gold flash, then a gold stamp slams in with two sparkles and
 * goes after `BRILLIANT_MS`. Place it in the card (`position: relative`); it covers the card and
 * never takes the pointer. Pair it with `CardShake` and `brilliantFountain`.
 */
export const BrilliantStamp = memo(function BrilliantStamp({ playKey, size = 144, text = "BRILLIANT!!", className = "", style }: BrilliantStampProps) {
  const played = usePlayed(playKey);
  const reduced = useReducedMotion();
  if (!played) return null;
  const tier = size >= 240 ? "l" : size >= 144 ? "m" : "s";
  return (
    <span
      key={String(playKey)}
      className={`ig-tr-brill ${reduced ? "ig-tr-still" : ""} ${className}`}
      style={style}
      data-size={tier}
      data-testid="brilliant-stamp"
    >
      {reduced ? null : <span className="ig-tr-brill-flash" data-testid="brilliant-flash" />}
      <span className="ig-tr-brill-stamp">
        <span className="ig-tr-brill-star ig-tr-brill-star-a">
          <Icon name="star" scale={tier === "l" ? 2 : 1} />
        </span>
        {text}
        <span className="ig-tr-brill-star ig-tr-brill-star-b">
          <Icon name="star" scale={tier === "l" ? 2 : 1} />
        </span>
      </span>
    </span>
  );
});

export interface CardShakeProps {
  /** Change it to shake the wrapped card once (a Brilliant checkmate). Never under reduced motion. */
  shakeKey?: ReplayKey;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/**
 * Wraps a board card and gives it one short shake on a new `shakeKey`. The wrapper is never
 * remounted (the card inside keeps its state and its own keyed effects): each new key switches
 * between two identical animations, which restarts the shake.
 */
export function CardShake({ shakeKey, children, className = "", style }: CardShakeProps) {
  const [seen, setSeen] = useState({ key: shakeKey, plays: 0 });
  if (seen.key !== shakeKey) setSeen({ key: shakeKey, plays: seen.plays + 1 });
  const reduced = useReducedMotion();
  const plays = seen.key !== shakeKey ? seen.plays + 1 : seen.plays;
  const shake = plays === 0 || reduced ? "" : plays % 2 === 1 ? "ig-tr-shake" : "ig-tr-shake-b";
  return (
    <div className={`ig-tr-cardshake ${shake} ${className}`} style={style} data-shakes={plays}>
      {children}
    </div>
  );
}

/** The letter colours of IMMORTAL!!!, in rainbow order. */
export const RAINBOW = ["#ff5d5d", "#ff9a3c", "#ffe58a", "#5fd36a", "#5db7ff", "#b06cff"] as const;

export interface ImmortalStampProps {
  /** Change it on an Immortal checkmate. */
  playKey?: ReplayKey;
  /** The stamp's text. Default `IMMORTAL!!!`. */
  text?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * IMMORTAL!!! over the whole hall for `IMMORTAL_MS`: an ink ribbon across the middle with the
 * word in rainbow letters that slam in and wave. Place it in the hall (`position: relative`); it
 * covers it and never takes the pointer. The stage shake, confetti and coins come from
 * `immortalFx`, the fanfare from the screen.
 */
export const ImmortalStamp = memo(function ImmortalStamp({ playKey, text = "IMMORTAL!!!", className = "", style }: ImmortalStampProps) {
  const played = usePlayed(playKey);
  const reduced = useReducedMotion();
  if (!played) return null;
  return (
    <span key={String(playKey)} className={`ig-tr-immortal ${reduced ? "ig-tr-still" : ""} ${className}`} style={style} data-testid="immortal-stamp">
      <span className="ig-tr-immortal-band">
        <span className="ig-tr-immortal-text" aria-label={text} role="img">
          {[...text].map((ch, i) => (
            <span
              key={i}
              className="ig-tr-immortal-letter"
              aria-hidden="true"
              style={{ color: RAINBOW[i % RAINBOW.length], animationDelay: `${i * 55}ms` } as CSSProperties}
            >
              {ch}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
});

export interface PerfectCutSparkProps {
  /** Change it when a hand-carved piece comes out as several. */
  playKey?: ReplayKey;
  /** Where the spark bursts, in px inside the positioned parent (the bench's cut point). */
  x: number;
  y: number;
  /** The gold text. Default `+2`. */
  text?: string;
  className?: string;
  style?: CSSProperties;
}

/** Perfect Cut: a bright spark at the bench and `+2` in gold rising from it. */
export const PerfectCutSpark = memo(function PerfectCutSpark({ playKey, x, y, text = "+2", className = "", style }: PerfectCutSparkProps) {
  const played = usePlayed(playKey);
  const reduced = useReducedMotion();
  if (!played) return null;
  return (
    <span
      key={String(playKey)}
      className={`ig-tr-cut ${reduced ? "ig-tr-still" : ""} ${className}`}
      style={{ left: x, top: y, ...style }}
      data-testid="perfect-cut"
    >
      <span className="ig-tr-cut-spark">
        <NodeIcon icon="spark" scale={3} />
      </span>
      <span className="ig-tr-cut-text ig-text-outline">{text}</span>
    </span>
  );
});

export interface OnFireOverlayProps {
  /** Off: nothing is drawn. */
  active: boolean;
  /** The bench (taller flames) or a board card. */
  variant?: "bench" | "card";
  className?: string;
  style?: CSSProperties;
}

/**
 * The "on fire" look of the bench and the board cards at 100 % Tempo: a hot rim and pixel flames
 * licking up along the bottom edge, two frames alternating. Covers the positioned parent and never
 * takes the pointer. Reduced motion: the first frame stands still.
 */
export const OnFireOverlay = memo(function OnFireOverlay({ active, variant = "card", className = "", style }: OnFireOverlayProps) {
  if (!active) return null;
  const scale = variant === "bench" ? 3 : 2;
  return (
    <span className={`ig-tr-fire ${className}`} style={style} data-variant={variant} data-testid="on-fire">
      <span className="ig-tr-fire-rim" />
      <span className="ig-tr-fire-edge" style={{ height: 8 * scale }}>
        <span className="ig-tr-flick-a" style={{ backgroundImage: spriteUrl(FIRE_EDGE[0], FLAME_PALETTE, scale) }} />
        <span className="ig-tr-flick-b" style={{ backgroundImage: spriteUrl(FIRE_EDGE[1], FLAME_PALETTE, scale) }} />
      </span>
    </span>
  );
});
