"use client";

// One piece on the big board (SPEC §15.3, §15.4, §15.9): the shared 16 × 16 piece sprite at a
// whole scale, centred on its square and placed with a CSS transform, so a new `square` glides
// there (about 180 ms). Hits shake and flash it, an army strike lunges towards its target, black
// pieces show their guard bar once damaged. Props only; CSS `ig-bd4-*`.
import { memo, type CSSProperties } from "react";
import { Icon, PIECE_PALETTES, PIECE_SPRITES, Sprite } from "@/components/art";
import {
  ARENA_SQUARE,
  FLASH_PALETTE,
  GOLD_PIECE_PALETTE,
  KIND_LETTER,
  SHIELD,
  SHIELD_PALETTE,
  guardTone,
  lungeVector,
  pieceScale,
  squareOrigin,
  type ArenaColor,
  type ArenaPieceKind,
} from "./boardArt";
import { usePlayCount, useReducedMotion, type ReplayKey } from "./motion";
import { spriteUrl } from "./pixelUri";

/** Width of the guard bar's fill (SPEC: 48 × 6 px on the 72 px board). */
export const GUARD_BAR_WIDTH = 48;

export interface ArenaPieceProps {
  kind: ArenaPieceKind;
  color: ArenaColor;
  /** 0..63, a1 = 0, White at the bottom. A new square glides there. */
  square: number;
  /** Default 72. */
  squareSize?: number;
  /** Whole pixel scale of the sprite. Default `pieceScale(squareSize)` (3 on the 72 px board). */
  scale?: number;
  /** Guard points left; with `maxHp`, a black piece shows its guard bar once `hp < maxHp`. */
  hp?: number;
  maxHp?: number;
  /** Ten times the gold: gold tint and a slow shimmer. */
  golden?: boolean;
  /** A guarded king: a small shield over it. */
  guarded?: boolean;
  /** An exposed king: pulses red and carries a "MATE!" tag. */
  exposed?: boolean;
  /** A promoted pawn: a small crown. */
  promoted?: boolean;
  /** Change it on every hit: shake, squash and a white flash. */
  hitKey?: ReplayKey;
  /** The square an army strike aims at: a short lunge towards it and back. Plays when this or `bumpKey` changes; null for none. */
  bumpToward?: number | null;
  /** Change it to replay the lunge at the same target. */
  bumpKey?: ReplayKey;
  className?: string;
  style?: CSSProperties;
}

const KIND_NAME: Readonly<Record<ArenaPieceKind, string>> = {
  pawn: "pawn",
  knight: "knight",
  bishop: "bishop",
  rook: "rook",
  queen: "queen",
  king: "king",
};

/** One piece on its square, with every state of SPEC §15.9. */
export const ArenaPiece = memo(function ArenaPiece({
  kind,
  color,
  square,
  squareSize = ARENA_SQUARE,
  scale: scaleProp,
  hp,
  maxHp,
  golden = false,
  guarded = false,
  exposed = false,
  promoted = false,
  hitKey,
  bumpToward = null,
  bumpKey,
  className = "",
  style,
}: ArenaPieceProps) {
  const reduced = useReducedMotion();
  const hits = usePlayCount(hitKey);
  const bumps = usePlayCount(bumpToward === null ? null : `${bumpToward}:${String(bumpKey)}`);
  const scale = scaleProp ?? pieceScale(squareSize);
  const size = 16 * scale;
  const origin = squareOrigin(square, squareSize);
  const sprite = PIECE_SPRITES[KIND_LETTER[kind]];
  const palette = golden ? GOLD_PIECE_PALETTE : PIECE_PALETTES[color === "white" ? "w" : "b"];
  const lunge = bumpToward === null ? { x: 0, y: 0 } : lungeVector(square, bumpToward, squareSize);
  const showBar = color === "black" && maxHp !== undefined && hp !== undefined && maxHp > 0 && hp < maxHp;
  const fill = showBar ? Math.max(0, Math.min(1, hp / maxHp)) : 1;
  const barWidth = Math.min(GUARD_BAR_WIDTH * (squareSize / ARENA_SQUARE), size);
  const hitClass = hits === 0 || reduced ? "" : hits % 2 === 1 ? "ig-bd4-hit-a" : "ig-bd4-hit-b";
  const bumpClass = bumps === 0 || reduced || bumpToward === null ? "" : bumps % 2 === 1 ? "ig-bd4-bump-a" : "ig-bd4-bump-b";
  const name = `${golden ? "golden " : ""}${color} ${KIND_NAME[kind]}`;
  return (
    <span
      className={`ig-bd4-piece ${exposed ? "ig-bd4-exposed" : ""} ${golden ? "ig-bd4-golden" : ""} ${className}`}
      style={
        {
          "--sq": `${squareSize}px`,
          "--ps": `${size}px`,
          "--bx": `${lunge.x}px`,
          "--by": `${lunge.y}px`,
          transform: `translate(${origin.x}px, ${origin.y}px)`,
          ...style,
        } as CSSProperties
      }
      data-square={square}
      data-kind={kind}
      data-color={color}
      data-testid="arena-piece"
      role="img"
      aria-label={name}
    >
      <span className={`ig-bd4-lunge ${bumpClass}`}>
        <span className={`ig-bd4-body ${hitClass}`}>
          <span className="ig-bd4-ground" aria-hidden="true" />
          <Sprite sprite={sprite} palette={palette} scale={scale} className="ig-bd4-sprite" />
          {golden && !reduced ? (
            <span
              className="ig-bd4-shimmer"
              style={{ maskImage: spriteUrl(sprite, palette, scale), WebkitMaskImage: spriteUrl(sprite, palette, scale) }}
              aria-hidden="true"
              data-testid="piece-shimmer"
            />
          ) : null}
          {hits > 0 && !reduced ? (
            <Sprite key={hits} sprite={sprite} palette={FLASH_PALETTE} scale={scale} className="ig-bd4-flashsprite" />
          ) : null}
          {promoted && kind === "pawn" ? (
            <span className="ig-bd4-crown" aria-hidden="true" data-testid="piece-crown">
              <Icon name="crown" scale={Math.max(1, Math.round(scale * 0.67))} />
            </span>
          ) : null}
        </span>
      </span>
      {guarded ? (
        <span className="ig-bd4-shield" data-testid="piece-shield" aria-hidden="true">
          <Sprite sprite={SHIELD} palette={SHIELD_PALETTE} scale={Math.max(1, scale - 1)} />
        </span>
      ) : null}
      {exposed ? (
        <span className="ig-bd4-tag ig-bd4-mate-tag" data-testid="piece-mate">
          MATE!
        </span>
      ) : null}
      {showBar ? (
        <span className="ig-bd4-guard" style={{ width: barWidth }} data-tone={guardTone(hp, maxHp)} data-testid="guard-bar" aria-hidden="true">
          <span className="ig-bd4-guard-fill" style={{ transform: `scaleX(${fill})` }} />
        </span>
      ) : null}
    </span>
  );
});
