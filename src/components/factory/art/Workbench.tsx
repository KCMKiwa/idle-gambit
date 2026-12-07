"use client";

import { memo, type CSSProperties } from "react";
import {
  CLAMP,
  FACTORY_PALETTE,
  FACTORY_PIECE_TYPE,
  Icon,
  PIECE_SPRITES,
  Sprite,
  WHITE_PIECE_PALETTE,
  WORKBENCH,
  type FactoryPieceId,
  type Palette,
} from "@/components/art";
import { ChipBurst } from "./ChipBurst";
import { usePlayed, useReducedMotion, type ReplayKey } from "./motion";

/** The drawing scale of everything on the bench (CSS px per sprite pixel). */
const S = 4;
export const WORKBENCH_WIDTH = 220;
export const WORKBENCH_HEIGHT = 180;
/** Top-left corner of the 16×16 piece (64×64 px). */
const PIECE_X = 78;
const PIECE_Y = 48;
/** Where the chisel meets the wood: the chips start here. */
const CUT_X = 132;
const CUT_Y = 62;

/** The piece before it is finished: raw wood in the piece's own shading. */
export const RAW_WOOD_PALETTE: Palette = { o: "#0f0a14", h: "#dcb57b", b: "#b97a48", s: "#a0683c", d: "#7a4c2a" };

export interface WorkbenchProps {
  /** What is being carved. */
  piece: FactoryPieceId;
  /** Strokes on the current piece so far (0 … strokesNeeded - 1). */
  strokes: number;
  /** Strokes that finish one piece (the piece's value). */
  strokesNeeded: number;
  /** Change it on every click: the chisel strikes, the piece jolts and wood chips fly. */
  hitKey?: ReplayKey;
  /** Change it when a piece is finished: the finished piece hops in a flash and a "+1" pops up. */
  finishedKey?: ReplayKey;
  /** Text of the pop (default "+1"; e.g. "+3" when one click finishes several). */
  finishedText?: string;
  /** Accessible name; without it the bench is decoration (the click target is the parent button). */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** Rows of the 16-row piece already carved (shown finished), from the bottom up. */
export function carvedRows(strokes: number, strokesNeeded: number): number {
  if (!(strokesNeeded > 0) || !(strokes > 0)) return 0;
  return Math.max(0, Math.min(16, Math.floor((Math.min(strokes, strokesNeeded) / strokesNeeded) * 16)));
}

/**
 * The workbench of the workshop column (SPEC §13.4), about 220×180: a pixel piece in a clamp on a
 * wooden bench, a chisel at its side and a stroke bar on top. The piece starts as raw wood and
 * turns cream from the base up with every stroke. Presentational: the parent counts the strokes
 * and bumps `hitKey` / `finishedKey`; all motion is CSS keyed by them (reduced motion: no chips,
 * no jolt, the "+1" stands still for a moment).
 */
export const Workbench = memo(function Workbench({
  piece,
  strokes,
  strokesNeeded,
  hitKey,
  finishedKey,
  finishedText = "+1",
  label,
  className = "",
  style,
}: WorkbenchProps) {
  const type = FACTORY_PIECE_TYPE[piece];
  const sprite = PIECE_SPRITES[type];
  const hit = usePlayed(hitKey);
  const finished = usePlayed(finishedKey);
  const reduced = useReducedMotion();
  const rows = carvedRows(strokes, strokesNeeded);
  const needed = Math.max(1, Math.min(12, Math.floor(strokesNeeded) || 1));
  const done = Math.max(0, Math.min(needed, Math.floor(strokes) || 0));

  return (
    <div
      className={`ig-fa-bench ${className}`}
      style={{ width: WORKBENCH_WIDTH, height: WORKBENCH_HEIGHT, ...style }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-piece={piece}
      data-strokes={done}
    >
      <span className="ig-fa-strokes" data-testid="workbench-strokes">
        {Array.from({ length: needed }, (_, i) => (
          <span key={i} className={`ig-fa-stroke ${i < done ? "ig-fa-stroke-done" : ""}`} />
        ))}
      </span>
      <Sprite sprite={WORKBENCH} palette={FACTORY_PALETTE} scale={S} className="ig-fa-bench-table" />
      <span
        key={hit ? `j${String(hitKey)}` : "j"}
        className={`ig-fa-bench-piece ${hit && !reduced ? "ig-fa-jolt" : ""}`}
        style={{ left: PIECE_X, top: PIECE_Y }}
      >
        <Sprite sprite={sprite} palette={RAW_WOOD_PALETTE} scale={S} />
        <span className="ig-fa-carved" style={{ clipPath: `inset(${(16 - rows) * S}px 0 0 0)` }} data-rows={rows}>
          <Sprite sprite={sprite} palette={WHITE_PIECE_PALETTE} scale={S} />
        </span>
      </span>
      <Sprite sprite={CLAMP} palette={FACTORY_PALETTE} scale={S} className="ig-fa-clamp" style={{ left: PIECE_X, top: PIECE_Y + 9 * S }} />
      {finished ? (
        <span key={`f${String(finishedKey)}`} className={`ig-fa-finished ${reduced ? "ig-fa-still" : ""}`} style={{ left: PIECE_X, top: PIECE_Y }}>
          <span className="ig-fa-finished-piece">
            <Sprite sprite={sprite} palette={WHITE_PIECE_PALETTE} scale={S} halo="#ffdb7a" />
          </span>
          <span className="ig-fa-plus ig-text-outline" data-testid="workbench-plus">
            {finishedText}
          </span>
        </span>
      ) : null}
      <span
        key={hit ? `c${String(hitKey)}` : "c"}
        className={`ig-fa-chisel ${hit && !reduced ? "ig-fa-strike" : ""}`}
        style={{ left: CUT_X - 2, top: CUT_Y - 44 }}
      >
        <Icon name="chisel" scale={S} />
      </span>
      <ChipBurst burstKey={hitKey} x={CUT_X} y={CUT_Y} count={9} />
    </div>
  );
});
