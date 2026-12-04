// Chapter "Pins and Skewers".
import { PIECE_NAMES, RAYS, applyMove, inCheck, isCapture, legalMoves, rankOf, squareDistance, squareName } from "../../chess";
import type { Move, PieceType, Position } from "../../chess";
import { black, emptyBoard, isSanePosition, placeRandom, white, whiteToMove } from "../../puzzles/build";
import type { Board } from "../../puzzles/build";
import { chance, pick, randInt, shuffle } from "../../puzzles/rng";
import type { Rng } from "../../puzzles/rng";
import { bestCapture, forEachLegal, material, see, uiLegalMoves } from "../material";
import type { Drill } from "../types";
import { includesMove, makeDrill } from "./common";

export type TacticKind = "pin" | "skewer";

/** Direction indices of RAYS: 0-3 straight, 4-7 diagonal. */
const DIRS: Record<"b" | "r" | "q", number[]> = { b: [4, 5, 6, 7], r: [0, 1, 2, 3], q: [0, 1, 2, 3, 4, 5, 6, 7] };
/** The opposite direction of each RAYS direction (N/S, E/W, NE/SW, NW/SE). */
const OPPOSITE_DIR = [1, 0, 3, 2, 7, 6, 5, 4];

const isSlider = (t: PieceType): t is "b" | "r" | "q" => t === "b" || t === "r" || t === "q";

export interface TacticShape {
  kind: TacticKind;
  /** Pin: the pinned piece. Skewer: the king. */
  front: number;
  /** Pin: the king. Skewer: the piece behind the king. */
  behind: number;
}

/**
 * The geometry a bishop, rook or queen move creates from its new square: a pin (a black piece with
 * the black king right behind it on the line) or a skewer (check, with a black piece right behind
 * the king). A skewer wins over a pin when both appear.
 */
export function tacticShape(pos: Position, m: Move): TacticShape | null {
  const piece = pos.board[m.from];
  if (!piece || piece.color !== "w" || !isSlider(piece.type)) return null;
  const board = applyMove(pos, m).board;
  let pin: TacticShape | null = null;
  for (const d of DIRS[piece.type]) {
    const ray = RAYS[m.to][d];
    const hits: number[] = [];
    for (const s of ray) {
      if (board[s]) hits.push(s);
      if (hits.length === 2) break;
    }
    if (hits.length < 2) continue;
    const [a, b] = hits.map((s) => board[s]!);
    if (a.color !== "b" || b.color !== "b") continue;
    if (a.type === "k" && b.type !== "k") return { kind: "skewer", front: hits[0], behind: hits[1] };
    if (a.type !== "k" && b.type === "k") pin = { kind: "pin", front: hits[0], behind: hits[1] };
  }
  return pin;
}

/** No black capture of the moved piece wins material (SEE, with pins and checks respected). */
export function isSafeLanding(pos: Position, m: Move): boolean {
  const after = applyMove(pos, m);
  let safe = true;
  forEachLegal(after, (r) => {
    if (r.to === m.to && see(after, r) > 0) safe = false;
    return safe;
  });
  return safe;
}

/**
 * Short exhaustive look-ahead: after `m`, for every black reply White has a capture after which
 * (by SEE on that square) White is ahead in material compared with the start. A mate also counts.
 * Returns the first reply that refutes the move, `null` when the move wins.
 */
export function refutation(pos: Position, m: Move): Move | "stalemate" | null {
  const base = material(pos);
  const after = applyMove(pos, m);
  const replies = legalMoves(after);
  if (!replies.length) return inCheck(after, "b") ? null : "stalemate";
  for (const r of replies) {
    const next = applyMove(after, r);
    const start = material(next);
    let wins = false;
    forEachLegal(next, (c) => {
      if (isCapture(next, c) && start + see(next, c) > base) wins = true;
      return !wins;
    });
    if (!wins) return r;
  }
  return null;
}

export const winsMaterial = (pos: Position, m: Move): boolean => refutation(pos, m) === null;

/** The full definition of an accepted answer. */
export function isTacticSolution(pos: Position, m: Move, kind: TacticKind): boolean {
  const shape = tacticShape(pos, m);
  return !!shape && shape.kind === kind && isSafeLanding(pos, m) && winsMaterial(pos, m);
}

