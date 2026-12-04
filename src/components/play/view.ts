// View helpers of the Play screens (SPEC §12.4, §12.7): who the bots are, captured pieces and the
// material count shown beside the board, the result and review texts, the bot's lines, timing.
// No game economy here: rewards come from the selectors in `@/lib/game`.
import type { CharacterId, Mood } from "@/components/art";
import type { Mistake } from "@/lib/bot";
import {
  PIECE_NAMES,
  capturedSquare,
  squareName,
  type Color,
  type Game,
  type GameState as ChessState,
  type Piece,
  type PieceType,
  type Position,
} from "@/lib/chess";
import type { BotId } from "@/lib/curriculumIds";
import { rivalForBot, type GameOutcome } from "@/lib/game";
import { CHAPTERS, OPENINGS, OPENING_IDS } from "@/lib/school";

/** The bot answers no sooner than this after the player's move (so the reply is readable). */
export const MIN_REPLY_MS = 600;
/** One slice of a time-sliced search: at most this long before the window gets the thread back. */
export const SLICE_MS = 10;
/** Nodes per `step` call inside a slice. */
export const SLICE_NODES = 1500;
/** At most this many `step` calls per slice (a clock that does not move must not hang the loop). */
export const SLICE_STEPS = 24;
/** Hints per sparring game. */
export const HINTS_PER_GAME = 3;

/** The two practice bots have their own names; the others play for a rival. */
const PRACTICE_NAMES: Partial<Record<BotId, string>> = { b400: "The Freshman", b600: "The Regular" };
const PRACTICE_CHARACTERS: Partial<Record<BotId, CharacterId>> = { b400: "student", b600: "manager" };

export function botName(bot: BotId): string {
  return PRACTICE_NAMES[bot] ?? rivalForBot(bot)?.name ?? bot;
}

export function botCharacter(bot: BotId): CharacterId {
  return PRACTICE_CHARACTERS[bot] ?? rivalForBot(bot)?.id ?? "student";
}

/** "plays roughly like a 600-rated player" / "an 800-rated player" (said "eight hundred", "eleven hundred"). */
export function strengthLine(elo: number): string {
  const digits = String(elo);
  const vowel = (digits.length === 3 && digits.startsWith("8")) || (digits.length === 4 && /^1[18]/.test(digits));
  return `plays roughly like ${vowel ? "an" : "a"} ${elo}-rated player`;
}

export const colorName = (c: Color): string => (c === "w" ? "White" : "Black");

/** "4:12" for a cooldown (rounded up to whole seconds). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** The opening chapters a colour should remember ("The Italian Game"). */
export function openingNames(color: Color): string[] {
  return OPENING_IDS.filter((id) => OPENINGS[id].playerColor === color).map((id) => CHAPTERS[id].name);
}

// ---------------------------------------------------------------- material

/** Usual piece values, for the "+3" beside the captured pieces. */
export const PIECE_VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const CAPTURE_ORDER: readonly PieceType[] = ["q", "r", "b", "n", "p"];

export interface Captures {
  /** Pieces White has taken (black pieces), most valuable first. */
  byWhite: Piece[];
  /** Pieces Black has taken (white pieces), most valuable first. */
  byBlack: Piece[];
  /** Material on the board, White minus Black (promotions included). */
  balance: number;
}

/** The pieces taken so far by each side and the material balance on the board. */
export function captures(game: Game): Captures {
  const byWhite: Piece[] = [];
  const byBlack: Piece[] = [];
  game.moves.forEach((m, i) => {
    const before = game.positions[i];
    const sq = capturedSquare(before, m.move);
    const piece = sq !== null ? before.board[sq] : null;
    if (!piece) return;
    (m.color === "w" ? byWhite : byBlack).push(piece);
  });
  const order = (a: Piece, b: Piece) => CAPTURE_ORDER.indexOf(a.type) - CAPTURE_ORDER.indexOf(b.type);
  let balance = 0;
  for (const p of game.position.board) if (p) balance += (p.color === "w" ? 1 : -1) * PIECE_VALUES[p.type];
  return { byWhite: byWhite.sort(order), byBlack: byBlack.sort(order), balance };
}

/** What the last move did to the material of the side that played it (capture and promotion). */
export function materialGain(game: Game): number {
  const n = game.moves.length;
  if (n === 0) return 0;
  const sign = (pos: Position, color: Color) => {
    let total = 0;
    for (const p of pos.board) if (p) total += (p.color === color ? 1 : -1) * PIECE_VALUES[p.type];
    return total;
  };
  const mover = game.moves[n - 1].color;
  return sign(game.positions[n], mover) - sign(game.positions[n - 1], mover);
}

// ---------------------------------------------------------------- move list

export interface MoveRow {
  number: number;
  white: string | null;
  black: string | null;
}

