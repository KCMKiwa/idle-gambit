import { START_FEN, parseFen, toFen } from "./fen";
import { applyMove, inCheck, isEnPassantMove, legalMoves, moveToUci, sameMove } from "./moves";
import { parseSan, toSan } from "./san";
import { isLightSquare } from "./squares";
import { opposite } from "./types";
import type { Color, Move, Position } from "./types";

/** A move of a game with its notation. */
export interface PlayedMove {
  move: Move;
  /** Standard algebraic notation in the position before the move ("Nf3", "exd6", "O-O+"). */
  san: string;
  uci: string;
  /** Who played it. */
  color: Color;
}

/**
 * A game of chess: a start position and the moves played since. Immutable: every function returns a
 * new object. The arrays run in parallel: `positions[i]`, `keys[i]` and `clocks[i]` describe the
 * position after `i` plies, so `positions[0]` is the start and the last entry is `position`.
 */
export interface Game {
  readonly startFen: string;
  /** Full-move number of the start position (the sixth FEN field, 1 by default). */
  readonly startFullmove: number;
  readonly position: Position;
  readonly moves: readonly PlayedMove[];
  readonly positions: readonly Position[];
  /** Repetition keys (`positionKey`) of `positions`. */
  readonly keys: readonly string[];
  /** Half-move clock of `positions`: plies since the last capture or pawn move. */
  readonly clocks: readonly number[];
}

export type GameState =
  | "playing"
  | "checkmate"
  | "stalemate"
  | "repetition"
  | "fiftyMoves"
  | "insufficientMaterial";

export interface GameStatus {
  state: GameState;
  /** The side that gave mate; null while playing and for every draw. */
  winner: Color | null;
  /** The side to move is in check. */
  inCheck: boolean;
}

/**
 * Key for threefold repetition: piece placement, side to move, castling rights and the en passant
 * square, the last only when an en passant capture is actually legal (FIDE 9.2).
 */
export function positionKey(position: Position): string {
  const fields = toFen(position).split(" ");
  let ep = "-";
  if (position.epSquare !== null && legalMoves(position).some((m) => isEnPassantMove(position, m))) {
    ep = fields[3];
  }
  return `${fields[0]} ${fields[1]} ${fields[2]} ${ep}`;
}

function fenCounters(fen: string): { clock: number; fullmove: number } {
  const fields = fen.trim().split(/\s+/);
  const clock = Number(fields[4] ?? 0);
  const fullmove = Number(fields[5] ?? 1);
  return {
    clock: Number.isInteger(clock) && clock >= 0 ? clock : 0,
    fullmove: Number.isInteger(fullmove) && fullmove >= 1 ? fullmove : 1,
  };
}

/** A new game from the standard start or from a FEN (its half-move clock and move number are kept). */
export function createGame(fen: string = START_FEN): Game {
  const position = parseFen(fen);
  const { clock, fullmove } = fenCounters(fen);
  return {
    startFen: fen.trim(),
    startFullmove: fullmove,
    position,
    moves: [],
    positions: [position],
    keys: [positionKey(position)],
    clocks: [clock],
  };
}

/** Legal moves for the side to move in the game's current position. */
export function legalMovesOf(game: Game): Move[] {
  return legalMoves(game.position);
}

/**
 * Plays a legal move and returns the new game; the input game is not changed. A pawn move to the
 * last rank without `promotion` promotes to a queen. **Throws** an Error for an illegal move.
 * It does not refuse moves after a draw by rule (repetition, fifty moves, insufficient material):
 * callers check `gameStatus` first.
 */
export function playMove(game: Game, move: Move): Game {
  const position = game.position;
  const legal = legalMoves(position);
  const piece = position.board[move.from];
  const wanted: Move =
    piece && piece.type === "p" && !move.promotion && (move.to >> 3 === 7 || move.to >> 3 === 0)
      ? { from: move.from, to: move.to, promotion: "q" }
      : move;
  const found = legal.find((m) => sameMove(m, wanted));
  if (!found) throw new Error(`Illegal move ${moveToUci(move)} in ${toFen(position)}`);

  const san = toSan(position, found);
  const next = applyMove(position, found);
  const capture = san.includes("x");
  const pawnMove = piece !== null && piece.type === "p";
  const clock = capture || pawnMove ? 0 : game.clocks[game.clocks.length - 1] + 1;
  return {
    ...game,
    position: next,
    moves: [...game.moves, { move: found, san, uci: moveToUci(found), color: position.turn }],
    positions: [...game.positions, next],
    keys: [...game.keys, positionKey(next)],
    clocks: [...game.clocks, clock],
  };
}

