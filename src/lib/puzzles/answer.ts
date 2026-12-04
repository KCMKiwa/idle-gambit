import {
  PIECE_NAMES,
  applyMove,
  attackersOf,
  castlingProblem,
  fileOf,
  inCheck,
  isCapture,
  isLegalMove,
  legalMoves,
  legalMovesFrom,
  pseudoLegalMovesFrom,
  rankOf,
  sameMove,
  squareAt,
  squareName,
} from "../chess";
import type { CastlingProblem, Move, Piece, Position } from "../chess";
import { PIECE_VALUES } from "./build";
import { forkTargets } from "./generators/fork";
import { ESCAPE_WAY_TEXT, escapeWay } from "./generators/tactics";
import type { AnswerResult, Exercise } from "./types";

const wrong = (message: string): AnswerResult => ({ correct: false, message });

function describe(p: Piece, sq: number): string {
  return `${p.color === "w" ? "your" : "the black"} ${PIECE_NAMES[p.type]} on ${squareName(sq)}`;
}

/**
 * The UI always promotes to a queen: a pawn move to the last rank without a piece becomes a queen
 * promotion, and a promotion piece on any other move is dropped.
 */
export function normalizeMove(pos: Position, move: Move): Move {
  const p = pos.board[move.from];
  const promotes = !!p && p.type === "p" && (rankOf(move.to) === 7 || rankOf(move.to) === 0);
  if (promotes) return { from: move.from, to: move.to, promotion: move.promotion ?? "q" };
  return { from: move.from, to: move.to };
}

/** First piece strictly between two squares on a line or diagonal, or null. */
function firstBetween(pos: Position, from: number, to: number): number | null {
  const df = Math.sign(fileOf(to) - fileOf(from));
  const dr = Math.sign(rankOf(to) - rankOf(from));
  let f = fileOf(from) + df;
  let r = rankOf(from) + dr;
  while (squareAt(f, r) !== to) {
    const s = squareAt(f, r);
    if (pos.board[s]) return s;
    f += df;
    r += dr;
  }
  return null;
}

const CASTLING_TEXT: Record<CastlingProblem, string> = {
  "no-right": "You cannot castle on that side: the king or that rook has already moved.",
  "pieces-missing": "You cannot castle on that side: the king and a rook must still stand on their starting squares.",
  "path-blocked": "You cannot castle while pieces stand between the king and the rook.",
  "in-check": "You cannot castle while your king is in check.",
  "through-check": "You cannot castle through check: the king would pass over a square Black attacks.",
  "into-check": "You cannot castle into check: the king would land on a square Black attacks.",
};

/** Why the piece cannot make this move by its movement pattern (move is not pseudo-legal). */
function patternReason(pos: Position, piece: Piece, from: number, to: number): string {
  const df = fileOf(to) - fileOf(from);
  const dr = rankOf(to) - rankOf(from);
  const adf = Math.abs(df);
  const adr = Math.abs(dr);
  const blockedBy = (): string | null => {
    const s = firstBetween(pos, from, to);
    return s === null ? null : `The ${PIECE_NAMES[piece.type]} cannot jump over ${describe(pos.board[s]!, s)}.`;
  };
  switch (piece.type) {
    case "p": {
      if (dr < 0) return "Pawns never move backwards.";
      if (dr === 0) return "Pawns never move sideways. They move straight forward.";
      if (df === 0) {
        if (dr === 1) return "Pawns cannot capture straight ahead. They capture one square diagonally forward.";
        if (dr === 2) {
          if (rankOf(from) !== 1) return "A pawn may move two squares only from its starting square.";
          const mid = from + 8;
          if (pos.board[mid]) return `The pawn cannot jump over ${describe(pos.board[mid]!, mid)}.`;
          return "Pawns cannot capture straight ahead. They capture one square diagonally forward.";
        }
        return "A pawn moves only one square forward (two from its starting square).";
      }
      if (adf === 1 && dr === 1) return "Pawns move diagonally only when they capture a piece.";
      return "Pawns move straight forward and capture one square diagonally forward.";
    }
    case "n":
      return "Knights jump in an L: two squares in one direction, then one square to the side.";
    case "b":
      if (adf !== adr) return "Bishops stay on their diagonals.";
      return blockedBy() ?? "The bishop cannot reach that square.";
    case "r":
      if (df !== 0 && dr !== 0) return "Rooks move in straight lines along a row or a column, never diagonally.";
      return blockedBy() ?? "The rook cannot reach that square.";
    case "q":
      if (df !== 0 && dr !== 0 && adf !== adr) {
        return (adf === 1 && adr === 2) || (adf === 2 && adr === 1)
          ? "The queen cannot jump like a knight. She moves along rows, columns and diagonals."
          : "The queen moves along rows, columns and diagonals only.";
      }
      return blockedBy() ?? "The queen cannot reach that square.";
    case "k": {
      const home = piece.color === "w" ? 4 : 60;
      if (from === home && dr === 0 && adf === 2) {
        const problem = castlingProblem(pos, df > 0 ? "K" : "Q");
        if (problem) return CASTLING_TEXT[problem];
      }
      return "The king moves only one square at a time.";
    }
  }
}

