// Chapter "Mating Patterns": mate in one by pattern, forced mate in two.
import {
  KNIGHT_TARGETS,
  RAYS,
  attackersOf,
  fileOf,
  findKing,
  inCheck,
  isCapture,
  isSquareAttacked,
  pseudoLegalMoves,
  isCheckmate,
  isStalemate,
  legalMoves,
  applyMove,
  rankOf,
  squareAt,
  squareDistance,
  squareName,
  PIECE_NAMES,
} from "../../chess";
import type { Move, PieceType, Position } from "../../chess";
import { black, emptyBoard, isSanePosition, placeRandom, white, whiteToMove } from "../../puzzles/build";
import type { Board } from "../../puzzles/build";
import { chance, pick, randInt } from "../../puzzles/rng";
import type { Rng } from "../../puzzles/rng";
import { forEachLegal } from "../material";
import type { Drill, DrillContinuation, MatePattern } from "../types";
import { makeDrill } from "./common";

export const MATE_PATTERNS: readonly MatePattern[] = ["back-rank", "ladder", "queen-support"];

export const PATTERN_NAME: Record<MatePattern, string> = {
  "back-rank": "Back-rank mate",
  ladder: "Ladder mate",
  "queen-support": "Supported queen mate",
};

export const PATTERN_PROMPT: Record<MatePattern, string> = {
  "back-rank": "Back-rank mate: checkmate the king trapped behind its own pawns.",
  ladder: "Ladder mate: checkmate the king on the edge with your two big pieces.",
  "queen-support": "Queen mate: put your queen right next to the king, protected by another piece.",
};

export const PATTERN_EXPLAIN: Record<MatePattern, string> = {
  "back-rank":
    "Back-rank mate! The back rank is the king's first row. Its own pawns block the way out, and your piece checks along that row.",
  ladder:
    "Ladder mate! One piece guards the row next to the edge, the other gives check on the edge. The king has nowhere to go.",
  "queen-support":
    "Supported queen mate! The queen checks from right next to the king, and the king cannot take her because another piece protects her.",
};

// ---------------------------------------------------------------------------
// Pattern predicates (for a White move that mates)
// ---------------------------------------------------------------------------

/** Edges the square lies on, as [edge line, inner line] predicates. */
function edgesOf(sq: number): { edge: (s: number) => boolean; inner: (s: number) => boolean }[] {
  const f = fileOf(sq);
  const r = rankOf(sq);
  const out: { edge: (s: number) => boolean; inner: (s: number) => boolean }[] = [];
  if (r === 7) out.push({ edge: (s) => rankOf(s) === 7, inner: (s) => rankOf(s) === 6 });
  if (r === 0) out.push({ edge: (s) => rankOf(s) === 0, inner: (s) => rankOf(s) === 1 });
  if (f === 0) out.push({ edge: (s) => fileOf(s) === 0, inner: (s) => fileOf(s) === 1 });
  if (f === 7) out.push({ edge: (s) => fileOf(s) === 7, inner: (s) => fileOf(s) === 6 });
  return out;
}

const heavy = (t: PieceType | undefined) => t === "r" || t === "q";

export function isBackRankMate(pos: Position, m: Move): boolean {
  const after = applyMove(pos, m);
  if (!isCheckmate(after)) return false;
  const bk = findKing(after, "b")!;
  if (rankOf(bk) !== 7 || rankOf(m.to) !== 7 || !heavy(after.board[m.to]?.type)) return false;
  // Every square in front of the king (on the 7th rank) holds one of Black's own pieces.
  for (const df of [-1, 0, 1]) {
    const f = fileOf(bk) + df;
    if (f < 0 || f > 7) continue;
    const p = after.board[squareAt(f, 6)];
    if (!p || p.color !== "b") return false;
  }
  return true;
}

export function isLadderMate(pos: Position, m: Move): boolean {
  const after = applyMove(pos, m);
  if (!isCheckmate(after)) return false;
  const bk = findKing(after, "b")!;
  if (!heavy(after.board[m.to]?.type)) return false;
  return edgesOf(bk).some(({ edge, inner }) => {
    if (!edge(m.to)) return false;
    return after.board.some((p, s) => !!p && p.color === "w" && heavy(p.type) && s !== m.to && inner(s));
  });
}

