// Opening line trainer: the three taught openings (SPEC §12.3) and helpers for a trainer UI.
import { START_FEN, applyMove, isLegalMove, parseFen, sameMove, uciToMove } from "../chess";
import type { Move, Position } from "../chess";
import { normalizeMove } from "../puzzles/answer";
import type { AutoReply, ExpectedMove, LinePly, LineRun, Opening, OpeningId, OpeningLine, PlayerMoveResult } from "./types";

export const OPENING_IDS: readonly OpeningId[] = ["italian", "e4e5", "qgd"];

const me = (move: string, idea: string): LinePly => ({ move, player: true, idea });
const them = (move: string, note?: string): LinePly => (note ? { move, player: false, note } : { move, player: false });

// White's start in the Italian, shared by both lines.
const ITALIAN_START: LinePly[] = [
  me("e2e4", "Take the centre with a pawn and open lines for your queen and bishop."),
  them("e7e5", "Black also takes a share of the centre."),
  me("g1f3", "Develop the knight toward the centre and attack the pawn on e5."),
  them("b8c6", "Black defends e5 with a knight."),
  me("f1c4", "Put the bishop on a diagonal aimed at f7, the weak square next to Black's king."),
];

// Black's start against 1.e4 e5 2.Nf3 Nc6.
const E4E5_START: LinePly[] = [
  them("e2e4", "White takes the centre."),
  me("e7e5", "Answer in the centre: your pawn stops White from taking all of it."),
  them("g1f3", "White attacks your pawn on e5."),
  me("b8c6", "Defend e5 by developing a knight."),
];

export const OPENINGS: Record<OpeningId, Opening> = {
  italian: {
    id: "italian",
    name: "The Italian Game",
    playerColor: "w",
    lines: [
      {
        name: "Giuoco Piano: 3...Bc5",
        plies: [
          ...ITALIAN_START,
          them("f8c5", "Black's bishop copies yours and aims at f2."),
          me("c2c3", "Control d4, so Black's knight cannot jump there, and prepare to push d4 later."),
          them("g8f6", "Black develops and attacks your e4 pawn."),
          me("d2d3", "Protect e4 calmly with a pawn and open a path for your dark bishop."),
          them("d7d6", "Black protects e5 the same way."),
          me("e1g1", "Castle: the king is safe and the rook joins the game."),
        ],
      },
      {
        name: "Two Knights: 3...Nf6",
        plies: [
          ...ITALIAN_START,
          them("g8f6", "Black develops and attacks your e4 pawn."),
          me("d2d3", "Protect e4 with a pawn and keep the game calm."),
          them("f8c5", "Black's bishop aims at f2."),
          me("c2c3", "Control d4 and prepare to push d4 later."),
          them("d7d6", "Black protects e5 with a pawn."),
          me("e1g1", "Castle: the king is safe and the rook joins the game."),
        ],
      },
    ],
  },
  e4e5: {
    id: "e4e5",
    name: "Meeting 1.e4",
    playerColor: "b",
    lines: [
      {
        name: "Against the Italian: 3.Bc4",
        plies: [
          ...E4E5_START,
          them("f1c4", "The bishop aims at f7, next to your king."),
          me("f8c5", "Develop your bishop to an active diagonal, aimed at f2."),
          them("c2c3", "White prepares to push d4."),
          me("g8f6", "Develop the knight and attack the e4 pawn."),
          them("d2d3", "White protects e4."),
          me("d7d6", "Support e5 with a pawn and open a path for your light bishop."),
        ],
      },
      {
        name: "Against the Spanish: 3.Bb5",
        plies: [
          ...E4E5_START,
          them("f1b5", "The Spanish: the bishop attacks the knight that defends e5."),
          me("a7a6", "Ask the bishop at once: step back, or trade itself for your knight?"),
          them("b5a4", "The bishop steps back and keeps an eye on your knight."),
          me("g8f6", "Develop the knight and attack the e4 pawn."),
          them("e1g1", "White castles and gets the king to safety."),
          me("f8e7", "Develop the bishop and get ready to castle too."),
        ],
      },
      {
        name: "Against the Bishop's Opening: 2.Bc4",
        plies: [
          them("e2e4", "White takes the centre."),
          me("e7e5", "Answer in the centre: your pawn stops White from taking all of it."),
          them("f1c4", "The bishop comes out early and aims at f7."),
          me("g8f6", "Develop the knight and attack the e4 pawn."),
          them("d2d3", "White protects e4."),
          me("c7c6", "Prepare d5, to take the centre and block the bishop on c4."),
        ],
      },
    ],
  },
  qgd: {
    id: "qgd",
    name: "Meeting 1.d4",
    playerColor: "b",
    lines: [
      {
        name: "Queen's Gambit Declined",
        plies: [
          them("d2d4", "White takes the centre."),
          me("d7d5", "Stop White's pawn from going further and take your share of the centre."),
          them("c2c4", "The Queen's Gambit: White offers a pawn to pull your d5 pawn away from the centre."),
          me("e7e6", "Support d5 with a pawn, so your centre stays strong."),
          them("b1c3", "More pressure on d5."),
          me("g8f6", "Develop the knight and protect d5 once more."),
          them("c1g5", "The bishop attacks your knight, which stands in front of your queen."),
          me("f8e7", "Develop the bishop to e7, so the knight no longer shields your queen."),
          them("e2e3", "White opens the way for the other bishop."),
          me("e8g8", "Castle: your king is safe before the centre opens."),
          them("g1f3", "White develops the last knight."),
          me("b8d7", "Develop your last knight. It also protects your knight on f6."),
        ],
      },
      {
        name: "Against the London: 2.Bf4",
        plies: [
          them("d2d4", "White takes the centre."),
          me("d7d5", "Stop White's pawn from going further and take your share of the centre."),
          them("c1f4", "The London: White's bishop comes out before e3."),
          me("g8f6", "Develop the knight toward the centre."),
          them("e2e3", "White builds a solid centre."),
          me("c7c5", "Attack White's d4 pawn from the side."),
          them("c2c3", "White supports d4 with another pawn."),
          me("b8c6", "Develop the knight and add more pressure on d4."),
        ],
      },
    ],
  },
};

