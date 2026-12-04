"use client";

import { memo, useRef, useState, type KeyboardEvent } from "react";
import { FILES, PIECE_NAMES, isLightSquare, squareName, type PieceType, type Position } from "@/lib/chess";
import styles from "./training.module.css";

export type RingTone = "good" | "bad";

export interface BoardRing {
  square: number;
  tone: RingTone;
}

export interface BoardMove {
  from: number;
  to: number;
}

export interface BoardProps {
  position: Position;
  /** ★ squares. */
  markers?: readonly number[];
  selected?: number | null;
  /** Tints the from and to squares. */
  lastMove?: BoardMove | null;
  /** Legal-target dots (a ring on occupied squares). */
  dots?: readonly number[];
  /** A green or red ring on one square. */
  ring?: BoardRing | null;
  /** Highlighted squares (diagrams). */
  highlights?: readonly number[];
  /** A square that pulses (hint). */
  pulse?: number | null;
  /** Increment to shake the board once. 0 = no shake. */
  shake?: number;
  /** Omit for a read-only diagram (no buttons). */
  onSquareClick?: (square: number) => void;
  /** Accessible name of the board. */
  label?: string;
  className?: string;
}

const EMPTY: readonly number[] = [];
const SQUARES = Array.from({ length: 64 }, (_, i) => i);
/** Visual order of the button grid: rank 8 at the top, a to h. */
const GRID_ORDER = Array.from({ length: 64 }, (_, i) => (7 - Math.floor(i / 8)) * 8 + (i % 8));

/** Filled glyphs for both colours, text presentation forced with U+FE0E. */
export const PIECE_GLYPHS: Record<PieceType, string> = {
  k: "♚\uFE0E",
  q: "♛\uFE0E",
  r: "♜\uFE0E",
  b: "♝\uFE0E",
  n: "♞\uFE0E",
  p: "♟\uFE0E",
};

/**
 * The bundled Noto Sans Symbols 2 pieces sit about 0.11 of a square above the em-box centre that
 * `dominant-baseline="central"` puts on the square centre; this moves their ink back to the
 * middle (measured in Chromium for all six glyphs: within ±0.015 of a square afterwards).
 */
export const PIECE_DY = 0.11;

/** Five-pointed star around (0, 0): outer radius 0.34, inner 0.15 (board units). */
const STAR_OFFSETS = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 === 0 ? 0.34 : 0.15;
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  return [r * Math.cos(a), r * Math.sin(a)] as const;
});

function starPoints(cx: number, cy: number): string {
  return STAR_OFFSETS.map(([dx, dy]) => `${(cx + dx).toFixed(3)},${(cy + dy).toFixed(3)}`).join(" ");
}

const x = (sq: number) => sq & 7;
const y = (sq: number) => 7 - (sq >> 3);

/** Aria label of one square, e.g. "white bishop on c1" or "empty e4, target". */
export function squareLabel(
  position: Position,
  sq: number,
  flags: { target?: boolean; selected?: boolean; legal?: boolean } = {},
): string {
  const piece = position.board[sq];
  const name = squareName(sq);
  let label = piece ? `${piece.color === "w" ? "white" : "black"} ${PIECE_NAMES[piece.type]} on ${name}` : `empty ${name}`;
  if (flags.target) label += ", target";
  if (flags.selected) label += ", selected";
  if (flags.legal) label += ", legal move";
  return label;
}

function nextSquare(sq: number, key: string): number | null {
  const f = sq & 7;
  const r = sq >> 3;
  switch (key) {
    case "ArrowUp":
      return r < 7 ? sq + 8 : null;
    case "ArrowDown":
      return r > 0 ? sq - 8 : null;
    case "ArrowLeft":
      return f > 0 ? sq - 1 : null;
    case "ArrowRight":
      return f < 7 ? sq + 1 : null;
    case "Home":
      return sq - f;
    case "End":
      return sq - f + 7;
    default:
      return null;
  }
}

