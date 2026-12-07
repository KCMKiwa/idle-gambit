"use client";

import { memo, useId, type CSSProperties } from "react";
import type { PieceType } from "@/lib/chess";
import {
  BLACK_PIECE_PALETTE,
  FACTORY_PALETTE,
  FACTORY_PIECE_IDS,
  FACTORY_PIECE_TYPE,
  Icon,
  MINI_PIECE_SPRITES,
  Sprite,
  WHITE_PIECE_PALETTE,
  leagueCrest,
  type FactoryPieceId,
} from "@/components/art";
import { ChainOverlay } from "./ChainOverlay";
import { hashString, usePlayed, useReducedMotion, type ReplayKey } from "./motion";

export type MiniBoardSize = 96 | 144 | 240;
export const MINI_BOARD_SIZES: readonly MiniBoardSize[] = [96, 144, 240];

/** Pieces per checkmate; missing entries count as 0 (the shape of `Recipe` in `src/lib/factory`). */
export type RecipeCounts = Partial<Record<FactoryPieceId, number>>;

interface Geometry {
  /** Square side in CSS px. */
  sq: number;
  /** Scale of the 8×8 mini pieces. */
  piece: number;
  /** Scale of the 16×16 crest. */
  crest: number;
  /** Scale of the `!!` badge, the chain and its padlock. */
  badge: number;
  chain: number;
  lock: number;
}

/**
 * 3 px ink border + 5 px wood on every side, so 8 squares + 2 × 8 px = the size. `INSET` is where
 * the squares start inside the border box.
 */
const INSET = 5;
const GEOMETRY: Readonly<Record<MiniBoardSize, Geometry>> = {
  96: { sq: 10, piece: 1, crest: 1, badge: 2, chain: 2, lock: 2 },
  144: { sq: 16, piece: 2, crest: 1, badge: 2, chain: 2, lock: 3 },
  240: { sq: 28, piece: 3, crest: 2, badge: 3, chain: 3, lock: 4 },
};

/** The enemy king stands on e7; the crest he carries floats over e8. */
const KING = { c: 4, r: 1 };
/** Squares around the king, in the order the net closes (column, row from the top). */
export const NET_SQUARES: readonly { c: number; r: number }[] = [
  { c: 3, r: 2 },
  { c: 5, r: 2 },
  { c: 4, r: 2 },
  { c: 3, r: 1 },
  { c: 5, r: 1 },
  { c: 3, r: 0 },
  { c: 5, r: 0 },
];
/** Where each attacker waits before the attack (White's side of the board). */
const START_SQUARES: readonly { c: number; r: number }[] = [
  { c: 3, r: 7 },
  { c: 5, r: 7 },
  { c: 4, r: 6 },
  { c: 2, r: 7 },
  { c: 6, r: 7 },
  { c: 1, r: 6 },
  { c: 7, r: 6 },
];
export const MAX_ATTACKERS = NET_SQUARES.length;

/**
 * The attackers drawn for a recipe, at most `MAX_ATTACKERS`: one of every piece kind first (the
 * strongest first), then the rest of the recipe in the same order.
 */
export function attackersFor(recipe: RecipeCounts): PieceType[] {
  const order = [...FACTORY_PIECE_IDS].reverse();
  const left = new Map(order.map((id) => [id, Math.max(0, Math.floor(recipe[id] ?? 0))]));
  const out: PieceType[] = [];
  for (const id of order) {
    if ((left.get(id) ?? 0) > 0 && out.length < MAX_ATTACKERS) {
      out.push(FACTORY_PIECE_TYPE[id]);
      left.set(id, (left.get(id) ?? 0) - 1);
    }
  }
  for (const id of order) {
    while ((left.get(id) ?? 0) > 0 && out.length < MAX_ATTACKERS) {
      out.push(FACTORY_PIECE_TYPE[id]);
      left.set(id, (left.get(id) ?? 0) - 1);
    }
  }
  return out;
}

/** How far attacker `index` has walked (0 at its start square, 1 on its net square) at `progress`. */
export function walkFraction(progress: number, index: number): number {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  return Math.min(1, Math.max(0, (p - index * 0.05) / 0.7));
}

/** How many net squares are lit at `progress` (all seven at 1). */
export function litNetSquares(progress: number): number {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  return Math.min(NET_SQUARES.length, Math.floor(p * (NET_SQUARES.length + 1)));
}

const DARK_SQUARES = (() => {
  let d = "";
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) d += `M${c} ${r}h1v1h-1z`;
  return d;
})();

