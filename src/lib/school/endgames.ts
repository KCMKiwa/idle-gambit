// Chapter "Winning Endgames": starting positions, move limits and method texts. The defence (the
// black king's moves) is played by the bot; this module only sets the task and judges the result.
import { inCheck, isCheckmate, isStalemate, legalMoves, parseFen, squareDistance } from "../chess";
import type { PieceType, Position } from "../chess";
import { black, emptyBoard, isSanePosition, placeRandom, white, whiteToMove } from "../puzzles/build";
import { randInt } from "../puzzles/rng";
import type { Rng } from "../puzzles/rng";
import type { EndgameKind, EndgameOutcome, EndgameSetup } from "./types";

export const ENDGAME_KINDS: readonly EndgameKind[] = ["KRRvK", "KQvK", "KRvK"];

interface EndgameInfo {
  name: string;
  moveLimit: number;
  pieces: PieceType[];
  method: string;
  /** One short tip that fits this endgame only (the trainer shows it beside the method). */
  tip: string;
  fallback: string;
}

export const ENDGAME_INFO: Record<EndgameKind, EndgameInfo> = {
  KRRvK: {
    name: "Two rooks against a king",
    moveLimit: 12,
    pieces: ["r", "r"],
    method:
      "The ladder: one rook guards a row, the other gives check on the next row, and the king must step back. Swap jobs and repeat until the king is on the edge. If the king comes close to a rook, move that rook far away along its row.",
    tip: "Keep both rooks far from the black king. If it attacks one, slide that rook to the other side of the board.",
    fallback: "8/8/8/3k4/8/8/8/R3K2R w - - 0 1",
  },
  KQvK: {
    name: "Queen against a king",
    moveLimit: 15,
    pieces: ["q"],
    method:
      "The box: put your queen a knight's jump away from the black king, and keep doing that as it moves, so its box gets smaller. Once it is stuck on the edge, bring your own king close and mate. Always leave the black king a move: a king with no move that is not in check is stalemate, a draw.",
    tip: "Stay a knight's jump from the black king, and never take its last square before the mating move.",
    fallback: "8/8/8/3k4/8/8/8/2Q1K3 w - - 0 1",
  },
  KRvK: {
    name: "Rook against a king",
    moveLimit: 25,
    pieces: ["r"],
    method:
      "The box: your rook cuts the black king into a box. Bring your king up to protect the rook, then make the box one line smaller at a time. When the kings stand face to face with one square between them, give check on the edge.",
    tip: "Keep your rook guarded by your king and make the box one line smaller at a time.",
    fallback: "8/8/8/3k4/8/8/8/R3K3 w - - 0 1",
  },
};

export const endgamePrompt = (kind: EndgameKind): string =>
  `Checkmate within ${ENDGAME_INFO[kind].moveLimit} moves. Black defends as well as it can.`;

/**
 * Starting position checks: legal (sane, both kings, Black not in check), White has a move, the
 * black king has a move too (no stalemate trap at the start) and no white piece stands next to the
 * black king (nothing hangs to it).
 */
export function isGoodEndgameStart(pos: Position): boolean {
  if (!isSanePosition(pos) || inCheck(pos, "w") || inCheck(pos, "b")) return false;
  if (legalMoves(pos).length === 0) return false;
  if (legalMoves({ ...pos, turn: "b", epSquare: null }).length === 0) return false;
  const bk = pos.board.findIndex((p) => !!p && p.color === "b" && p.type === "k");
  return pos.board.every((p, s) => !p || p.color !== "w" || p.type === "k" || squareDistance(s, bk) >= 2);
}

function setup(kind: EndgameKind, position: Position): EndgameSetup {
  const info = ENDGAME_INFO[kind];
  return { kind, position, moveLimit: info.moveLimit, name: info.name, prompt: endgamePrompt(kind), method: info.method };
}

/** A generated start: the black king away from the edge, White's pieces anywhere safe. */
export function generateEndgame(kind: EndgameKind, rng: Rng): EndgameSetup {
  const info = ENDGAME_INFO[kind];
  for (let i = 0; i < 200; i++) {
    const board = emptyBoard();
    const bk = randInt(rng, 2, 5) * 8 + randInt(rng, 1, 6);
    board[bk] = black("k");
    if (placeRandom(rng, board, white("k"), (s) => squareDistance(s, bk) >= 2) === null) continue;
    let ok = true;
    for (const t of info.pieces) {
      if (placeRandom(rng, board, white(t), (s) => squareDistance(s, bk) >= 2) === null) ok = false;
    }
    const pos = whiteToMove(board);
    if (ok && isGoodEndgameStart(pos)) return setup(kind, pos);
  }
  return setup(kind, parseFen(info.fallback));
}

function whiteHasMatingMaterial(pos: Position): boolean {
  return pos.board.some((p) => !!p && p.color === "w" && (p.type === "q" || p.type === "r"));
}

/**
 * Result of an endgame so far, after any move. `whiteMoves` counts White's moves played.
 * "won": Black is mated; "stalemate": a draw; "material-lost": the black king took the last rook or
 * queen; "out-of-moves": White used up the limit without mate; otherwise "ongoing".
 */
export function endgameOutcome(pos: Position, whiteMoves: number, moveLimit: number): EndgameOutcome {
  if (pos.turn === "b" && isCheckmate(pos)) return "won";
  if (isStalemate(pos)) return "stalemate";
  if (!whiteHasMatingMaterial(pos)) return "material-lost";
  if (whiteMoves >= moveLimit) return "out-of-moves";
  return "ongoing";
}

