"use client";

import { memo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Icon, PieceSprite } from "@/components/art";
import type { FxXY } from "@/components/fx";
import { FILES, PIECE_NAMES, fileOf, rankOf, squareName, type Piece, type Position } from "@/lib/chess";
import { LAND_MS, type BoardMotion } from "./motion";

export type RingTone = "good" | "bad";

export interface BoardRing {
  square: number;
  tone: RingTone;
}

export interface BoardMove {
  from: number;
  to: number;
}

export interface BoardWobble {
  square: number;
  /** Increment to wobble again. */
  n: number;
}

/** Which side is at the bottom of the board. */
export type BoardOrientation = "white" | "black";

export interface BoardProps {
  position: Position;
  /**
   * The side at the bottom (default White). With "black" the board is turned round: h1 top left,
   * a8 bottom right. Squares in every prop stay `0..63` with a1 = 0; only the drawing turns.
   */
  orientation?: BoardOrientation;
  /** ★ squares. */
  markers?: readonly number[];
  selected?: number | null;
  /** Tints the from and to squares. */
  lastMove?: BoardMove | null;
  /** Legal-target dots (corner marks on occupied squares). */
  dots?: readonly number[];
  /** A green or red ring on one square. */
  ring?: BoardRing | null;
  /** Highlighted squares (diagrams). */
  highlights?: readonly number[];
  /** A square that pulses (hint). */
  pulse?: number | null;
  /** Increment to shake the board once. 0 = no shake. */
  shake?: number;
  /**
   * The move that led to `position`: the board animates it (slide or hop, capture, castling, en
   * passant, promotion, check, checkmate, fork). Null shows the position as it is.
   */
  motion?: BoardMotion | null;
  /** The piece on this square shakes its head (a wrong answer). */
  wobble?: BoardWobble | null;
  /** Changes with every new exercise: the pieces pop in again. */
  setKey?: number | string;
  /** Omit for a read-only diagram (no buttons). */
  onSquareClick?: (square: number) => void;
  /** Accessible name of the board. */
  label?: string;
  className?: string;
}

const EMPTY: readonly number[] = [];
const SQUARES = Array.from({ length: 64 }, (_, i) => i);
const EIGHT = Array.from({ length: 8 }, (_, i) => i);

/** Column (0 = left) of a square as drawn. */
function colOf(sq: number, black: boolean): number {
  return black ? 7 - fileOf(sq) : fileOf(sq);
}

/** Row (0 = top) of a square as drawn. */
function rowOf(sq: number, black: boolean): number {
  return black ? rankOf(sq) : 7 - rankOf(sq);
}

/** The square drawn at `col`, `row` (0, 0 = top left). */
function squareAtCell(col: number, row: number, black: boolean): number {
  return black ? row * 8 + (7 - col) : (7 - row) * 8 + col;
}

/** Visual order of the button grid, top left to bottom right as drawn. */
const GRID_ORDER = {
  white: SQUARES.map((i) => squareAtCell(i % 8, Math.floor(i / 8), false)),
  black: SQUARES.map((i) => squareAtCell(i % 8, Math.floor(i / 8), true)),
} as const;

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

/** The centre of a square in viewport pixels, for effects. Null when the board is not in `root`. */
export function squarePoint(root: Element | null | undefined, sq: number): FxXY | null {
  const field = root?.querySelector("[data-board-field]");
  if (!field) return null;
  const rect = field.getBoundingClientRect();
  const cell = rect.width / 8;
  // The board marks a turned-round field, so effects land on the square as drawn.
  const black = field.getAttribute("data-orientation") === "black";
  return { x: rect.left + (colOf(sq, black) + 0.5) * cell, y: rect.top + (rowOf(sq, black) + 0.5) * cell };
}

/**
 * A point on the top or bottom rim of the board in `root`, `across` its width (0 left, 1 right):
 * where stamps land, so they cover the wooden frame and little of the squares.
 */