export interface MiniBoardProps {
  /** League 0–7: the crest the enemy king carries. */
  league: number;
  /** The league's recipe: which pieces walk in (at most seven are drawn). */
  recipe: RecipeCounts;
  /** Attack progress 0..1: attackers walk in and the net squares light up; at 1 the king is surrounded. */
  progress?: number;
  /** Change it on a checkmate: the king topples, the board flashes, CHECKMATE! (240) or MATE (smaller). */
  mateKey?: ReplayKey;
  /** At the gate: greyed out. */
  dimmed?: boolean;
  /** At the gate: a chain with a padlock across the board. */
  chained?: boolean;
  /** A Brilliancy waits here: a pulsing `!!` badge in the corner. */
  brilliancy?: boolean;
  /** No attack running: the king bobs, taunting. */
  idle?: boolean;
  /** Side in CSS px. Default 144. */
  size?: MiniBoardSize;
  /** Accessible name; decoration without it. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * The small pixel board of a board card (SPEC §13.4): wooden frame, eight by eight squares, the
 * enemy king on e7 under his league's crest and the attackers of the recipe on White's side. All
 * motion is CSS on transform and opacity: attackers glide when `progress` changes (no per-frame
 * React state), the king bobs or trembles in a loop, the mate plays keyed by `mateKey`. Eight of
 * them can animate at once. Reduced motion: attackers jump, no loops, the mate stamp stands still.
 */
export const MiniBoard = memo(function MiniBoard({
  league,
  recipe,
  progress = 0,
  mateKey,
  dimmed = false,
  chained = false,
  brilliancy = false,
  idle = false,
  size = 144,
  label,
  className = "",
  style,
}: MiniBoardProps) {
  const g = GEOMETRY[size] ?? GEOMETRY[144];
  const mated = usePlayed(mateKey);
  const reduced = useReducedMotion();
  const phase = -(hashString(useId()) % 17) / 10;
  const attackers = attackersFor(recipe);
  const lit = litNetSquares(progress);
  const cornered = !idle && progress >= 1;
  const pieceSide = 8 * g.piece;
  const pad = Math.floor((g.sq - pieceSide) / 2);
  const at = (c: number, r: number) => ({ x: INSET + c * g.sq + pad, y: INSET + r * g.sq + Math.max(0, g.sq - pieceSide - pad) });
  const crest = leagueCrest(league);
  const crestSide = 16 * g.crest;
  const king = at(KING.c, KING.r);

  return (
    <div
      className={`ig-fa-mb ${dimmed ? "ig-fa-mb-dim" : ""} ${className}`}
      style={{ width: size, height: size, ...style, "--phase": `${phase}s` } as CSSProperties}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-size={size}
      data-progress={Math.round(Math.min(1, Math.max(0, progress)) * 100)}
    >
      <div className="ig-fa-mb-field">
        <svg
          className="ig-fa-mb-squares"
          width={8 * g.sq}
          height={8 * g.sq}
          viewBox="0 0 8 8"
          shapeRendering="crispEdges"
          aria-hidden="true"
          focusable="false"
          style={{ left: INSET, top: INSET }}
        >
          <rect width="8" height="8" fill="var(--board-light)" />
          <path d={DARK_SQUARES} fill="var(--board-dark)" />
        </svg>
        {NET_SQUARES.map((s, i) => (
          <span
            key={i}
            className={`ig-fa-mb-net ${i < lit ? "ig-fa-mb-net-on" : ""}`}
            style={{ left: INSET + s.c * g.sq, top: INSET + s.r * g.sq, width: g.sq, height: g.sq }}
          />
        ))}
        <span
          key={mated ? `m${String(mateKey)}` : "m"}
          className={`ig-fa-mb-king ${mated && !reduced ? "ig-fa-mb-topple" : idle ? "ig-fa-mb-bob" : cornered ? "ig-fa-mb-tremble" : ""}`}
          style={{ left: king.x, top: king.y, width: pieceSide, height: pieceSide }}
          data-testid="mini-king"
        >
          <Sprite sprite={MINI_PIECE_SPRITES.k} palette={BLACK_PIECE_PALETTE} scale={g.piece} />
        </span>
        <span
          className={`ig-fa-mb-crest ${idle ? "ig-fa-mb-bob" : ""}`}
          style={{
            left: INSET + KING.c * g.sq + Math.round((g.sq - crestSide) / 2),
            top: INSET + KING.r * g.sq - crestSide + Math.round(g.sq / 3),
          }}
          data-league={league}
        >
          <Sprite sprite={crest} palette={FACTORY_PALETTE} scale={g.crest} />
        </span>
        <span key={mated ? `a${String(mateKey)}` : "a"} className="ig-fa-mb-army">
          {attackers.map((type, i) => {
            const f = walkFraction(progress, i);
            const from = at(START_SQUARES[i].c, START_SQUARES[i].r);
            const to = at(NET_SQUARES[i].c, NET_SQUARES[i].r);
            const x = Math.round(from.x + (to.x - from.x) * f);
            const y = Math.round(from.y + (to.y - from.y) * f);
            return (
              <span
                key={i}
                className="ig-fa-mb-piece"
                style={{ transform: `translate(${x}px, ${y}px)`, width: pieceSide, height: pieceSide }}
                data-piece={type}
              >
                <Sprite sprite={MINI_PIECE_SPRITES[type]} palette={WHITE_PIECE_PALETTE} scale={g.piece} />
              </span>
            );
          })}
        </span>
      </div>
      {chained ? <ChainOverlay scale={g.chain} lockScale={g.lock} /> : null}
      {brilliancy ? (
        <span className="ig-fa-mb-brill" data-testid="mini-brilliancy">
          <Icon name="brilliancy" scale={g.badge} label="Brilliancy" />
        </span>
      ) : null}
      {mated ? (
        <span key={`f${String(mateKey)}`} className={`ig-fa-mb-mate ${reduced ? "ig-fa-still" : ""}`} data-testid="mini-mate">
          {reduced ? null : <span className="ig-fa-mb-flash" />}
          {size >= 240 ? (
            <span className="ig-fa-mb-stamp">CHECKMATE!</span>
          ) : (
            <span className="ig-fa-mb-tick">MATE</span>
          )}
        </span>
      ) : null}
    </div>
  );
});
