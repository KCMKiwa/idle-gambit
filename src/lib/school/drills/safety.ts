// Chapter "Hanging Pieces": (a) take the free piece, (b) save the attacked piece.
import {
  PIECE_NAMES,
  applyMove,
  capturedSquare,
  fileOf,
  inCheck,
  isCapture,
  onBoard,
  rankOf,
  squareAt,
  squareName,
} from "../../chess";
import type { Move, PieceType, Position } from "../../chess";
import { black, emptyBoard, isSanePosition, placeRandom, white, whiteToMove } from "../../puzzles/build";
import type { Board } from "../../puzzles/build";
import { pick, randInt } from "../../puzzles/rng";
import type { Rng } from "../../puzzles/rng";
import {
  bestCapture,
  captureText,
  cheapestLegalAttacker,
  forEachLegal,
  moveRisk,
  see,
  uiLegalMoves,
} from "../material";
import type { Drill } from "../types";
import { makeDrill, placeAttacker, placeKings } from "./common";

// ---------------------------------------------------------------------------
// (a) Take the free piece
// ---------------------------------------------------------------------------

export const FREE_PIECE_PROMPT = "Take the free piece: capture something Black cannot safely win back.";
export const FREE_PIECE_EXPLAIN =
  "A piece is free when nothing can take back without losing more. Before you capture, always ask: who defends it?";

/** The definition: a capture that wins material by static exchange evaluation. */
export function isFreeCapture(pos: Position, m: Move): boolean {
  return isCapture(pos, m) && see(pos, m) > 0;
}

export function freePieceSolutions(pos: Position): Move[] {
  return uiLegalMoves(pos).filter((m) => isFreeCapture(pos, m));
}

/** Square and piece of the cheapest legal recapture after White's capture `m`, or null. */
function recapturer(pos: Position, m: Move): number | null {
  const after = applyMove(pos, m);
  return cheapestLegalAttacker(after.board, m.to, "b");
}

export function freePieceCorrect(pos: Position, m: Move): string {
  const sq = capturedSquare(pos, m)!;
  const taken = pos.board[sq]!;
  const name = PIECE_NAMES[taken.type];
  if (recapturer(pos, m) === null) return `Free piece! Nothing guarded the ${name} on ${squareName(sq)}, so you won it for nothing.`;
  return `You win material: the ${name} on ${squareName(sq)} is worth more than anything Black can win back on that square.`;
}

export function freePieceWrong(pos: Position, m: Move): string {
  if (!isCapture(pos, m)) return "That move does not capture anything. Look for a black piece you can take safely.";
  const value = see(pos, m);
  const sq = capturedSquare(pos, m)!;
  const taken = pos.board[sq]!;
  const def = recapturer(pos, m);
  const after = applyMove(pos, m);
  const by = def === null ? "" : ` with the ${PIECE_NAMES[after.board[def]!.type]} on ${squareName(def)}`;
  if (value === 0) {
    return `That is only an even trade: Black takes back${by} and nobody wins material. Find a piece that is really free.`;
  }
  return `That capture loses material. The ${PIECE_NAMES[taken.type]} on ${squareName(sq)} is defended: Black takes back${by}, and you lose more than you won.`;
}

export function freePieceDrill(pos: Position): Drill {
  return makeDrill("safety", "free-piece", pos, FREE_PIECE_PROMPT, freePieceSolutions(pos), FREE_PIECE_EXPLAIN);
}

const MIDDLE = (s: number) => rankOf(s) >= 2 && rankOf(s) <= 5;

/** A black pawn defended by another pawn: the classic tempting capture that loses material. */
function placeBait(rng: Rng, board: Board): number | null {
  const options: [number, number][] = [];
  for (let sq = 0; sq < 64; sq++) {
    if (board[sq] || !MIDDLE(sq) || rankOf(sq) > 4) continue;
    for (const df of [-1, 1]) {
      const f = fileOf(sq) + df;
      const r = rankOf(sq) + 1;
      if (onBoard(f, r) && !board[squareAt(f, r)]) options.push([sq, squareAt(f, r)]);
    }
  }
  if (!options.length) return null;
  const [bait, guard] = pick(rng, options);
  board[bait] = black("p");
  board[guard] = black("p");
  return bait;
}

function addExtras(rng: Rng, board: Board, count: number): boolean {
  for (let i = 0; i < count; i++) {
    const piece = pick(rng, [white("p"), white("p"), black("p"), black("p"), black("n"), black("b"), white("n")]);
    const ok = piece.type === "p" ? (s: number) => (piece.color === "w" ? rankOf(s) <= 3 : rankOf(s) >= 4) && rankOf(s) >= 1 && rankOf(s) <= 6 : () => true;
    if (placeRandom(rng, board, piece, ok) === null) return false;
  }
  return true;
}