export function boardEdgePoint(
  root: Element | null | undefined,
  edge: "top" | "bottom",
  across = 0.5,
): FxXY | null {
  const field = root?.querySelector("[data-board-field]");
  if (!field) return null;
  const rect = field.getBoundingClientRect();
  const frame = (field.closest(".ig-board-frame") ?? field).getBoundingClientRect();
  return { x: rect.left + rect.width * across, y: edge === "top" ? frame.top : frame.bottom };
}

/** CSS pixels per sprite pixel of the pieces on the board in `root` (whole numbers, at least 1). */
export function boardSpriteScale(root: Element | null | undefined): number {
  const field = root?.querySelector("[data-board-field]");
  if (!field) return 1;
  // The same rule as `--px` in globals.css: a piece may overhang its square by 2 px a side.
  return Math.max(1, Math.floor((field.getBoundingClientRect().width / 8 + 4) / 16));
}

/** The square the key moves focus to, in the direction seen on screen. */
function nextSquare(sq: number, key: string, black: boolean): number | null {
  const c = colOf(sq, black);
  const r = rowOf(sq, black);
  switch (key) {
    case "ArrowUp":
      return r > 0 ? squareAtCell(c, r - 1, black) : null;
    case "ArrowDown":
      return r < 7 ? squareAtCell(c, r + 1, black) : null;
    case "ArrowLeft":
      return c > 0 ? squareAtCell(c - 1, r, black) : null;
    case "ArrowRight":
      return c < 7 ? squareAtCell(c + 1, r, black) : null;
    case "Home":
      return squareAtCell(0, r, black);
    case "End":
      return squareAtCell(7, r, black);
    default:
      return null;
  }
}

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** Column and row of a square in the grid as drawn, as CSS variables. */
function cellAt(sq: number, black: boolean, extra?: Record<`--${string}`, string | number>): Vars {
  return { "--f": colOf(sq, black), "--r": rowOf(sq, black), ...extra };
}

/** Where a piece that now stands on `to` came from, in squares on screen (the start of its slide). */
function slideFrom(from: number, to: number, black: boolean): Record<`--${string}`, number> {
  return { "--mx": colOf(from, black) - colOf(to, black), "--my": rowOf(from, black) - rowOf(to, black) };
}

function PieceArt({ piece, bodyClass = "" }: { piece: Piece; bodyClass?: string }) {
  return (
    <>
      <span className="ig-bd-piece-shadow" />
      <span className={`ig-bd-piece-body ${bodyClass}`}>
        <PieceSprite type={piece.type} color={piece.color} scale={1} className="ig-bd-piece-sprite" />
      </span>
    </>
  );
}