function BoardImpl({
  position,
  markers = EMPTY,
  selected = null,
  lastMove = null,
  dots = EMPTY,
  ring = null,
  highlights = EMPTY,
  pulse = null,
  shake = 0,
  onSquareClick,
  label = "Chess board",
  className = "",
}: BoardProps) {
  const [focusSq, setFocusSq] = useState<number>(selected ?? 4);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const interactive = !!onSquareClick;

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, sq: number) => {
    const next = nextSquare(sq, e.key);
    if (next === null) return;
    e.preventDefault();
    setFocusSq(next);
    buttons.current[next]?.focus();
  };

  const shakeClass = shake > 0 ? (shake % 2 === 1 ? styles.shakeA : styles.shakeB) : "";
  const tinted = new Set<number>(lastMove ? [lastMove.from, lastMove.to] : []);

  return (
    <div
      className={`relative aspect-square w-full select-none shadow-[0_24px_64px_-16px_rgb(0_0_0/0.65)] ${shakeClass} ${className}`}
      role={interactive ? "group" : undefined}
      aria-label={interactive ? label : undefined}
      data-shake={shake}
    >
      <svg
        viewBox="0 0 8 8"
        className="absolute inset-0 block h-full w-full"
        role={interactive ? undefined : "img"}
        aria-label={interactive ? undefined : label}
        aria-hidden={interactive ? true : undefined}
      >
        {SQUARES.map((sq) => (
          <rect
            key={`s${sq}`}
            x={x(sq)}
            y={y(sq)}
            width={1}
            height={1}
            fill={isLightSquare(sq) ? "var(--board-light)" : "var(--board-dark)"}
          />
        ))}

        {highlights.map((sq) => (
          <rect key={`h${sq}`} x={x(sq)} y={y(sq)} width={1} height={1} fill="var(--board-select)" opacity={0.45} />
        ))}
        {[...tinted].map((sq) => (
          <rect key={`m${sq}`} x={x(sq)} y={y(sq)} width={1} height={1} fill="var(--board-select)" opacity={0.4} />
        ))}
        {selected !== null ? (
          <rect x={x(selected)} y={y(selected)} width={1} height={1} fill="var(--board-select)" opacity={0.6} />
        ) : null}

        {/* Coordinates: rank numbers top-left of the a-file, file letters bottom-right of rank 1. */}
        {Array.from({ length: 8 }, (_, r) => (
          <text
            key={`r${r}`}
            x={0.05}
            y={7 - r + 0.05}
            fontSize={0.2}
            dominantBaseline="hanging"
            fill={isLightSquare(r * 8) ? "var(--board-dark)" : "var(--board-light)"}
            fontWeight={600}
          >
            {r + 1}
          </text>
        ))}
        {Array.from({ length: 8 }, (_, f) => (
          <text
            key={`f${f}`}
            x={f + 0.95}
            y={7.95}
            fontSize={0.2}
            textAnchor="end"
            fill={isLightSquare(f) ? "var(--board-dark)" : "var(--board-light)"}
            fontWeight={600}
          >
            {FILES[f]}
          </text>
        ))}

        {pulse !== null ? (
          <rect
            className={styles.hintPulse}
            x={x(pulse) + 0.04}
            y={y(pulse) + 0.04}
            width={0.92}
            height={0.92}
            fill="none"
            stroke="var(--brass)"
            strokeWidth={0.08}
            data-testid="hint-pulse"
          />
        ) : null}

        {markers.map((sq) => (
          <polygon
            key={`k${sq}`}
            points={starPoints(x(sq) + 0.5, y(sq) + 0.5)}
            fill="var(--brass)"
            stroke="var(--on-brass)"
            strokeWidth={0.04}
            strokeLinejoin="round"
            data-testid="marker"
          />
        ))}

        {SQUARES.map((sq) => {
          const p = position.board[sq];
          if (!p) return null;
          const white = p.color === "w";
          return (
            <text
              key={`p${sq}`}
              x={x(sq) + 0.5}
              y={y(sq) + 0.5 + PIECE_DY}
              fontSize={0.8}
              className="font-chess"
              textAnchor="middle"
              dominantBaseline="central"
              fill={white ? "var(--piece-white)" : "var(--piece-black)"}
              stroke={white ? "var(--piece-white-stroke)" : "var(--piece-black-stroke)"}
              strokeWidth={white ? 0.07 : 0.035}
              strokeLinejoin="round"
              style={{ paintOrder: "stroke" }}
              data-piece={`${p.color}${p.type}`}
            >
              {PIECE_GLYPHS[p.type]}
            </text>
          );
        })}

        {dots.map((sq) =>
          position.board[sq] ? (
            <circle
              key={`d${sq}`}
              cx={x(sq) + 0.5}
              cy={y(sq) + 0.5}
              r={0.44}
              fill="none"
              stroke="var(--piece-black)"
              strokeOpacity={0.3}
              strokeWidth={0.07}
              data-testid="dot"
            />
          ) : (
            <circle
              key={`d${sq}`}
              cx={x(sq) + 0.5}
              cy={y(sq) + 0.5}
              r={0.16}
              fill="var(--piece-black)"
              fillOpacity={0.3}
              data-testid="dot"
            />
          ),
        )}

        {ring ? (
          <rect
            key={`ring-${ring.square}-${ring.tone}`}
            className={styles.ringIn}
            x={x(ring.square) + 0.05}
            y={y(ring.square) + 0.05}
            width={0.9}
            height={0.9}
            rx={0.06}
            fill="none"
            stroke={ring.tone === "good" ? "var(--good)" : "var(--bad)"}
            strokeWidth={0.09}
            data-testid={`ring-${ring.tone}`}
          />
        ) : null}
      </svg>

      {interactive ? (
        <div className="absolute inset-0 grid grid-cols-8 grid-rows-8">
          {GRID_ORDER.map((sq) => (
            <button
              key={sq}
              ref={(el) => {
                buttons.current[sq] = el;
              }}
              type="button"
              tabIndex={sq === focusSq ? 0 : -1}
              aria-label={squareLabel(position, sq, {
                target: markers.includes(sq),
                selected: sq === selected,
                legal: dots.includes(sq),
              })}
              className="cursor-pointer bg-transparent focus-visible:outline-offset-[-3px]!"
              onClick={() => {
                setFocusSq(sq);
                onSquareClick(sq);
              }}
              onKeyDown={(e) => onKeyDown(e, sq)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The chess board, White at the bottom. Presentational and memoised: keep props stable. */
export const Board = memo(BoardImpl);
