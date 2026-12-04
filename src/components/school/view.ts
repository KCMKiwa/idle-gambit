// View helpers of the Master Class screen (no game maths): board state after a move, selection
// help, notation, timing.
import { legalMovesFrom, toSan, type Color, type Move, type Position } from "@/lib/chess";
import type { BoardMove } from "@/components/training/Board";
import { describeMove, LAND_MS, type BoardMotion } from "@/components/training/motion";

/** The opponent's reply (mate in two, opening lines, endgames) starts this long after the player's move. */
export const REPLY_MS = 420;
/** The endgame defender "thinks" this long before its move is shown. */
export const DEFEND_MS = 400;
/** After a line or an endgame ends: the next one starts after this beat. */
export const NEXT_LINE_MS = 1100;

export const NO_SQUARES: readonly number[] = [];

/** The board after `move`: the new position, the last-move tint and the animation of the move. */
export interface MoveView {
  position: Position;
  lastMove: BoardMove;
  motion: BoardMotion | null;
}

/** `move` played in `before`, animated; `motionId` must differ from the previous move's. */
export function moveView(before: Position, move: Move, motionId: number, markers: readonly number[] = NO_SQUARES): MoveView {
  const event = describeMove(before, move, markers);
  return {
    position: event ? event.after : before,
    lastMove: { from: move.from, to: move.to },
    motion: event ? { id: motionId, event } : null,
  };
}

/** The square of the only piece of `color` that can move, or null when there are several (or none). */
export function onlyMover(position: Position, color: Color): number | null {
  let found: number | null = null;
  for (let sq = 0; sq < 64; sq++) {
    const p = position.board[sq];
    if (!p || p.color !== color || legalMovesFrom(position, sq).length === 0) continue;
    if (found !== null) return null;
    found = sq;
  }
  return found;
}

/** The squares the piece on `from` can move to. */
export function targetsFrom(position: Position, from: number): number[] {
  return [...new Set(legalMovesFrom(position, from).map((m) => m.to))];
}

/** The legal move from → to (promotions become a queen), or null. */
export function legalMove(position: Position, from: number, to: number): Move | null {
  const moves = legalMovesFrom(position, from).filter((m) => m.to === to);
  return moves.find((m) => !m.promotion || m.promotion === "q") ?? null;
}

/** Standard notation of `move` in `position` ("Nf3", "O-O"). */
export function sanOf(position: Position, move: Move): string {
  try {
    return toSan(position, move);
  } catch {
    return "";
  }
}

/** When a reply may start after a move that lands now (the slide plus a short look). */
export function replyDelay(reduced: boolean): number {
  return reduced ? REPLY_MS : LAND_MS + REPLY_MS;
}
