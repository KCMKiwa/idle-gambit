"use client";

import { memo, type CSSProperties } from "react";
import { FACTORY_PALETTE, Icon, Sprite, leagueCrest, type NodeIconKey } from "@/components/art";
import type { RivalId } from "@/lib/game";
import { NodeIcon } from "./NodeIcon";
import { usePlayed, useReducedMotion, type ReplayKey } from "./motion";
import { MASTERY_NODE_SIZE, NODE_SIZE, TREE_UNIT, pixelDisc, pixelMinus, pixelPath } from "./treeGeometry";

/** The six branches of the tree, one per chess piece (SPEC §14.3). */
export type TreeBranch = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";
export const TREE_BRANCHES: readonly TreeBranch[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];

/** What a node shows (the `hidden` nodes of the tree view are not drawn at all). */
export type TreeNodeState = "locked" | "available" | "affordable" | "owned" | "maxed";
export const TREE_NODE_STATES: readonly TreeNodeState[] = ["locked", "available", "affordable", "owned", "maxed"];

/** A boss (the same ids as `BossId` in `src/lib/factory`). */
export type BossId = RivalId;

/** The league each boss guards (as `LEAGUES` in `src/lib/factory/constants.ts`): his crest is that league's. */
export const BOSS_LEAGUE: Readonly<Record<BossId, number>> = {
  pete: 0,
  knightley: 1,
  bianca: 2,
  rosa: 3,
  queenie: 4,
  castellan: 5,
  zug: 6,
  champion: 7,
};

/** The pixel shapes of one medallion size, built once. */
interface Medallion {
  n: number;
  shadow: string;
  halo: string;
  ink: string;
  rim: string;
  rimHi: string;
  face: string;
  faceHi: string;
  faceLo: string;
  studs: string;
}

