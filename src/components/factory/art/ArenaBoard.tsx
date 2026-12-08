"use client";

// The big board of version 4 (SPEC §15.3, §15.9): a wooden frame with a thick ink outline and a
// hard shadow, 8 × 8 squares in the board colours, and a layer for pieces and effects positioned
// by square (`squareOrigin` / `squareCenter` in boardArt.ts). Props only; CSS `ig-bd4-*`.
import { memo, type CSSProperties, type ReactNode } from "react";
import { ARENA_SQUARE, frameWidth } from "./boardArt";
import { usePlayed, useReducedMotion, type ReplayKey } from "./motion";

/** How many extra board edges a simul shows behind the frame at most. */
export const MAX_STACKED_BOARDS = 3;
const FILES = "abcdefgh";

export interface ArenaBoardProps {
  /** Side of one square in px. Default 72 (the 576 px board); 64 for a coach board. */
  squareSize?: number;
  /** Boards played at once. 1 = a plain board; 2 and more stack up to three more edges behind the frame and show a "×N" plate. */
  simul?: number;
  /** Change it on a checkmate: a short white flash over the squares. */
  flashKey?: ReplayKey;
  /** Boss fight: the frame turns red and pulses slowly. */
  danger?: boolean;
  /** Letters and numbers on the frame. Default true when the frame is wide enough. */
  coords?: boolean;
  /** Pieces and effects, positioned absolutely in board pixels (0..8 × squareSize). */
  children?: ReactNode;
  /** Accessible name of the board. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** The board, its frame, the simul stack and the checkmate flash. */
export const ArenaBoard = memo(function ArenaBoard({
  squareSize = ARENA_SQUARE,
  simul = 1,
  flashKey,
  danger = false,
  coords,
  children,
  label = "Chessboard",
  className = "",
  style,
}: ArenaBoardProps) {
  const flashed = usePlayed(flashKey);
  const reduced = useReducedMotion();
  const frame = frameWidth(squareSize);
  const side = squareSize * 8;
  const boards = Math.max(1, Math.floor(Number.isFinite(simul) ? simul : 1));
  const stacked = Math.min(MAX_STACKED_BOARDS, boards - 1);
  const showCoords = coords ?? frame >= 16;
  const vars = { "--sq": `${squareSize}px`, "--frame": `${frame}px`, "--side": `${side}px` } as CSSProperties;
  return (
    <div
      className={`ig-bd4-arena ${danger ? "ig-bd4-danger" : ""} ${className}`}
      style={{ ...vars, ...style }}
      data-simul={boards}
      data-danger={danger ? "true" : undefined}
      data-testid="arena-board"
    >
      {Array.from({ length: stacked }, (_, i) => (
        <span key={i} className="ig-bd4-stack" style={{ "--i": stacked - i } as CSSProperties} data-testid="arena-stack" aria-hidden="true" />
      ))}
      <div className="ig-bd4-frame">
        {showCoords ? (
          <>
            <span className="ig-bd4-coords ig-bd4-files" aria-hidden="true">
              {[...FILES].map((f) => (
                <span key={f}>{f}</span>
              ))}
            </span>
            <span className="ig-bd4-coords ig-bd4-ranks" aria-hidden="true">
              {[8, 7, 6, 5, 4, 3, 2, 1].map((r) => (
                <span key={r}>{r}</span>
              ))}
            </span>
          </>
        ) : null}
        <div className="ig-bd4-squares" role="group" aria-label={label} style={{ width: side, height: side }}>
          <div className="ig-bd4-layer">{children}</div>
          {flashed && !reduced ? <span key={String(flashKey)} className="ig-bd4-flash" data-testid="arena-flash" aria-hidden="true" /> : null}
        </div>
      </div>
      {boards > 1 ? (
        <span className="ig-bd4-simul" data-testid="arena-simul">
          ×{boards}
        </span>
      ) : null}
    </div>
  );
});
