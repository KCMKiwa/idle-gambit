"use client";

// The incidents on the board (SPEC §15.7): the Golden Knight hopping over the squares with a
// sparkle, and the "?!" tag over a hanging queen with its timer bar. Props only; CSS `ig-bd4-*`.
import { memo, useState, type CSSProperties } from "react";
import { PIECE_SPRITES, Sprite } from "@/components/art";
import { ARENA_SQUARE, GOLD_PIECE_PALETTE, pieceScale, squareOrigin } from "./boardArt";
import { usePlayCount, useReducedMotion, type ReplayKey } from "./motion";

export interface GoldenKnightSpriteProps {
  /** Its square; a new square hops there (a glide with an arc). */
  square: number;
  squareSize?: number;
  /** Whole pixel scale of the sprite. Default `pieceScale(squareSize)`. */
  scale?: number;
  /** Accessible name, e.g. "Golden Knight: hit it". */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** The Golden Knight on a square, gold with twinkling sparkles; hops when `square` changes. */
export const GoldenKnightSprite = memo(function GoldenKnightSprite({
  square,
  squareSize = ARENA_SQUARE,
  scale: scaleProp,
  label = "Golden Knight",
  className = "",
  style,
}: GoldenKnightSpriteProps) {
  const reduced = useReducedMotion();
  const hops = usePlayCount(square);
  const scale = scaleProp ?? pieceScale(squareSize);
  const o = squareOrigin(square, squareSize);
  const hop = hops === 0 || reduced ? "" : hops % 2 === 1 ? "ig-bd4-hop-a" : "ig-bd4-hop-b";
  return (
    <span
      className={`ig-bd4-piece ig-bd4-goldknight ${className}`}
      style={{ "--sq": `${squareSize}px`, "--ps": `${16 * scale}px`, transform: `translate(${o.x}px, ${o.y}px)`, ...style } as CSSProperties}
      data-square={square}
      data-testid="golden-knight"
      role="img"
      aria-label={label}
    >
      <span className={`ig-bd4-body ${hop}`}>
        <span className="ig-bd4-ground" aria-hidden="true" />
        <span className="ig-bd4-halo" aria-hidden="true" />
        <Sprite sprite={PIECE_SPRITES.n} palette={GOLD_PIECE_PALETTE} scale={scale} className="ig-bd4-sprite" />
        {reduced ? null : (
          <>
            <span className="ig-bd4-spark ig-bd4-spark-1" aria-hidden="true" />
            <span className="ig-bd4-spark ig-bd4-spark-2" aria-hidden="true" />
            <span className="ig-bd4-spark ig-bd4-spark-3" aria-hidden="true" />
          </>
        )}
      </span>
    </span>
  );
});

export interface BlunderTagProps {
  /** The hanging queen's square. */
  square: number;
  squareSize?: number;
  /** The whole window (SPEC §15.7: 4 s). */
  totalMs: number;
  /** Time left when the tag mounts; the bar runs down from there. Later changes only move the reduced-motion bar. */
  msLeft: number;
  /** Change it for a new blunder on the same square. */
  blunderKey?: ReplayKey;
}

/** "?!" over a hanging queen with a draining timer bar (CSS, started from `msLeft`). */
export const BlunderTag = memo(function BlunderTag({ square, squareSize = ARENA_SQUARE, totalMs, msLeft, blunderKey }: BlunderTagProps) {
  const reduced = useReducedMotion();
  const id = `${square}:${String(blunderKey)}:${totalMs}`;
  const [start, setStart] = useState({ id, msLeft });
  if (start.id !== id) setStart({ id, msLeft });
  const begin = start.id === id ? start.msLeft : msLeft;
  const total = Math.max(1, totalMs);
  const elapsed = Math.max(0, Math.min(total, total - begin));
  const o = squareOrigin(square, squareSize);
  const left = Math.max(0, Math.min(1, msLeft / total));
  return (
    <span
      key={id}
      className={`ig-bd4-blunder ${reduced ? "ig-bd4-still" : ""}`}
      style={
        {
          "--sq": `${squareSize}px`,
          "--blunder-ms": `${total}ms`,
          "--blunder-delay": `-${elapsed}ms`,
          transform: `translate(${o.x}px, ${o.y}px)`,
        } as CSSProperties
      }
      data-testid="blunder-tag"
      data-square={square}
    >
      <span className="ig-bd4-tag ig-bd4-blunder-tag">?!</span>
      <span className="ig-bd4-blunder-bar" aria-hidden="true">
        <span style={reduced ? { transform: `scaleX(${left})` } : undefined} />
      </span>
    </span>
  );
});
