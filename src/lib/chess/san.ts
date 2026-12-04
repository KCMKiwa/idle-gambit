import {
  applyMove,
  inCheck,
  isCapture,
  isCastlingMove,
  legalMoves,
  moveToUci,
} from "./moves";
import { FILES, fileOf, rankOf, squareName } from "./squares";
import type { Move, PieceType, Position, PromotionType } from "./types";

const PIECE_LETTER: Record<PieceType, string> = { p: "", n: "N", b: "B", r: "R", q: "Q", k: "K" };

/**
 * Standard algebraic notation of a legal move: "e4", "Nbd7", "R1e2", "exd6", "e8=Q+", "O-O-O#".
 * Disambiguation uses the file when that is enough, else the rank, else both. The suffix is "+" for
 * check and "#" for mate. The move must be legal in `position` (not checked).
 */
export function toSan(position: Position, move: Move): string {
  const piece = position.board[move.from];
  if (!piece) throw new Error(`No piece on ${squareName(move.from)}`);
  let san: string;
  if (isCastlingMove(position, move)) {
    san = fileOf(move.to) > fileOf(move.from) ? "O-O" : "O-O-O";
  } else {
    const capture = isCapture(position, move);
    if (piece.type === "p") {
      san = capture ? FILES[fileOf(move.from)] + "x" : "";
      san += squareName(move.to);
      if (rankOf(move.to) === 7 || rankOf(move.to) === 0) san += "=" + (move.promotion ?? "q").toUpperCase();
    } else {
      san = PIECE_LETTER[piece.type];
      const rivals = legalMoves(position).filter((m) => {
        if (m.to !== move.to || m.from === move.from) return false;
        const other = position.board[m.from];
        return !!other && other.type === piece.type;
      });
      if (rivals.length > 0) {
        const sameFile = rivals.some((m) => fileOf(m.from) === fileOf(move.from));
        const sameRank = rivals.some((m) => rankOf(m.from) === rankOf(move.from));
        if (!sameFile) san += FILES[fileOf(move.from)];
        else if (!sameRank) san += String(rankOf(move.from) + 1);
        else san += squareName(move.from);
      }
      if (capture) san += "x";
      san += squareName(move.to);
    }
  }
  const next = applyMove(position, move);
  if (inCheck(next, next.turn)) san += legalMoves(next).length === 0 ? "#" : "+";
  return san;
}

/** UCI notation ("e2e4", "e7e8q"); the same as `moveToUci`. */
export function toUci(move: Move): string {
  return moveToUci(move);
}

/**
 * The legal move a UCI string names in `position`, or null when the string is malformed or the
 * move is not legal. A promotion without a piece letter ("e7e8") is not accepted.
 */
export function parseUci(position: Position, uci: string): Move | null {
  const m = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci.trim().toLowerCase());
  if (!m) return null;
  const want = m[1] + m[2] + (m[3] ?? "");
  return legalMoves(position).find((move) => moveToUci(move) === want) ?? null;
}

const SAN_RE = /^([NBRQK])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([NBRQnbrq]))?$/;

/**
 * The legal move a SAN string names in `position`, or null when it names no legal move or more than
 * one. Lenient about decoration: "+", "#", "!", "?", "e.p.", a missing or superfluous "x", over-
 * disambiguation ("Ngf3"), "0-0" for "O-O" and a promotion without "=" ("e8Q"). A pawn move to
 * the last rank without a promotion piece is read as a queen promotion.
 */
export function parseSan(position: Position, san: string): Move | null {
  let text = san.trim().replace(/[+#!?]+$/, "").replace(/\s*e\.p\.$/, "");
  text = text.replace(/0/g, "O");
  const legal = legalMoves(position);
  if (text === "O-O" || text === "O-O-O") {
    const kingSide = text === "O-O";
    const found = legal.filter(
      (m) => isCastlingMove(position, m) && (fileOf(m.to) > fileOf(m.from)) === kingSide,
    );
    return found.length === 1 ? found[0] : null;
  }
  const m = SAN_RE.exec(text);
  if (!m) return null;
  const [, pieceLetter, fromFile, fromRank, , target, promo] = m;
  const type: PieceType = pieceLetter ? (pieceLetter.toLowerCase() as PieceType) : "p";
  const to = FILES.indexOf(target[0]) + (Number(target[1]) - 1) * 8;
  const promotion = promo ? (promo.toLowerCase() as PromotionType) : undefined;
  if (promotion && type !== "p") return null;
  const candidates = legal.filter((mv) => {
    const p = position.board[mv.from];
    if (!p || p.type !== type || mv.to !== to) return false;
    if (fromFile && FILES[fileOf(mv.from)] !== fromFile) return false;
    if (fromRank && String(rankOf(mv.from) + 1) !== fromRank) return false;
    if (mv.promotion) return mv.promotion === (promotion ?? "q");
    return !promotion;
  });
  // Castling written as a king move ("Kg1") is not SAN; leave it to the caller.
  const unique = candidates.filter((mv) => !isCastlingMove(position, mv));
  return unique.length === 1 ? unique[0] : null;
}
