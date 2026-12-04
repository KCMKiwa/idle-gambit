// What a move does on the board, derived from the position through the rules engine (never from
// the lesson id), plus the shared timing of the move animation. Pure: no DOM, no clock.
import {
  KNIGHT_TARGETS,
  applyMove,
  capturedSquare,
  fileOf,
  findKing,
  inCheck,
  isCastlingMove,
  isCheckmate,
  isEnPassantMove,
  opposite,
  rankOf,
  squareAt,
  type Move,
  type Piece,
  type PieceType,
  type Position,
} from "@/lib/chess";

/** Time from the start of a move until the piece lands (ms). The CSS reads it as `--land`. */
export const LAND_MS = 220;
/** Extra time after the landing for the squash, the capture burst and the stamps to start. */
export const SETTLE_MS = 140;

/** The pieces a knight "forks": attacking two or more of them at once is a fork. */
const FORK_PRIZES: readonly PieceType[] = ["k", "q", "r"];

export interface MoveEvent {
  move: Move;
  /** The piece that moves, as it stands before the move (a pawn for a promotion). */
  piece: Piece;
  /** The position after the move. */
  after: Position;
  /** Knights hop in an arc; every other piece slides. */
  hop: boolean;
  /** The captured piece and the square it stood on (differs from `move.to` for en passant). */
  capture: { square: number; piece: Piece; enPassant: boolean } | null;
  /** Castling: where the rook comes from and goes to. */
  castle: { rookFrom: number; rookTo: number } | null;
  /** The piece a pawn turns into on the last rank. */
  promotion: PieceType | null;
  /** The square of the enemy king when the move gives check. */
  check: number | null;
  mate: boolean;
  /** Squares of the enemy king, queen and rooks the moved knight attacks, when there are two or more. */
  forks: readonly number[];
  /** The move lands on a ★. */
  star: boolean;
}

const NO_FORKS: readonly number[] = [];

/** Everything the board and the effects need to know about `move` played in `position`. */
export function describeMove(position: Position, move: Move, markers: readonly number[] = NO_FORKS): MoveEvent | null {
  const piece = position.board[move.from];
  if (!piece) return null;
  const after = applyMove(position, move);
  const enemy = opposite(piece.color);

  const capSq = capturedSquare(position, move);
  const capPiece = capSq !== null ? position.board[capSq] : null;
  const capture =
    capSq !== null && capPiece ? { square: capSq, piece: capPiece, enPassant: isEnPassantMove(position, move) } : null;

  let castle: MoveEvent["castle"] = null;
  if (isCastlingMove(position, move)) {
    const kingside = fileOf(move.to) > fileOf(move.from);
    const rank = rankOf(move.from);
    castle = { rookFrom: squareAt(kingside ? 7 : 0, rank), rookTo: squareAt(kingside ? 5 : 3, rank) };
  }

  const landed = after.board[move.to];
  const promotion = piece.type === "p" && landed && landed.type !== "p" ? landed.type : null;

  const givesCheck = inCheck(after, enemy);
  const check = givesCheck ? findKing(after, enemy) : null;

  let forks: readonly number[] = NO_FORKS;
  if (landed && landed.type === "n") {
    const hit = KNIGHT_TARGETS[move.to].filter((sq) => {
      const p = after.board[sq];
      return !!p && p.color === enemy && FORK_PRIZES.includes(p.type);
    });
    if (hit.length >= 2) forks = hit;
  }

  return {
    move,
    piece,
    after,
    hop: piece.type === "n",
    capture,
    castle,
    promotion,
    check,
    mate: givesCheck && isCheckmate(after),
    forks,
    star: markers.includes(move.to),
  };
}

/** The stamp of a move ("CHECK!"), most important first; empty for a quiet move. */
export function moveStamps(event: MoveEvent): string[] {
  const stamps: string[] = [];
  if (event.mate) stamps.push("CHECKMATE!");
  else if (event.check !== null) stamps.push("CHECK!");
  if (event.castle) stamps.push("CASTLED");
  if (event.promotion) stamps.push("PROMOTED!");
  if (event.forks.length >= 2) stamps.push("FORK!");
  return stamps;
}

/** One animated move for the board. A new `id` restarts the animation. */
export interface BoardMotion {
  id: number;
  event: MoveEvent;
}