/** Why a move is not legal in `pos` (White to move). */
export function illegalReason(pos: Position, move: Move): string {
  const piece = pos.board[move.from];
  if (!piece) return `There is no piece on ${squareName(move.from)}.`;
  if (piece.color !== pos.turn) return "That is a black piece. You play White.";
  if (move.from === move.to) return "Move the piece to a different square.";
  const target = pos.board[move.to];
  if (target && target.color === piece.color) {
    if (piece.type === "k" && target.type === "r" && rankOf(move.from) === rankOf(move.to)) {
      return "To castle, move the king two squares toward the rook. The rook then jumps over by itself.";
    }
    return "You cannot capture your own piece.";
  }
  const pseudo = pseudoLegalMovesFrom(pos, move.from).some((m) => m.from === move.from && m.to === move.to);
  if (!pseudo) return patternReason(pos, piece, move.from, move.to);

  // The move fits the piece, so it must leave the own king attacked.
  const after = applyMove(pos, move);
  const enemy = pos.turn === "w" ? "b" : "w";
  if (piece.type === "k") {
    const attackers = attackersOf(after, move.to, enemy);
    const by = attackers.length ? `: ${describe(after.board[attackers[0]]!, attackers[0])} attacks it` : "";
    return inCheck(pos, pos.turn)
      ? `Your king would still be in check on ${squareName(move.to)}${by}.`
      : `The king may not step onto ${squareName(move.to)}${by}.`;
  }
  if (inCheck(pos, pos.turn)) return "Your king is in check, and after that move it would still be in check.";
  const king = after.board.findIndex((p) => !!p && p.type === "k" && p.color === pos.turn);
  const attackers = king >= 0 ? attackersOf(after, king, enemy) : [];
  const by = attackers.length ? ` to ${describe(after.board[attackers[0]]!, attackers[0])}` : "";
  return `That move is not allowed: it would leave your king open${by}.`;
}

/** Message for a legal move that is not a solution. */
function lessonReason(ex: Exercise, move: Move): string {
  const pos = ex.position;
  const piece = pos.board[move.from]!;
  switch (ex.lessonId) {
    case "pawn":
    case "rook":
    case "bishop":
    case "knight":
    case "queen":
    case "king":
      return "That move is legal, but it does not land on a ★.";
    case "capture":
      return "That move is legal, but it does not capture anything.";
    case "check":
      return "That move is legal, but it does not give check.";
    case "escape":
      return "That move gets out of check, but the board always promotes a pawn to a queen.";
    case "values": {
      if (!isCapture(pos, move)) return "That move does not capture anything. Take the most valuable black piece.";
      const taken = pos.board[move.to]!.type;
      const best = pos.board[ex.solutions[0].to]!.type;
      return `You took the ${PIECE_NAMES[taken]} (worth ${PIECE_VALUES[taken]}), but the ${PIECE_NAMES[best]} is worth ${PIECE_VALUES[best]}. Take the most valuable piece.`;
    }
    case "mate1": {
      const after = applyMove(pos, move);
      if (!inCheck(after, "b")) return "That move does not give check, so it cannot be checkmate.";
      const replies = legalMoves(after);
      const kingMove = replies.find((m) => after.board[m.from]!.type === "k");
      if (kingMove && !isCapture(after, kingMove)) {
        return `That is check, but not mate: the black king can escape to ${squareName(kingMove.to)}.`;
      }
      const capture = replies.find((m) => isCapture(after, m));
      if (capture) {
        return `That is check, but not mate: Black can capture ${describe(after.board[capture.to]!, capture.to)}.`;
      }
      return "That is check, but not mate: Black can block the check.";
    }
    case "special":
      if (ex.kind === "enpassant") {
        return "That move is legal, but it is not the en passant capture. Move your pawn diagonally onto the square right behind the black pawn.";
      }
      if (ex.kind === "promotion") {
        return "That move is legal, but it does not promote. Move a pawn onto the last row.";
      }
      if (piece.type === "k") {
        return "That is an ordinary king move, not castling. To castle, move the king two squares toward a rook.";
      }
      return "That move is legal, but it is not castling. To castle, move the king two squares toward a rook.";
    case "fork": {
      if (piece.type !== "n") return "Use your knight: it can attack two pieces at once.";
      const after = applyMove(pos, move);
      const attackers = attackersOf(after, move.to, "b");
      if (attackers.length) {
        return `On ${squareName(move.to)} the knight would be captured by ${describe(after.board[attackers[0]]!, attackers[0])}.`;
      }
      const targets = forkTargets(after, move.to).length;
      if (targets === 0) return "From that square the knight attacks none of the king, queen or rooks.";
      return "From that square the knight attacks only one big piece. A fork attacks two at once.";
    }
  }
}

/** Checks a move against the exercise. The message explains the rule when the move is wrong. */
export function checkAnswer(ex: Exercise, rawMove: Move): AnswerResult {
  const pos = ex.position;
  const move = normalizeMove(pos, rawMove);
  if (ex.solutions.some((s) => sameMove(s, move))) {
    if (ex.lessonId === "escape") {
      return { correct: true, message: `${ESCAPE_WAY_TEXT[escapeWay(pos, move)]} ${ex.explain}` };
    }
    return { correct: true, message: ex.explain };
  }
  if (!isLegalMove(pos, move)) return wrong(illegalReason(pos, move));
  return wrong(lessonReason(ex, move));
}

/** Squares the piece on `from` can legally move to (for hints and the post-answer reveal). */
export function legalTargets(ex: Exercise, from: number): number[] {
  return [...new Set(legalMovesFrom(ex.position, from).map((m) => m.to))];
}