/** The moves as numbered rows of two columns. */
export function moveRows(game: Game): MoveRow[] {
  const rows: MoveRow[] = [];
  let number = game.startFullmove;
  game.moves.forEach((m, i) => {
    if (m.color === "w") {
      rows.push({ number, white: m.san, black: null });
    } else {
      if (i === 0 || rows.length === 0) rows.push({ number, white: null, black: m.san });
      else rows[rows.length - 1].black = m.san;
      number += 1;
    }
  });
  return rows;
}

/** "12. Nf3" for a White move, "12... Nf3" for a Black one; `ply` indexes `game.moves`. */
export function numberedSan(game: Game, ply: number, san: string): string {
  const startBlack = game.positions[0].turn === "b" ? 1 : 0;
  const number = game.startFullmove + Math.floor((ply + startBlack) / 2);
  const white = game.positions[ply].turn === "w";
  return white ? `${number}. ${san}` : `${number}... ${san}`;
}

// ---------------------------------------------------------------- result

/** How a finished game ended. */
export type EndReason = Exclude<ChessState, "playing"> | "resigned";

export function outcomeOf(reason: EndReason, winner: Color | null, player: Color): GameOutcome {
  if (reason === "resigned") return "loss";
  if (reason === "checkmate") return winner === player ? "win" : "loss";
  return "draw";
}

export function resultTitle(reason: EndReason, outcome: GameOutcome): string {
  switch (reason) {
    case "checkmate":
      return outcome === "win" ? "CHECKMATE — you win" : "You were checkmated";
    case "stalemate":
      return "Draw by stalemate";
    case "repetition":
      return "Draw by repetition";
    case "fiftyMoves":
      return "Draw: fifty moves without progress";
    case "insufficientMaterial":
      return "Draw: not enough pieces to mate";
    case "resigned":
      return "You resigned";
  }
}

// ---------------------------------------------------------------- review

function pieceWord(piece: Piece | null | undefined): string {
  return piece ? PIECE_NAMES[piece.type] : "piece";
}

/** The review of one mistake in words, built from its kind. */
export function mistakeText(game: Game, m: Mistake): string {
  const played = `${numberedSan(game, m.ply, m.san)}?`;
  const better = numberedSan(game, m.ply, m.bestSan);
  switch (m.kind) {
    case "hungPiece": {
      const after = game.positions[m.ply + 1];
      const sq = m.square ?? -1;
      const where = sq >= 0 ? ` on ${squareName(sq)}` : "";
      // The opponent wins material there: the piece may be defended but attacked by a cheaper one.
      const opponent = game.positions[m.ply]?.turn === "b" ? "White" : "Black";
      return `${played} let ${opponent} win your ${pieceWord(after?.board[sq])}${where}. Better: ${better}`;
    }
    case "missedMate":
      return `You had checkmate with ${better}. You played ${numberedSan(game, m.ply, m.san)}.`;
    case "missedCapture": {
      const sq = m.square ?? -1;
      const piece = game.positions[m.ply]?.board[sq];
      return `You could have won the ${pieceWord(piece)} with ${better}. You played ${numberedSan(game, m.ply, m.san)}.`;
    }
    case "allowedMate":
      return `${played} This allowed checkmate. Better: ${better}`;
    default: {
      const pawns = Math.max(1, Math.round(m.swing / 100));
      return `${played} This lost about ${pawns} ${pawns === 1 ? "pawn" : "pawns"} of material. Better: ${better}`;
    }
  }
}

// ---------------------------------------------------------------- the bot's lines

export type BotMoment = "start" | "botTakes" | "playerTakes" | "botChecks" | "playerChecks" | "takeBack" | "win" | "loss" | "draw" | "resigned";

/** What the bot says. Friendly and few; picked by a counter, never at random. */
export const BOT_LINES: Readonly<Record<BotMoment, readonly string[]>> = {
  start: ["Good luck! Let's have a nice game.", "Ready when you are.", "Let's play!"],
  botTakes: ["Thank you, I'll take that.", "Ooh, a piece for me!", "Mine now!"],
  playerTakes: ["Oh no, my piece!", "Hmm, I missed that one.", "Nicely spotted."],
  botChecks: ["Check! Mind your king.", "Check!"],
  playerChecks: ["Check? I'd better be careful.", "Whoa, check!"],
  takeBack: ["Sure, take it back.", "No problem, try another move."],
  // From the bot's side: "win" = the bot won.
  win: ["Good game! Want a rematch?", "Got you this time. Good game!"],
  loss: ["Well played! You got me.", "Checkmate... good game!"],
  draw: ["A draw! Neither of us could break through.", "Shared points. Good game!"],
  resigned: ["Good game. Come back any time!", "Thanks for the game!"],
};

export const ALL_BOT_LINES: readonly string[] = Object.values(BOT_LINES).flat();

export function botLine(moment: BotMoment, n: number): string {
  const pool = BOT_LINES[moment];
  return pool[Math.abs(Math.floor(n)) % pool.length];
}

/** The bot's mood after a game ends (from the player's outcome). */
export function endMood(outcome: GameOutcome): Mood {
  return outcome === "win" ? "sad" : outcome === "loss" ? "happy" : "idle";
}
