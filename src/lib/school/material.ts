// Material counting and static exchange evaluation (SEE).
import {
  PIECE_NAMES,
  applyMove,
  attackersOf,
  capturedSquare,
  findKing,
  isCapture,
  isSquareAttacked,
  makePiece,
  opposite,
  pseudoLegalMoves,
  rankOf,
  squareName,
} from "../chess";
import type { Color, Move, Piece, PieceType, Position } from "../chess";

export const VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Order in which attackers join an exchange: cheapest first, the king last. */
const ORDER: Record<PieceType, number> = { p: 1, n: 3, b: 3.1, r: 5, q: 9, k: 100 };

const NO_CASTLING = { wK: false, wQ: false, bK: false, bQ: false };

type Board = (Piece | null)[];

const onBoardPos = (board: Board, turn: Color): Position => ({ board, turn, castling: NO_CASTLING, epSquare: null });

/** White's material minus Black's (kings count 0). */
export function material(pos: Position): number {
  let sum = 0;
  for (const p of pos.board) if (p) sum += p.color === "w" ? VALUES[p.type] : -VALUES[p.type];
  return sum;
}

/** "your knight on e4" / "the black bishop on c5". */
export function describePiece(p: Piece, sq: number): string {
  return `${p.color === "w" ? "your" : "the black"} ${PIECE_NAMES[p.type]} on ${squareName(sq)}`;
}

/** The type a pawn becomes when the move promotes it, or null. */
function promotionOf(pos: Position, move: Move): PieceType | null {
  const p = pos.board[move.from];
  if (!p || p.type !== "p") return null;
  const last = p.color === "w" ? 7 : 0;
  return rankOf(move.to) === last ? (move.promotion ?? "q") : null;
}

/**
 * The cheapest piece of `side` that can capture on `sq` without leaving its own king attacked.
 * Works on the exchange board as it stands, so pieces behind others (x-rays) join once the
 * front piece has gone, and pinned pieces or a king walking into a defended square are skipped.
 */
export function cheapestLegalAttacker(board: Board, sq: number, side: Color): number | null {
  const attackers = attackersOf(onBoardPos(board, side), sq, side);
  attackers.sort((a, b) => ORDER[board[a]!.type] - ORDER[board[b]!.type]);
  for (const a of attackers) {
    const next = board.slice();
    next[sq] = next[a];
    next[a] = null;
    const king = findKing(onBoardPos(next, side), side);
    if (king === null || !isSquareAttacked(onBoardPos(next, side), king, opposite(side))) return a;
  }
  return null;
}

/**
 * Static exchange evaluation of a legal move: the material the mover's side wins (positive) or
 * loses (negative) on the target square if both sides keep capturing there with their cheapest
 * piece and each side may stop when continuing would cost it. For a quiet move this is 0 when the
 * piece is safe on its new square and negative when it can be won.
 */
export function see(pos: Position, move: Move): number {
  const board = pos.board.slice();
  const mover = board[move.from];
  if (!mover) return 0;
  const capSq = capturedSquare(pos, move);
  const gain: number[] = [capSq === null ? 0 : VALUES[board[capSq]!.type]];
  if (capSq !== null) board[capSq] = null;
  const promo = promotionOf(pos, move);
  const placed = promo ? makePiece(mover.color, promo) : mover;
  if (promo) gain[0] += VALUES[promo] - VALUES.p;
  board[move.from] = null;
  board[move.to] = placed;

  let onSquare = VALUES[placed.type];
  let side = opposite(mover.color);
  let d = 0;
  for (;;) {
    const a = cheapestLegalAttacker(board, move.to, side);
    if (a === null) break;
    d++;
    gain[d] = onSquare - gain[d - 1];
    onSquare = VALUES[board[a]!.type];
    board[move.to] = board[a];
    board[a] = null;
    side = opposite(side);
  }
  while (d > 0) {
    gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
    d--;
  }
  return gain[0] === 0 ? 0 : gain[0]; // no -0
}

/** The same position with `color` to move (no en passant). */
export function withTurn(pos: Position, color: Color): Position {
  return pos.turn === color ? pos : { ...pos, turn: color, epSquare: null };
}

/**
 * Calls `fn` for every legal move of the side to move with the position after it. Promotions only
 * to a queen (the board always promotes to a queen). One `applyMove` per move.
 */
export function forEachLegal(pos: Position, fn: (m: Move, after: Position) => boolean | void): void {
  const own = pos.turn;
  const hasKing = findKing(pos, own) !== null;
  for (const m of pseudoLegalMoves(pos)) {
    if (m.promotion && m.promotion !== "q") continue;
    const after = applyMove(pos, m);
    if (hasKing) {
      const k = findKing(after, own);
      if (k !== null && isSquareAttacked(after, k, opposite(own))) continue;
    }
    if (fn(m, after) === false) return;
  }
}

/** Legal moves (queen promotions only). */
export function uiLegalMoves(pos: Position): Move[] {
  const out: Move[] = [];
  forEachLegal(pos, (m) => {
    out.push(m);
  });
  return out;
}

export interface CaptureThreat {
  move: Move;
  /** SEE of the capture for the capturing side. */
  gain: number;
}

/** The legal capture by `color` with the best SEE, or null when `color` has no capture. */
export function bestCapture(pos: Position, color: Color): CaptureThreat | null {
  const p = withTurn(pos, color);
  let best = null as CaptureThreat | null;
  forEachLegal(p, (m) => {
    if (!isCapture(p, m)) return;
    const gain = see(p, m);
    // Equal gains: prefer the cheaper capturer (the natural way to take).
    const cheaper = !!best && ORDER[p.board[m.from]!.type] < ORDER[p.board[best.move.from]!.type];
    if (!best || gain > best.gain || (gain === best.gain && cheaper)) best = { move: m, gain };
  });
  return best;
}

/** Material a move takes off the board (including a promotion's gain). */
export function capturedValue(pos: Position, move: Move): number {
  const sq = capturedSquare(pos, move);
  const promo = promotionOf(pos, move);
  return (sq === null ? 0 : VALUES[pos.board[sq]!.type]) + (promo ? VALUES[promo] - VALUES.p : 0);
}

export interface MoveRisk {
  /** Material taken by the move minus the best SEE of the opponent's captures afterwards. */
  net: number;
  /** The opponent's best capture afterwards when it wins material, else null. */
  threat: CaptureThreat | null;
}

/**
 * What a move risks by SEE: the material it captures, minus what the opponent can then win with
 * its best capture. `net >= 0` means the move does not lose material to a capture.
 */
export function moveRisk(pos: Position, move: Move): MoveRisk {
  const after = applyMove(pos, move);
  const best = bestCapture(after, after.turn);
  const threat = best && best.gain > 0 ? best : null;
  return { net: capturedValue(pos, move) - (threat ? threat.gain : 0), threat };
}

/** "the pawn on d6" for the cheapest piece that would capture on the target of `threat`. */
export function captureText(pos: Position, threat: CaptureThreat): string {
  const by = pos.board[threat.move.from]!;
  const victimSq = capturedSquare(withTurn(pos, by.color), threat.move) ?? threat.move.to;
  const victim = pos.board[victimSq]!;
  return `${describePiece(victim, victimSq)} with the ${PIECE_NAMES[by.type]} on ${squareName(threat.move.from)}`;
}