export const TACTIC_PROMPT: Record<TacticKind, string> = {
  pin: "Pin: line up on a black piece that has its king right behind it, and win material.",
  skewer: "Skewer: check the king and win the piece behind it.",
};

export const TACTIC_EXPLAIN: Record<TacticKind, string> = {
  pin: "A pin: the black piece cannot move away, because then its own king would be in check. Now you can win it.",
  skewer: "A skewer: the king is in check and must move, and then you take the piece behind it.",
};

export function tacticCorrect(pos: Position, m: Move): string {
  const shape = tacticShape(pos, m);
  if (!shape) return "";
  const board = applyMove(pos, m).board;
  if (shape.kind === "pin") {
    const pinned = PIECE_NAMES[board[shape.front]!.type];
    return `Pinned! The ${pinned} on ${squareName(shape.front)} cannot move away, because the king stands behind it. You will win material.`;
  }
  const behind = PIECE_NAMES[board[shape.behind]!.type];
  return `Skewer! The king must step out of check, and then you take the ${behind} on ${squareName(shape.behind)}.`;
}

export function tacticWrong(pos: Position, m: Move, kind: TacticKind): string {
  const piece = pos.board[m.from]!;
  if (!isSlider(piece.type)) {
    return "Use a bishop, rook or queen: only pieces that move along long lines can pin or skewer.";
  }
  const shape = tacticShape(pos, m);
  if (!shape || shape.kind !== kind) {
    return kind === "pin"
      ? "That move does not pin anything. A pin needs your piece, then a black piece, then the black king, all on one line."
      : "That move is not a skewer. Give check along a line that has a black piece standing behind the king.";
  }
  const name = PIECE_NAMES[piece.type];
  const after = applyMove(pos, m);
  if (!isSafeLanding(pos, m)) {
    let by = "";
    forEachLegal(after, (r) => {
      if (r.to === m.to && see(after, r) > 0) {
        by = ` by the ${PIECE_NAMES[after.board[r.from]!.type]} on ${squareName(r.from)}`;
        return false;
      }
    });
    return `On ${squareName(m.to)} your ${name} can be taken${by}, and Black wins material.`;
  }
  const r = refutation(pos, m);
  if (r === "stalemate") return "Careful: after that move Black has no legal move but is not in check. That is stalemate, a draw!";
  if (r) {
    const mover = PIECE_NAMES[after.board[r.from]!.type];
    return `That is a ${kind}, but it does not win anything: Black answers with the ${mover} to ${squareName(r.to)} and nothing can be won.`;
  }
  return `That is a ${kind}, but not the one that wins material here.`;
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

/** Squares (empty, off the line through `a` and `b`) from which a `type` slider reaches `target`. */
function startSquares(board: Board, type: "b" | "r" | "q", target: number, line: Set<number>): number[] {
  const out: number[] = [];
  for (const d of DIRS[type]) {
    for (const s of RAYS[target][d]) {
      if (board[s]) break;
      if (!line.has(s)) out.push(s);
    }
  }
  return out;
}

/** All squares on the full line through `sq` in direction `d` (both ways). */
function lineThrough(sq: number, d: number): Set<number> {
  return new Set([sq, ...RAYS[sq][d], ...RAYS[sq][OPPOSITE_DIR[d]]]);
}

/** Pieces around the tactic: black pawns and minor pieces, white pawns, sometimes a defender. */
function addExtras(rng: Rng, board: Board, count: number): boolean {
  for (let i = 0; i < count; i++) {
    const piece = pick(rng, [black("p"), black("p"), black("p"), black("n"), black("b"), white("p"), white("p"), white("n")]);
    // Pawns stay two steps away from promoting, so no promotion can decide the tactic.
    const ok = (s: number) => piece.type !== "p" || (piece.color === "w" ? rankOf(s) >= 1 && rankOf(s) <= 5 : rankOf(s) >= 2 && rankOf(s) <= 6);
    if (placeRandom(rng, board, piece, ok) === null) return false;
  }
  return true;
}

/** A white pawn that defends `sq`, when there is room. */
function maybeDefend(rng: Rng, board: Board, sq: number): void {
  if (!chance(rng, 0.5) || rankOf(sq) < 2) return;
  const options = [sq - 9, sq - 7].filter((s) => s >= 8 && Math.abs((s % 8) - (sq % 8)) === 1 && !board[s]);
  if (options.length) board[pick(rng, options)] = white("p");
}

export function tacticDrill(pos: Position, kind: TacticKind): Drill | null {
  if (!isSanePosition(pos) || inCheck(pos, "w")) return null;
  if ((bestCapture(pos, "w")?.gain ?? 0) > 0) return null;
  if ((bestCapture(pos, "b")?.gain ?? 0) > 0) return null;
  const moves = uiLegalMoves(pos);
  const solutions = moves.filter((m) => isTacticSolution(pos, m, kind));
  if (!solutions.length) return null;
  // No other move wins material: the named tactic is the answer.
  for (const m of moves) if (!includesMove(solutions, m) && winsMaterial(pos, m)) return null;
  const explain = TACTIC_EXPLAIN[kind];
  return makeDrill("tactics", kind, pos, TACTIC_PROMPT[kind], solutions, explain);
}

function placeWhiteKing(rng: Rng, board: Board, bk: number): boolean {
  return placeRandom(rng, board, white("k"), (s) => squareDistance(s, bk) >= 4) !== null;
}

export function generatePin(rng: Rng): Drill | null {
  const board = emptyBoard();
  const bk = placeRandom(rng, board, black("k"), (s) => rankOf(s) >= 3);
  if (bk === null) return null;
  const d = shuffle(rng, [0, 1, 2, 3, 4, 5, 6, 7]).find((x) => RAYS[bk][x].length >= 3);
  if (d === undefined) return null;
  const diag = d >= 4;
  const ray = RAYS[bk][d];
  // A pinned piece that cannot slide along the pin line (or a queen, which is worth more).
  const pinnedType = diag ? pick(rng, ["r", "r", "q", "n"] as const) : pick(rng, ["q", "b", "n"] as const);
  const k = randInt(rng, 0, 1);
  board[ray[k]] = black(pinnedType);
  const target = ray[randInt(rng, k + 1, ray.length - 1)];
  const sliderType = pinnedType === "q" ? (diag ? "b" : "r") : diag ? pick(rng, ["b", "b", "q"] as const) : pick(rng, ["r", "r", "q"] as const);
  const starts = startSquares(board, sliderType, target, lineThrough(bk, d));
  if (!starts.length) return null;
  board[pick(rng, starts)] = white(sliderType);
  maybeDefend(rng, board, target);
  if (!placeWhiteKing(rng, board, bk)) return null;
  if (!addExtras(rng, board, randInt(rng, 1, 3))) return null;
  return tacticDrill(whiteToMove(board), "pin");
}

export function generateSkewer(rng: Rng): Drill | null {
  const board = emptyBoard();
  const bk = placeRandom(rng, board, black("k"), (s) => rankOf(s) >= 2);
  if (bk === null) return null;
  const d = shuffle(rng, [0, 1, 2, 3, 4, 5, 6, 7]).find(
    (x) => RAYS[bk][x].length >= 2 && RAYS[bk][OPPOSITE_DIR[x]].length >= 2,
  );
  if (d === undefined) return null;
  const diag = d >= 4;
  const behindRay = RAYS[bk][d];
  const behindType = diag ? pick(rng, ["r", "r", "q", "n"] as const) : pick(rng, ["q", "q", "r", "b", "n"] as const);
  board[behindRay[randInt(rng, 0, Math.min(2, behindRay.length - 1))]] = black(behindType);
  const frontRay = RAYS[bk][OPPOSITE_DIR[d]];
  const target = frontRay[randInt(rng, 1, frontRay.length - 1)];
  const sliderType = behindType === "q" ? (diag ? "b" : "r") : diag ? pick(rng, ["b", "b", "q"] as const) : pick(rng, ["r", "r", "q"] as const);
  const starts = startSquares(board, sliderType, target, lineThrough(bk, d));
  if (!starts.length) return null;
  board[pick(rng, starts)] = white(sliderType);
  maybeDefend(rng, board, target);
  if (!placeWhiteKing(rng, board, bk)) return null;
  if (!addExtras(rng, board, randInt(rng, 0, 3))) return null;
  return tacticDrill(whiteToMove(board), "skewer");
}