function medallion(n: number, rim: number, face: number, studs: boolean): Medallion {
  const r = n / 2;
  const rimSet = pixelDisc(n, rim);
  const faceSet = pixelDisc(n, face);
  const c = n / 2;
  const studSet = new Set<string>();
  if (studs) {
    const mid = (rim + face) / 2;
    for (const [sx, sy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      const x = Math.round(c + sx * mid - 1);
      const y = Math.round(c + sy * mid - 1);
      for (const [ox, oy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ])
        studSet.add(`${x + ox},${y + oy}`);
    }
  }
  return {
    n,
    shadow: pixelPath(pixelDisc(n, r, 0, 2)),
    halo: pixelPath(pixelMinus(pixelDisc(n + 6, r + 3, -3, -3), pixelDisc(n + 2, r + 1, -1, -1))),
    ink: pixelPath(pixelDisc(n, r)),
    rim: pixelPath(rimSet),
    rimHi: pixelPath(pixelMinus(rimSet, pixelDisc(n, rim, 1, 1))),
    face: pixelPath(faceSet),
    faceHi: pixelPath(pixelMinus(faceSet, pixelDisc(n, face, 1, 1))),
    faceLo: pixelPath(pixelMinus(faceSet, pixelDisc(n, face, -1, -1))),
    studs: pixelPath(studSet),
  };
}

let shapes: { normal: Medallion; mastery: Medallion } | null = null;
function medallions() {
  shapes ??= {
    normal: medallion(NODE_SIZE / TREE_UNIT, 12, 10, false),
    mastery: medallion(MASTERY_NODE_SIZE / TREE_UNIT, 16, 13, true),
  };
  return shapes;
}

/** Level pips are drawn up to this many levels; above it the level is written `3/10`. */
export const MAX_PIPS = 6;

export interface TreeNodeProps {
  icon: NodeIconKey;
  branch: TreeBranch;
  state: TreeNodeState;
  /** Levels owned. */
  level: number;
  maxLevel: number;
  /** A Mastery node: 72 px, gold rim, costs Trophies. */
  mastery?: boolean;
  /** Keyboard focus or hover: brackets around the medallion. */
  focused?: boolean;
  /** The price of the next level, shown under available and affordable nodes ("1.2K"). */
  costText?: string;
  /** The boss whose defeat unlocks a locked node: his league's crest on the medallion. */
  lockCrest?: BossId;
  /** Change it on a purchase: the medallion pops. */
  popKey?: ReplayKey;
  /** A freshly revealed node: fades in once when it mounts. */
  fadeIn?: boolean;
  /** The cost and level under the medallion. Default true (the node card turns them off). */
  labels?: boolean;
  /** Accessible name; decoration without it (the clickable parent names it). */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * One medallion of the Opening Tree (SPEC §14.6): 56 px (72 px for Mastery) in the branch colour
 * with the node's icon. The root box is exactly the medallion, so centre it on `cellToPx` (or use
 * `nodeBox`); the cost or the level pips hang below it outside the box. A span, so it can sit in
 * a button. States: locked (grey, padlock, the boss's crest), available (dim, cost under it),
 * affordable (bright, pulsing gold rim, cost in gold), owned (branch colour, level pips or `3/10`),
 * maxed (filled, star). Reduced motion: no pulse, no pop, no fade.
 */
export const TreeNode = memo(function TreeNode({
  icon,
  branch,
  state,
  level,
  maxLevel,
  mastery = false,
  focused = false,
  costText,
  lockCrest,
  popKey,
  fadeIn = false,
  labels = true,
  label,
  className = "",
  style,
}: TreeNodeProps) {
  const popped = usePlayed(popKey);
  const reduced = useReducedMotion();
  const m = mastery ? medallions().mastery : medallions().normal;
  const size = mastery ? MASTERY_NODE_SIZE : NODE_SIZE;
  const max = Math.max(1, Math.floor(maxLevel) || 1);
  const lvl = Math.max(0, Math.min(max, Math.floor(level) || 0));
  const showLevel = labels && state !== "locked" && (lvl > 0 || state === "owned" || state === "maxed");
  const showCost = labels && (state === "available" || state === "affordable") && !!costText;
  const look = state === "locked" ? "locked" : state === "maxed" ? "maxed" : lvl > 0 || state === "owned" ? "owned" : state;
  const pad = 3;
  const iconScale = mastery ? 3 : 2;

  return (
    <span
      className={`ig-tr-node ${fadeIn && !reduced ? "ig-tr-fadein" : ""} ${className}`}
      style={{ width: size, height: size, ...style }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-branch={branch}
      data-state={state}
      data-look={look}
      data-mastery={mastery ? "true" : undefined}
      data-level={lvl}
    >
      <span key={popped ? `p${String(popKey)}` : "p"} className={`ig-tr-medal ${popped && !reduced ? "ig-tr-pop" : ""}`}>
        <svg
          className="ig-tr-disc"
          width={(m.n + pad * 2) * TREE_UNIT}
          height={(m.n + pad * 2) * TREE_UNIT}
          viewBox={`${-pad} ${-pad} ${m.n + pad * 2} ${m.n + pad * 2}`}
          shapeRendering="crispEdges"
          aria-hidden="true"
          focusable="false"
          style={{ left: -pad * TREE_UNIT, top: -pad * TREE_UNIT }}
        >
          <path className="ig-tr-shadow" d={m.shadow} />
          {state === "affordable" ? <path className="ig-tr-halo" d={m.halo} data-testid="tree-node-halo" /> : null}
          <path className="ig-tr-ink" d={m.ink} />
          <path className="ig-tr-rim" d={m.rim} />
          <path className="ig-tr-rim-hi" d={m.rimHi} />
          {mastery ? <path className="ig-tr-stud" d={m.studs} /> : null}
          <path className="ig-tr-face" d={m.face} />
          <path className="ig-tr-face-lo" d={m.faceLo} />
          <path className="ig-tr-face-hi" d={m.faceHi} />
        </svg>
        <NodeIcon icon={icon} scale={iconScale} className="ig-tr-icon" />
        {state === "locked" ? (
          <>
            {lockCrest ? (
              <span className="ig-tr-crest" data-boss={lockCrest} data-testid="tree-node-crest">
                <Sprite sprite={leagueCrest(BOSS_LEAGUE[lockCrest] ?? 0)} palette={FACTORY_PALETTE} scale={1} />
              </span>
            ) : null}
            <span className="ig-tr-lock" data-testid="tree-node-lock">
              <Icon name="lock" scale={2} />
            </span>
          </>
        ) : null}
        {state === "maxed" ? (
          <span className="ig-tr-star" data-testid="tree-node-star">
            <Icon name="star" scale={2} />
          </span>
        ) : null}
      </span>
      {focused ? (
        <span className="ig-tr-focus" aria-hidden="true" data-testid="tree-node-focus">
          <span />
          <span />
          <span />
          <span />
        </span>
      ) : null}
      {showLevel || showCost ? (
        <span className="ig-tr-under">
          {showLevel ? (
            max <= MAX_PIPS ? (
              <span className="ig-tr-pips" data-testid="tree-node-pips">
                {Array.from({ length: max }, (_, i) => (
                  <span key={i} className={`ig-tr-pip ${i < lvl ? "ig-tr-pip-on" : ""}`} />
                ))}
              </span>
            ) : (
              <span className="ig-tr-level" data-testid="tree-node-level">
                {lvl}/{max}
              </span>
            )
          ) : null}
          {showCost ? (
            <span className="ig-tr-cost" data-testid="tree-node-cost">
              <Icon name={mastery ? "trophy" : "coin"} scale={1} />
              {costText}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
});