function lineOf(openingId: OpeningId, lineIndex: number): OpeningLine {
  const line = OPENINGS[openingId].lines[lineIndex];
  if (!line) throw new Error(`No line ${lineIndex} in opening ${openingId}`);
  return line;
}

/** Positions after each ply of a line (index 0 = the start). Throws if a move is illegal. */
export function linePositions(openingId: OpeningId, lineIndex: number): Position[] {
  let pos = parseFen(START_FEN);
  const out = [pos];
  for (const ply of lineOf(openingId, lineIndex).plies) {
    const m = uciToMove(ply.move);
    if (!isLegalMove(pos, m)) throw new Error(`Illegal move ${ply.move} in ${openingId} line ${lineIndex}`);
    pos = applyMove(pos, m);
    out.push(pos);
  }
  return out;
}

/** A fresh pass through a line, at the starting position (the opponent may move first). */
export function startLine(openingId: OpeningId, lineIndex: number): LineRun {
  lineOf(openingId, lineIndex);
  return { openingId, lineIndex, ply: 0, position: parseFen(START_FEN), mistakes: 0 };
}

export function isLineDone(run: LineRun): boolean {
  return run.ply >= lineOf(run.openingId, run.lineIndex).plies.length;
}

/** The ply the run is waiting for, or null when the line is done. */
export function currentPly(run: LineRun): LinePly | null {
  return lineOf(run.openingId, run.lineIndex).plies[run.ply] ?? null;
}

/** True when the next ply is the player's. */
export function isPlayerTurn(run: LineRun): boolean {
  return currentPly(run)?.player === true;
}

/** The move the player should play now with its idea, or null (opponent to move, or done). */
export function expectedMove(run: LineRun): ExpectedMove | null {
  const ply = currentPly(run);
  if (!ply || !ply.player) return null;
  return { move: uciToMove(ply.move), idea: ply.idea ?? "" };
}

function advance(run: LineRun, move: Move): LineRun {
  return { ...run, ply: run.ply + 1, position: applyMove(run.position, move) };
}

/**
 * The player's move. Right: the run advances. Wrong (or not the player's turn): the run stays on
 * the same ply with one more mistake; the idea of the expected move is returned either way so the
 * UI can show it (and restart the line in recall mode).
 */
export function applyPlayerMove(run: LineRun, rawMove: Move): PlayerMoveResult {
  const expected = expectedMove(run);
  if (!expected) return { run, correct: false, idea: "" };
  const move = normalizeMove(run.position, rawMove);
  if (sameMove(move, expected.move)) return { run: advance(run, expected.move), correct: true, idea: expected.idea };
  return { run: { ...run, mistakes: run.mistakes + 1 }, correct: false, idea: expected.idea };
}

/** Plays the opponent's next move, or returns null when it is the player's turn or the line is done. */
export function autoReply(run: LineRun): AutoReply | null {
  const ply = currentPly(run);
  if (!ply || ply.player) return null;
  const move = uciToMove(ply.move);
  const out: AutoReply = { run: advance(run, move), move };
  if (ply.note) out.note = ply.note;
  return out;
}

/** The full move list of a line (for an overview). */
export function lineMoves(openingId: OpeningId, lineIndex: number): Move[] {
  return lineOf(openingId, lineIndex).plies.map((p) => uciToMove(p.move));
}