function BoardImpl({
  position,
  orientation = "white",
  markers = EMPTY,
  selected = null,
  lastMove = null,
  dots = EMPTY,
  ring = null,
  highlights = EMPTY,
  pulse = null,
  shake = 0,
  motion = null,
  wobble = null,
  setKey = 0,
  onSquareClick,
  label = "Chess board",
  className = "",
}: BoardProps) {
  const [focusSq, setFocusSq] = useState<number>(selected ?? 4);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const interactive = !!onSquareClick;
  const black = orientation === "black";
  const cell = (sq: number, extra?: Record<`--${string}`, string | number>) => cellAt(sq, black, extra);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, sq: number) => {
    const next = nextSquare(sq, e.key, black);
    if (next === null) return;
    e.preventDefault();
    setFocusSq(next);
    buttons.current[next]?.focus();
  };

  const shakeClass = shake > 0 ? (shake % 2 === 1 ? "ig-shake-a" : "ig-shake-b") : "";
  const tinted = lastMove ? [lastMove.from, lastMove.to] : EMPTY;
  const ev = motion?.event ?? null;
  const mid = motion?.id ?? 0;
  const rootStyle: Vars = { "--land": `${LAND_MS}ms` };

  return (
    <div
      className={`ig-board ${shakeClass} ${className}`}
      role={interactive ? "group" : "img"}
      aria-label={label}
      data-shake={shake}
      data-motion={motion ? mid : undefined}
      style={rootStyle}
    >
      <div className="ig-board-frame">
        <div aria-hidden="true">
          {EIGHT.map((r) => (
            <span key={`r${r}`} className="ig-board-coord ig-board-rank" style={{ "--r": black ? r : 7 - r } as Vars}>
              {r + 1}
            </span>
          ))}
          {EIGHT.map((col) => {
            // Files in the order drawn, left to right: a..h for White, h..a for Black.
            const f = black ? 7 - col : col;
            return (
              <span key={`f${f}`} className="ig-board-coord ig-board-file" style={{ "--f": col } as Vars}>
                {FILES[f]}
              </span>
            );
          })}
        </div>

        <div
          className="ig-board-field"
          data-board-field
          data-orientation={black ? "black" : undefined}
          aria-hidden={interactive ? undefined : true}
        >
          <div aria-hidden="true">
            {highlights.map((sq) => (
              <span key={`h${sq}`} className="ig-bd-cell ig-bd-sq-highlight" style={cell(sq)} data-testid="highlight" />
            ))}
            {tinted.map((sq) => (
              <span key={`m${sq}`} className="ig-bd-cell ig-bd-sq-moved" style={cell(sq)} />
            ))}
            {selected !== null ? <span className="ig-bd-cell ig-bd-sq-selected" style={cell(selected)} /> : null}
            {ev && ev.check !== null ? (
              <span key={`c${mid}`} className="ig-bd-cell ig-bd-check" style={cell(ev.check)} data-testid="check-flash" />
            ) : null}

            {pulse !== null ? (
              <span className="ig-bd-cell ig-bd-hint ig-hint-pulse" style={cell(pulse)} data-testid="hint-pulse" />
            ) : null}

            {markers.map((sq, i) => {
              const got = !!ev && ev.star && sq === ev.move.to;
              return (
                <span
                  key={got ? `k${sq}-${mid}` : `k${setKey}:${sq}`}
                  className={`ig-bd-cell ig-bd-star ${got ? "ig-bd-star-got" : "ig-bd-star-twinkle"}`}
                  style={cell(sq, { "--i": i })}
                  data-testid="marker"
                >
                  <Icon name="star" scale={1} className="ig-bd-star-sprite" />
                </span>
              );
            })}

            {SQUARES.map((sq) => {
              const p = position.board[sq];
              if (!p) return null;
              const id = `${p.color}${p.type}`;
              const name = squareName(sq);
              if (ev && sq === ev.move.to) {
                // The piece that moved. A promoted pawn arrives as a pawn (the ghost below) and
                // the new piece appears with a flash when it lands.
                const moveClass = ev.promotion ? "ig-bd-promote" : `ig-bd-move ${ev.hop ? "ig-bd-hop" : ""}`;
                return (
                  <span
                    key={`p${sq}-m${mid}`}
                    className={`ig-bd-cell ig-bd-piece ${moveClass}`}
                    style={cell(sq, slideFrom(ev.move.from, sq, black))}
                    data-piece={id}
                    data-square={name}
                    data-moving=""
                  >
                    <PieceArt piece={p} />
                  </span>
                );
              }
              if (ev && ev.castle && sq === ev.castle.rookTo) {
                return (
                  <span
                    key={`p${sq}-m${mid}`}
                    className="ig-bd-cell ig-bd-piece ig-bd-move"
                    style={cell(sq, slideFrom(ev.castle.rookFrom, sq, black))}
                    data-piece={id}
                    data-square={name}
                    data-moving=""
                  >
                    <PieceArt piece={p} />
                  </span>
                );
              }
              const toppled = !!ev && ev.mate && p.type === "k" && p.color !== ev.piece.color;
              // A king near the right edge falls to the left, so it stays on the board.
              const topple = toppled ? (colOf(sq, black) >= 6 ? "ig-bd-topple ig-bd-topple-left" : "ig-bd-topple") : "";
              const bob = sq === selected ? "ig-bd-bob" : "";
              const no = wobble && wobble.square === sq && wobble.n > 0 ? (wobble.n % 2 === 1 ? "ig-bd-no-a" : "ig-bd-no-b") : "";
              return (
                <span
                  key={`p${setKey}:${sq}:${id}`}
                  className={`ig-bd-cell ig-bd-piece ig-bd-piece-in ${topple}`}
                  style={cell(sq)}
                  data-piece={id}
                  data-square={name}
                  data-toppled={toppled ? "" : undefined}
                >
                  <PieceArt piece={p} bodyClass={`${bob} ${no}`} />
                </span>
              );
            })}

            {/* Ghosts of the move: what is no longer in the position but still seen for a moment. */}
            {ev && ev.capture ? (
              <span
                key={`g${mid}`}
                className={`ig-bd-cell ig-bd-piece ig-bd-ghost ${ev.capture.enPassant ? "ig-bd-ghost-ep" : "ig-bd-ghost-hold"}`}
                style={cell(ev.capture.square)}
                data-testid="ghost-captured"
              >
                <PieceArt piece={ev.capture.piece} />
              </span>
            ) : null}
            {ev && ev.promotion ? (
              <>
                <span
                  key={`gp${mid}`}
                  className="ig-bd-cell ig-bd-piece ig-bd-ghost ig-bd-ghost-move"
                  style={cell(ev.move.to, slideFrom(ev.move.from, ev.move.to, black))}
                  data-testid="ghost-pawn"
                >
                  <PieceArt piece={ev.piece} />
                </span>
                <span key={`gc${mid}`} className="ig-bd-cell ig-bd-crown" style={cell(ev.move.to)} data-testid="crown-drop">
                  <Icon name="crown" scale={1} className="ig-bd-star-sprite" />
                </span>
              </>
            ) : null}

            {dots.map((sq) => (
              <span
                key={`d${sq}`}
                className={`ig-bd-cell ig-bd-dot ${position.board[sq] ? "ig-bd-dot-piece" : "ig-bd-dot-empty"}`}
                style={cell(sq)}
                data-testid="dot"
              />
            ))}

            {ring ? (
              <span
                key={`ring-${ring.square}-${ring.tone}`}
                className={`ig-bd-cell ig-bd-ring ig-bd-ring-${ring.tone} ig-ring-in`}
                style={cell(ring.square)}
                data-testid={`ring-${ring.tone}`}
              />
            ) : null}

            {ev && ev.forks.length >= 2 ? (
              <>
                <svg key={`fl${mid}`} className="ig-bd-fork" viewBox="0 0 8 8" data-testid="fork-lines">
                  {ev.forks.map((sq) => {
                    const x1 = colOf(ev.move.to, black) + 0.5;
                    const y1 = rowOf(ev.move.to, black) + 0.5;
                    const x2 = colOf(sq, black) + 0.5;
                    const y2 = rowOf(sq, black) + 0.5;
                    return (
                      <g key={sq}>
                        <line className="ig-bd-fork-line ig-bd-fork-edge" pathLength={1} x1={x1} y1={y1} x2={x2} y2={y2} />
                        <line className="ig-bd-fork-line" pathLength={1} x1={x1} y1={y1} x2={x2} y2={y2} />
                      </g>
                    );
                  })}
                </svg>
                {ev.forks.map((sq) => (
                  <span key={`ft${mid}-${sq}`} className="ig-bd-cell ig-bd-fork-target" style={cell(sq)} />
                ))}
              </>
            ) : null}
          </div>

          {interactive ? (
            <div className="absolute inset-0 grid grid-cols-8 grid-rows-8">
              {GRID_ORDER[orientation].map((sq) => (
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
      </div>
    </div>
  );
}

/**
 * The chess board, White at the bottom unless `orientation` is "black": a wooden frame with the coordinates, pixel pieces on
 * ground shadows, and the animation of the last move. All sizes are whole CSS pixels worked out
 * in CSS from the width of the board (`--sq`, `--px` in globals.css), so sprites stay crisp at
 * any size. Presentational and memoised: keep props stable.
 */
export const Board = memo(BoardImpl);
