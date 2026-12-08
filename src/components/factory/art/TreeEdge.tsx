"use client";

import { memo, useMemo, type CSSProperties, type ReactNode } from "react";
import { sprite, type Palette } from "@/components/art";
import { NodeIcon } from "./NodeIcon";
import { usePlayed, useReducedMotion, type ReplayKey } from "./motion";
import { spriteUrl } from "./pixelUri";
import { TREE_CELL, TREE_UNIT, cellToPx, pixelGrow, pixelLine, pixelMinus, pixelPath } from "./treeGeometry";
import type { TreeBranch } from "./TreeNode";

/** A cell of the tree grid (axial hex coordinates, see `cellToPx`). */
export interface TreeCell {
  x: number;
  y: number;
}

/** Build the ink outline and the 4 px core of an edge, in art pixels relative to (ox, oy). */
function edgePaths(from: TreeCell, to: TreeCell) {
  const a = cellToPx(from.x, from.y);
  const b = cellToPx(to.x, to.y);
  const ax = Math.round(a.x / TREE_UNIT);
  const ay = Math.round(a.y / TREE_UNIT);
  const bx = Math.round(b.x / TREE_UNIT);
  const by = Math.round(b.y / TREE_UNIT);
  const ox = Math.min(ax, bx) - 3;
  const oy = Math.min(ay, by) - 3;
  const core = pixelLine(ax - ox, ay - oy, bx - ox, by - oy, 2);
  const ink = pixelMinus(pixelGrow(core, 1), core);
  return {
    left: ox * TREE_UNIT,
    top: oy * TREE_UNIT,
    w: Math.abs(bx - ax) + 6,
    h: Math.abs(by - ay) + 6,
    ink: pixelPath(ink),
    core: pixelPath(core),
    start: a,
    dx: b.x - a.x,
    dy: b.y - a.y,
  };
}

export interface TreeEdgeProps {
  /** The parent's cell (where a spark starts). */
  from: TreeCell;
  /** The child's cell. */
  to: TreeCell;
  /** The branch whose colour the edge takes once lit. */
  branch: TreeBranch;
  /** Lit once the child is owned; grey before. */
  lit?: boolean;
  /** Change it to send one spark from `from` to `to` (a buy that revealed the child). */
  sparkKey?: ReplayKey;
  /** Send one spark when the edge mounts (it appears because a buy revealed the child). */
  sparkOnMount?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * A 4 px stepped pixel line with an ink outline between two cells (SPEC §14.6), positioned
 * absolutely in the tree plane whose (0, 0) is the king's centre (the same plane as `nodeBox`).
 * Draw the edges before the nodes so the medallions cover the ends. A new `sparkKey` sends a spark
 * along it once (not under reduced motion: the child's own fade-in carries the news).
 */
export const TreeEdge = memo(function TreeEdge({ from, to, branch, lit = false, sparkKey, sparkOnMount = false, className = "", style }: TreeEdgeProps) {
  const sparked = usePlayed(sparkKey) || sparkOnMount;
  const reduced = useReducedMotion();
  const { x: fx, y: fy } = from;
  const { x: tx, y: ty } = to;
  const e = useMemo(() => edgePaths({ x: fx, y: fy }, { x: tx, y: ty }), [fx, fy, tx, ty]);
  return (
    <span className={`ig-tr-edge ${className}`} style={style} data-branch={branch} data-lit={lit ? "true" : "false"} aria-hidden="true">
      <svg
        className="ig-tr-edge-line"
        width={e.w * TREE_UNIT}
        height={e.h * TREE_UNIT}
        viewBox={`0 0 ${e.w} ${e.h}`}
        shapeRendering="crispEdges"
        focusable="false"
        style={{ left: e.left, top: e.top }}
      >
        <path className="ig-tr-edge-ink" d={e.ink} />
        <path className="ig-tr-edge-core" d={e.core} />
      </svg>
      {sparked && !reduced ? (
        <span
          key={String(sparkKey)}
          className="ig-tr-spark"
          style={{ left: e.start.x, top: e.start.y, "--dx": `${e.dx}px`, "--dy": `${e.dy}px` } as CSSProperties}
          data-testid="tree-edge-spark"
        >
          <NodeIcon icon="spark" scale={1} />
        </span>
      ) : null}
    </span>
  );
});

// ---------------------------------------------------------------- the ground

/** The ground's two board squares and the studs at their corners. */
const GROUND_PALETTE: Palette = { a: "#17111f", b: "#1c1526", s: "#2a2136", t: "#221a2e" };
const GROUND_SQUARE = TREE_CELL / 2 / TREE_UNIT;
/** One tile of the ground: 2 × 2 board squares of half a cell, a stud at each square's corner. */
export const TREE_GROUND_TILE = sprite(
  Array.from({ length: GROUND_SQUARE * 2 }, (_, y) =>
    Array.from({ length: GROUND_SQUARE * 2 }, (_, x) => {
      const sx = x % GROUND_SQUARE;
      const sy = y % GROUND_SQUARE;
      if (sx < 2 && sy < 2) return "s";
      if (sx === GROUND_SQUARE - 1 || sy === GROUND_SQUARE - 1) return "t";
      return (Math.floor(x / GROUND_SQUARE) + Math.floor(y / GROUND_SQUARE)) % 2 === 0 ? "a" : "b";
    }).join(""),
  ),
);

export interface TreeGroundProps {
  /** Pan of the tree plane in CSS px: the ground moves with it. */
  panX?: number;
  panY?: number;
  /** Zoom of the tree plane (0.6 / 0.8 / 1): the squares scale with it. */
  zoom?: number;
  /** The tree plane (nodes and edges) or anything else to draw on the ground. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/**
 * The dark board-pattern ground of the tree screen (SPEC §14.6): fills its parent (`absolute
 * inset-0`) and tiles in every direction; pass the plane's pan and zoom so it moves along. One
 * background image, nothing per tile.
 */
export function TreeGround({ panX = 0, panY = 0, zoom = 1, children, className = "", style }: TreeGroundProps) {
  const tile = TREE_CELL * zoom;
  return (
    <div
      className={`ig-tr-ground ${className}`}
      style={{
        backgroundImage: spriteUrl(TREE_GROUND_TILE, GROUND_PALETTE, TREE_UNIT),
        backgroundSize: `${tile}px ${tile}px`,
        backgroundPosition: `${Math.round(panX)}px ${Math.round(panY)}px`,
        ...style,
      }}
      data-testid="tree-ground"
    >
      {children}
    </div>
  );
}