export function generateFreePiece(rng: Rng): Drill | null {
  const board = emptyBoard();
  if (!placeKings(rng, board)) return null;
  const freeType = pick(rng, ["p", "n", "n", "b", "b", "r", "r", "q"] as const);
  const freeSq = placeRandom(rng, board, black(freeType), MIDDLE);
  if (freeSq === null) return null;
  if (placeAttacker(rng, board, white(pick(rng, ["p", "n", "b", "r", "q"] as const)), freeSq) === null) return null;
  const bait = placeBait(rng, board);
  if (bait === null) return null;
  if (placeAttacker(rng, board, white(pick(rng, ["q", "q", "r", "b", "n"] as const)), bait) === null) return null;
  if (!addExtras(rng, board, randInt(rng, 0, 2))) return null;

  const pos = whiteToMove(board);
  if (!isSanePosition(pos) || inCheck(pos, "w")) return null;
  // White has nothing hanging: the drill is about Black's pieces.
  if ((bestCapture(pos, "b")?.gain ?? 0) > 0) return null;
  let losing = 0;
  forEachLegal(pos, (m) => {
    if (isCapture(pos, m) && see(pos, m) < 0) losing++;
  });
  const solutions = freePieceSolutions(pos);
  if (!solutions.length || solutions.length > 2 || losing === 0) return null;
  return freePieceDrill(pos);
}

// ---------------------------------------------------------------------------
// (b) Your piece is attacked: save it
// ---------------------------------------------------------------------------

export const SAVE_PIECE_EXPLAIN =
  "When a piece is attacked you can move it, defend it, block the attack or take the attacker. Defending is only enough when the attacker is worth as much or more.";

/**
 * The definition: after the move no black capture wins material by SEE, counting what White's
 * move captured itself (so trading the attacked piece for the attacker is fine).
 */
export function savesMaterial(pos: Position, m: Move): boolean {
  return moveRisk(pos, m).net >= 0;
}

export function savePieceSolutions(pos: Position): Move[] {
  return uiLegalMoves(pos).filter((m) => savesMaterial(pos, m));
}

/** The white piece Black can win now (the target of Black's best capture). */
export function attackedPiece(pos: Position): number | null {
  const threat = bestCapture(pos, "b");
  return threat && threat.gain > 0 ? threat.move.to : null;
}

export function savePiecePrompt(pos: Position, victim: number): string {
  return `Your ${PIECE_NAMES[pos.board[victim]!.type]} on ${squareName(victim)} is attacked. Save it: after your move, Black must not win material.`;
}

export function savePieceCorrect(pos: Position, m: Move, victim: number): string {
  if (m.from === victim) return `Safe! The ${PIECE_NAMES[pos.board[victim]!.type]} moved to a square where Black cannot win it.`;
  if (isCapture(pos, m)) return "Good: you dealt with the attack by capturing, and Black cannot win material back.";
  return `Safe! Now Black cannot win material: taking your ${PIECE_NAMES[pos.board[victim]!.type]} would cost Black as much as it gains.`;
}

export function savePieceWrong(pos: Position, m: Move): string {
  const { threat } = moveRisk(pos, m);
  const after = applyMove(pos, m);
  if (!threat) return "That move still loses material.";
  return `After that move, Black can take ${captureText(after, threat)} and win material.`;
}

export function savePieceDrill(pos: Position, victim: number): Drill {
  return makeDrill("safety", "save-piece", pos, savePiecePrompt(pos, victim), savePieceSolutions(pos), SAVE_PIECE_EXPLAIN);
}

const CHEAPER: Record<"n" | "b" | "r" | "q", PieceType[]> = {
  n: ["p"],
  b: ["p"],
  r: ["p", "n", "b"],
  q: ["p", "n", "b", "r"],
};

export function generateSavePiece(rng: Rng): Drill | null {
  const board = emptyBoard();
  if (!placeKings(rng, board)) return null;
  const victimType = pick(rng, ["n", "b", "r", "q"] as const);
  const victim = placeRandom(rng, board, white(victimType), (s) => rankOf(s) >= 1 && rankOf(s) <= 5);
  if (victim === null) return null;
  // Usually a cheaper attacker (defending does not help); sometimes an equal one (defending does).
  const attackerType = randInt(rng, 0, 3) === 0 && victimType !== "q" ? pick(rng, ["n", "b"] as const) : pick(rng, CHEAPER[victimType]);
  const attacker = placeAttacker(rng, board, black(attackerType), victim, (s) => rankOf(s) >= 2 && rankOf(s) <= 6);
  if (attacker === null) return null;
  if (!addExtras(rng, board, randInt(rng, 1, 3))) return null;

  const pos = whiteToMove(board);
  if (!isSanePosition(pos) || inCheck(pos, "w")) return null;
  // Exactly one white piece can be won, and it is the victim.
  const asBlack = withBlack(pos);
  let wins = 0;
  let other = false;
  forEachLegal(asBlack, (m) => {
    if (!isCapture(asBlack, m) || see(asBlack, m) <= 0) return;
    wins++;
    if (m.to !== victim) other = true;
  });
  if (wins === 0 || other) return null;
  // White wins nothing for free except perhaps the attacker, and gives no check (a check would
  // let a hanging piece survive one more move, which SEE cannot judge).
  let bad = false;
  forEachLegal(pos, (m, after) => {
    if (inCheck(after, "b")) bad = true;
    else if (isCapture(pos, m) && m.to !== attacker && see(pos, m) > 0) bad = true;
    return !bad;
  });
  if (bad) return null;
  const drill = savePieceDrill(pos, victim);
  if (!drill.solutions.length || drill.solutions.length === uiLegalMoves(pos).length) return null;
  return drill;
}

function withBlack(pos: Position): Position {
  return { ...pos, turn: "b", epSquare: null };
}