export function isQueenSupportMate(pos: Position, m: Move): boolean {
  const after = applyMove(pos, m);
  if (!isCheckmate(after)) return false;
  if (after.board[m.to]?.type !== "q") return false;
  const bk = findKing(after, "b")!;
  return squareDistance(bk, m.to) === 1 && attackersOf(after, m.to, "w").length > 0;
}

const PREDICATE: Record<MatePattern, (pos: Position, m: Move) => boolean> = {
  "back-rank": isBackRankMate,
  ladder: isLadderMate,
  "queen-support": isQueenSupportMate,
};

export function fitsPattern(pos: Position, m: Move, pattern: MatePattern): boolean {
  return PREDICATE[pattern](pos, m);
}

/** The first pattern a mating move fits, or null. */
export function classifyMate(pos: Position, m: Move): MatePattern | null {
  return MATE_PATTERNS.find((p) => PREDICATE[p](pos, m)) ?? null;
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/** True when the side to move has at least one legal move (stops at the first one). */
function hasLegalMove(pos: Position): boolean {
  const own = pos.turn;
  const enemy = own === "w" ? "b" : "w";
  for (const m of pseudoLegalMoves(pos)) {
    const after = applyMove(pos, m);
    const k = findKing(after, own);
    if (k === null || !isSquareAttacked(after, k, enemy)) return true;
  }
  return false;
}

const SLIDES_ORTHO = (t: PieceType) => t === "r" || t === "q";
const SLIDES_DIAG = (t: PieceType) => t === "b" || t === "q";

/**
 * Fast pre-test whether a White move gives check to the king on `bk`, from geometry alone: a direct
 * check by the moved (or promoted) piece, or a discovered check by a white slider behind `from`.
 * Returns null when it cannot tell (castling, en passant); the caller then plays the move.
 */
export function givesCheck(pos: Position, m: Move, bk: number): boolean | null {
  const board = pos.board;
  const piece = board[m.from]!;
  if (piece.type === "k" && Math.abs(fileOf(m.to) - fileOf(m.from)) === 2) return null;
  if (piece.type === "p" && m.to === pos.epSquare && fileOf(m.from) !== fileOf(m.to)) return null;
  const type: PieceType = piece.type === "p" && rankOf(m.to) === 7 ? (m.promotion ?? "q") : piece.type;
  const empty = (s: number) => s === m.from || (s !== m.to && !board[s]);

  // Direct check.
  if (type === "n" && KNIGHT_TARGETS[m.to].includes(bk)) return true;
  if (type === "p" && rankOf(bk) === rankOf(m.to) + 1 && Math.abs(fileOf(bk) - fileOf(m.to)) === 1) return true;
  if (type === "b" || type === "r" || type === "q") {
    for (let d = 0; d < 8; d++) {
      if (d < 4 ? !SLIDES_ORTHO(type) : !SLIDES_DIAG(type)) continue;
      const ray = RAYS[m.to][d];
      const i = ray.indexOf(bk);
      if (i < 0) continue;
      let clear = true;
      for (let j = 0; j < i; j++) if (!empty(ray[j])) clear = false;
      if (clear) return true;
    }
  }
  // Discovered check: the first piece beyond `from`, seen from the king, is a white slider.
  for (let d = 0; d < 8; d++) {
    const ray = RAYS[bk][d];
    if (!ray.includes(m.from)) continue;
    for (const s of ray) {
      if (empty(s)) continue;
      const p = s === m.to ? null : board[s];
      if (p && p.color === "w" && (d < 4 ? SLIDES_ORTHO(p.type) : SLIDES_DIAG(p.type))) return true;
      break;
    }
  }
  return false;
}

/** White moves that mate (queen promotions only). Checks are tested before the king's safety. */
function forEachMate(pos: Position, fn: (m: Move) => boolean | void): void {
  const bk = findKing(pos, "b");
  for (const m of pseudoLegalMoves(pos)) {
    if (m.promotion && m.promotion !== "q") continue;
    if (bk !== null && givesCheck(pos, m, bk) === false) continue;
    const after = applyMove(pos, m);
    if (!inCheck(after, "b")) continue;
    const wk = findKing(after, "w");
    if (wk !== null && isSquareAttacked(after, wk, "b")) continue;
    if (hasLegalMove(after)) continue;
    if (fn(m) === false) return;
  }
}

export function mateMoves(pos: Position): Move[] {
  const out: Move[] = [];
  forEachMate(pos, (m) => {
    out.push(m);
  });
  return out;
}

export function hasMateInOne(pos: Position): boolean {
  let found = false;
  forEachMate(pos, () => {
    found = true;
    return false;
  });
  return found;
}

/**
 * The definition of an accepted first move of a mate in two: it does not mate at once, Black has a
 * legal reply (no stalemate), and after every reply White has a mate in one.
 */
export function forcesMateInTwo(pos: Position, m: Move): boolean {
  const after = applyMove(pos, m);
  let replies = 0;
  // Replies are tried one by one, so the first one that escapes ends the search.
  for (const r of pseudoLegalMoves(after)) {
    const next = applyMove(after, r);
    const k = findKing(next, "b");
    if (k !== null && isSquareAttacked(next, k, "w")) continue;
    replies++;
    if (!hasMateInOne(next)) return false;
  }
  return replies > 0;
}

export function mateInTwoSolutions(pos: Position): Move[] {
  const out: Move[] = [];
  forEachLegal(pos, (m) => {
    if (forcesMateInTwo(pos, m)) out.push(m);
  });
  return out;
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

export function mateWrong(pos: Position, m: Move): string {
  const after = applyMove(pos, m);
  if (isStalemate(after)) return "Careful: Black has no legal move but is not in check. That is stalemate, a draw!";
  if (!inCheck(after, "b")) return "That move does not give check, so it cannot be checkmate.";
  const replies = legalMoves(after);
  const kingMove = replies.find((r) => after.board[r.from]!.type === "k" && !isCapture(after, r));
  if (kingMove) return `That is check, but not mate: the king escapes to ${squareName(kingMove.to)}.`;
  const capture = replies.find((r) => isCapture(after, r));
  if (capture) {
    const by = PIECE_NAMES[after.board[capture.from]!.type];
    return `That is check, but not mate: the ${by} can capture your ${PIECE_NAMES[after.board[capture.to]!.type]} on ${squareName(capture.to)}.`;
  }
  return "That is check, but not mate: Black can block the check.";
}

export function mateTwoWrong(pos: Position, m: Move): string {
  const after = applyMove(pos, m);
  if (isCheckmate(after)) return "That is mate at once!";
  if (isStalemate(after)) return "Careful: Black has no legal move but is not in check. That is stalemate, a draw!";
  const escape = legalMoves(after).find((r) => !hasMateInOne(applyMove(after, r)));
  if (!escape) return "That does not force mate next move.";
  const who = PIECE_NAMES[after.board[escape.from]!.type];
  return `After that, Black answers with the ${who} to ${squareName(escape.to)}, and there is no mate next move.`;
}

const MATE2_PROMPT = "Mate in two: find the first move. Whatever Black answers, you mate next move.";
const MATE2_EXPLAIN = "This move leaves Black only answers that allow mate. Now finish it!";
const MATE2_FINISH_PROMPT = "Now give checkmate!";
const MATE_GENERIC = "Checkmate! The king is in check and has no way out: no safe square, no block and no capture.";

/** The finishing step: every mating move is accepted. */
function finishDrill(pos: Position): Drill {
  const solutions = mateMoves(pos);
  const patterns = solutions.map((m) => classifyMate(pos, m));
  const pattern = patterns.length && patterns.every((p) => p === patterns[0]) ? patterns[0] : null;
  return makeDrill("mates", "mate2", pos, MATE2_FINISH_PROMPT, solutions, pattern ? PATTERN_EXPLAIN[pattern] : MATE_GENERIC, {
    step: 2,
    ...(pattern ? { pattern } : {}),
  });
}

export function mateInTwoDrill(pos: Position): Drill | null {
  if (hasMateInOne(pos)) return null;
  const solutions = mateInTwoSolutions(pos);
  if (!solutions.length) return null;
  const continuations: DrillContinuation[] = solutions.map((first) => {
    const after = applyMove(pos, first);
    // The defence that leaves White the fewest mates (ties: generation order).
    let reply: Move | null = null;
    let fewest = Infinity;
    for (const r of legalMoves(after)) {
      const n = mateMoves(applyMove(after, r)).length;
      if (n < fewest) {
        fewest = n;
        reply = r;
      }
    }
    return { first, reply: reply!, next: finishDrill(applyMove(after, reply!)) };
  });
  return makeDrill("mates", "mate2", pos, MATE2_PROMPT, solutions, MATE2_EXPLAIN, { step: 1, continuations });
}

export function mateInOneDrill(pos: Position, pattern: MatePattern): Drill | null {
  const solutions = mateMoves(pos);
  if (!solutions.length || !solutions.every((m) => fitsPattern(pos, m, pattern))) return null;
  return makeDrill("mates", "mate1", pos, PATTERN_PROMPT[pattern], solutions, PATTERN_EXPLAIN[pattern], { pattern });
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

type Edge = "top" | "bottom" | "left" | "right";

/** Square at `along` (0-7) on the line `depth` (0 = the edge itself) away from an edge. */
function edgeSquare(edge: Edge, along: number, depth: number): number {
  switch (edge) {
    case "top":
      return squareAt(along, 7 - depth);
    case "bottom":
      return squareAt(along, depth);
    case "left":
      return squareAt(depth, along);
    case "right":
      return squareAt(7 - depth, along);
  }
}

const EDGES: Edge[] = ["top", "top", "top", "bottom", "left", "right"];

function validStart(pos: Position): boolean {
  return isSanePosition(pos) && !inCheck(pos, "w") && findKing(pos, "w") !== null && findKing(pos, "b") !== null;
}

function generateBackRank(rng: Rng): Drill | null {
  const board = emptyBoard();
  const file = randInt(rng, 0, 7);
  const bk = squareAt(file, 7);
  board[bk] = black("k");
  for (const df of [-1, 0, 1]) {
    const f = file + df;
    if (f >= 0 && f <= 7) board[squareAt(f, 6)] = black("p");
  }
  // White's piece lands on the back rank at least two files away, from somewhere down its file.
  const lands = [0, 1, 2, 3, 4, 5, 6, 7].filter((f) => Math.abs(f - file) >= 2);
  const landFile = pick(rng, lands);
  const t = pick(rng, ["r", "r", "q"] as const);
  board[squareAt(landFile, randInt(rng, 0, 4))] = white(t);
  if (chance(rng, 0.4)) {
    if (placeRandom(rng, board, black(pick(rng, ["n", "b", "r"] as const)), (s) => rankOf(s) >= 2 && rankOf(s) <= 5) === null) return null;
  }
  if (chance(rng, 0.5)) {
    if (placeRandom(rng, board, black("p"), (s) => rankOf(s) >= 3 && rankOf(s) <= 5) === null) return null;
  }
  const wk = placeRandom(rng, board, white("k"), (s) => rankOf(s) === 0);
  if (wk === null) return null;
  for (const df of [-1, 0, 1]) {
    const f = fileOf(wk) + df;
    if (f >= 0 && f <= 7 && !board[squareAt(f, 1)] && chance(rng, 0.7)) board[squareAt(f, 1)] = white("p");
  }
  const pos = whiteToMove(board);
  return validStart(pos) ? mateInOneDrill(pos, "back-rank") : null;
}

function generateLadder(rng: Rng): Drill | null {
  const board = emptyBoard();
  const edge = pick(rng, EDGES);
  const along = randInt(rng, 0, 7);
  const bk = edgeSquare(edge, along, 0);
  board[bk] = black("k");
  const [a, b] = pick(rng, [["r", "r"], ["r", "q"], ["q", "r"]] as const);
  const guardAlong = pick(rng, [0, 1, 2, 3, 4, 5, 6, 7].filter((x) => Math.abs(x - along) >= 2));
  board[edgeSquare(edge, guardAlong, 1)] = white(a);
  const checkAlong = pick(rng, [0, 1, 2, 3, 4, 5, 6, 7].filter((x) => Math.abs(x - along) >= 2 && x !== guardAlong));
  const checker = edgeSquare(edge, checkAlong, randInt(rng, 2, 7));
  if (board[checker]) return null;
  board[checker] = white(b);
  const wk = placeRandom(rng, board, white("k"), (s) => squareDistance(s, bk) >= 4);
  if (wk === null) return null;
  const pos = whiteToMove(board);
  return validStart(pos) ? mateInOneDrill(pos, "ladder") : null;
}

function generateQueenSupport(rng: Rng): Drill | null {
  const board = emptyBoard();
  const edge = pick(rng, EDGES);
  const bk = edgeSquare(edge, randInt(rng, 0, 7), chance(rng, 0.8) ? 0 : 1);
  board[bk] = black("k");
  const byKing = chance(rng, 0.5);
  if (byKing) {
    if (placeRandom(rng, board, white("k"), (s) => squareDistance(s, bk) === 2) === null) return null;
  } else {
    const t = pick(rng, ["n", "b", "r", "p"] as const);
    const ok = (s: number) => squareDistance(s, bk) >= 2 && squareDistance(s, bk) <= 3 && (t !== "p" || (rankOf(s) >= 1 && rankOf(s) <= 5));
    if (placeRandom(rng, board, white(t), ok) === null) return null;
    if (placeRandom(rng, board, white("k"), (s) => squareDistance(s, bk) >= 3) === null) return null;
  }
  if (placeRandom(rng, board, white("q"), (s) => squareDistance(s, bk) >= 2) === null) return null;
  if (chance(rng, 0.4)) {
    const n = randInt(rng, 1, 2);
    for (let i = 0; i < n; i++) {
      placeRandom(rng, board, black("p"), (s) => rankOf(s) >= 2 && rankOf(s) <= 6 && squareDistance(s, bk) <= 2);
    }
  }
  const pos = whiteToMove(board);
  return validStart(pos) ? mateInOneDrill(pos, "queen-support") : null;
}

export function generateMateInOne(rng: Rng, pattern: MatePattern): Drill | null {
  if (pattern === "back-rank") return generateBackRank(rng);
  if (pattern === "ladder") return generateLadder(rng);
  return generateQueenSupport(rng);
}

const MATE2_MATERIAL: PieceType[][] = [["q"], ["r", "r"], ["q", "r"], ["r"], ["q"]];

export function generateMateInTwo(rng: Rng): Drill | null {
  const board: Board = emptyBoard();
  const material = pick(rng, MATE2_MATERIAL);
  const edge = pick(rng, EDGES);
  const bk = edgeSquare(edge, randInt(rng, 0, 7), chance(rng, 0.6) ? 0 : 1);
  board[bk] = black("k");
  const lone = material.length === 1;
  const wk = placeRandom(rng, board, white("k"), (s) => {
    const d = squareDistance(s, bk);
    return lone ? d >= 2 && d <= 3 : d >= 2;
  });
  if (wk === null) return null;
  for (const t of material) {
    if (placeRandom(rng, board, white(t), (s) => squareDistance(s, bk) >= 2) === null) return null;
  }
  if (chance(rng, 0.3)) {
    placeRandom(rng, board, black("p"), (s) => rankOf(s) >= 3 && rankOf(s) <= 6 && squareDistance(s, bk) <= 2);
  }
  const pos = whiteToMove(board);
  if (!validStart(pos)) return null;
  const drill = mateInTwoDrill(pos);
  if (!drill || drill.solutions.length > 3) return null;
  return drill;
}