/** Plays a move given in SAN (lenient, see `parseSan`). Throws when it names no legal move. */
export function playSan(game: Game, san: string): Game {
  const move = parseSan(game.position, san);
  if (!move) throw new Error(`Illegal or ambiguous move ${san} in ${toFen(game.position)}`);
  return playMove(game, move);
}

/** Plays a list of SAN moves from the start position or a FEN. Throws at the first bad move. */
export function gameFromSan(sans: readonly string[], fen?: string): Game {
  let game = createGame(fen);
  for (const san of sans) game = playSan(game, san);
  return game;
}

/** Takes back the last `plies` moves (clamped to the moves played). The result equals the earlier game. */
export function undoMove(game: Game, plies = 1): Game {
  const n = Math.max(0, Math.min(Math.floor(plies), game.moves.length));
  if (n === 0) return game;
  const keep = game.positions.length - n;
  return {
    ...game,
    position: game.positions[keep - 1],
    moves: game.moves.slice(0, game.moves.length - n),
    positions: game.positions.slice(0, keep),
    keys: game.keys.slice(0, keep),
    clocks: game.clocks.slice(0, keep),
  };
}

/** Half-move clock of the current position (plies since the last capture or pawn move). */
export function halfmoveClock(game: Game): number {
  return game.clocks[game.clocks.length - 1];
}

/** Full-move number of the current position (starts at 1 and grows after each Black move). */
export function fullmoveNumber(game: Game): number {
  const startBlack = game.positions[0].turn === "b" ? 1 : 0;
  return game.startFullmove + Math.floor((game.moves.length + startBlack) / 2);
}

/** FEN of the current position with the real half-move clock and move number. */
export function gameFen(game: Game): string {
  const fields = toFen(game.position).split(" ");
  return `${fields.slice(0, 4).join(" ")} ${halfmoveClock(game)} ${fullmoveNumber(game)}`;
}

/** How often the current position has occurred in the game (1 the first time). */
export function repetitionCount(game: Game): number {
  const key = game.keys[game.keys.length - 1];
  let count = 0;
  for (const k of game.keys) if (k === key) count += 1;
  return count;
}

/**
 * Neither side can ever mate: king against king, king and one minor piece against king, or kings
 * and bishops only with every bishop on squares of one colour.
 */
export function isInsufficientMaterial(position: Position): boolean {
  let minors = 0;
  let knights = 0;
  let lightBishops = 0;
  let darkBishops = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = position.board[sq];
    if (!p || p.type === "k") continue;
    if (p.type === "p" || p.type === "r" || p.type === "q") return false;
    minors += 1;
    if (p.type === "n") knights += 1;
    else if (isLightSquare(sq)) lightBishops += 1;
    else darkBishops += 1;
  }
  if (minors <= 1) return true;
  return knights === 0 && (lightBishops === 0 || darkBishops === 0);
}

/**
 * The state of the game. Order: checkmate, stalemate, insufficient material, threefold repetition,
 * fifty-move rule (100 plies without capture or pawn move). Draws by rule are automatic here.
 */
export function gameStatus(game: Game): GameStatus {
  const position = game.position;
  const checked = inCheck(position, position.turn);
  const noMoves = legalMoves(position).length === 0;
  if (noMoves && checked) return { state: "checkmate", winner: opposite(position.turn), inCheck: true };
  if (noMoves) return { state: "stalemate", winner: null, inCheck: false };
  if (isInsufficientMaterial(position)) return { state: "insufficientMaterial", winner: null, inCheck: checked };
  if (repetitionCount(game) >= 3) return { state: "repetition", winner: null, inCheck: checked };
  if (halfmoveClock(game) >= 100) return { state: "fiftyMoves", winner: null, inCheck: checked };
  return { state: "playing", winner: null, inCheck: checked };
}

/** The moves as numbered movetext: "1. e4 e5 2. Nf3" (a start with Black to move begins "1... e5"). */
export function moveText(game: Game): string {
  const parts: string[] = [];
  let number = game.startFullmove;
  game.moves.forEach((m, i) => {
    if (m.color === "w") parts.push(`${number}. ${m.san}`);
    else {
      if (i === 0) parts.push(`${number}... ${m.san}`);
      else parts.push(m.san);
      number += 1;
    }
  });
  return parts.join(" ");
}
