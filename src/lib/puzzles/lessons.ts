import { legalMovesFrom, parseFen, parseSquare } from "../chess";
import type { LessonId } from "../lessonIds";
import type { LessonContent, LessonDemo } from "./types";

/** Diagram showing a piece and every square it can move to. */
function movesDemo(fen: string, square: string): LessonDemo {
  const position = parseFen(fen);
  const from = parseSquare(square);
  const targets = legalMovesFrom(position, from).map((m) => m.to);
  return { position, highlights: [from, ...new Set(targets)] };
}

function markedDemo(fen: string, squares: string): LessonDemo {
  return { position: parseFen(fen), highlights: squares.split(" ").map(parseSquare) };
}

export const LESSONS: Record<LessonId, LessonContent> = {
  pawn: {
    id: "pawn",
    name: "The Pawn",
    icon: "♟",
    summary: "Small but brave: the pawn marches straight forward.",
    rules: [
      "A pawn moves straight forward, one square at a time.",
      "On its very first move, a pawn may move one or two squares forward.",
      "A pawn never moves backwards and cannot jump over pieces.",
      "A pawn captures differently: one square diagonally forward.",
    ],
    demo: movesDemo("8/8/8/8/8/8/4P3/8 w - - 0 1", "e2"),
    tip: "Look at the squares in front of the pawn: if one is taken, the pawn has to stop there.",
  },
  rook: {
    id: "rook",
    name: "The Rook",
    icon: "♜",
    summary: "The rook slides along rows and columns as far as it likes.",
    rules: [
      "A rook moves in a straight line: up, down, left or right.",
      "It can go as many squares as it wants while the way is free.",
      "A rook cannot jump over pieces. It stops in front of them.",
    ],
    demo: movesDemo("8/8/3P4/8/3R4/8/8/8 w - - 0 1", "d4"),
    tip: "Follow the row and the column from the rook: the first piece in the way ends its path.",
  },
  bishop: {
    id: "bishop",
    name: "The Bishop",
    icon: "♝",
    summary: "The bishop slides along diagonals and stays on one colour.",
    rules: [
      "A bishop moves diagonally, as many squares as it wants.",
      "It cannot jump over pieces.",
      "A bishop on a light square always stays on light squares; one on a dark square stays on dark squares.",
    ],
    demo: movesDemo("8/8/5P2/8/3B4/8/8/8 w - - 0 1", "d4"),
    tip: "Check the colour first: a bishop can never reach a square of the other colour.",
  },
  knight: {
    id: "knight",
    name: "The Knight",
    icon: "♞",
    summary: "The knight jumps in an L and hops over other pieces.",
    rules: [
      "A knight moves in an L: two squares straight, then one square to the side.",
      "It jumps, so pieces in between do not stop it.",
      "A knight always lands on a square of the other colour.",
    ],
    demo: movesDemo("8/8/8/2PPP3/2PNP3/2PPP3/8/8 w - - 0 1", "d4"),
    tip: "Count two squares straight and one to the side, and ignore anything standing in between.",
  },
  queen: {
    id: "queen",
    name: "The Queen",
    icon: "♛",
    summary: "The strongest piece: she moves like a rook and a bishop together.",
    rules: [
      "The queen moves in straight lines and along diagonals.",
      "She can go as many squares as she wants, but cannot jump over pieces.",
      "She cannot move in an L like a knight.",
    ],
    demo: movesDemo("8/8/5P2/8/3Q4/8/8/8 w - - 0 1", "d4"),
    tip: "Check all eight directions from the queen; in each one, the first piece in the way ends her path.",
  },
  king: {
    id: "king",
    name: "The King",
    icon: "♚",
    summary: "The king steps one square in any direction and must never walk into danger.",
    rules: [
      "The king moves one square in any direction.",
      "It may never move onto a square that an enemy piece attacks.",
      "The two kings can never stand next to each other.",
    ],
    demo: movesDemo("3r4/8/8/8/4K3/8/8/7k w - - 0 1", "e4"),
    tip: "Before the king steps, check whether any enemy piece could capture it on the new square.",
  },
  capture: {
    id: "capture",
    name: "Captures",
    icon: "♝",
    summary: "Take an enemy piece by moving onto its square.",
    rules: [
      "To capture, move your piece onto a square with an enemy piece. That piece leaves the board.",
      "Every piece captures the same way it moves, except the pawn.",
      "A pawn captures one square diagonally forward, never straight ahead.",
      "You can never capture your own pieces.",
    ],
    demo: markedDemo("8/8/8/3np3/4P3/8/8/8 w - - 0 1", "e4 d5"),
    tip: "Look at each black piece and ask: can my piece land on its square in one move?",
  },
  check: {
    id: "check",
    name: "Check",
    icon: "♛",
    summary: "Attack the enemy king: that is called check.",
    rules: [
      "When a piece attacks the king, the king is in check.",
      "A king in check must get out of check on the very next move.",
      "A king is never actually captured.",
    ],
    demo: markedDemo("4k3/8/8/8/8/8/8/4R1K1 b - - 0 1", "e1 e8"),
    tip: "Find the squares from which a piece would attack the black king, then see which piece can get there.",
  },
  escape: {
    id: "escape",
    name: "Out of Check",
    icon: "♚",
    summary: "Three ways to save your king: move it, block, or capture the attacker.",
    rules: [
      "Move the king to a square that is not attacked.",
      "Block: put one of your pieces between the king and the attacker.",
      "Capture the piece that gives check.",
      "A check by a knight cannot be blocked, because the knight jumps.",
    ],
    demo: markedDemo("4r1k1/8/8/8/8/8/3B4/4K3 w - - 0 1", "e1 e8 e3"),
    tip: "Think of all three ways before you move: sometimes only one of them works.",
  },
  values: {
    id: "values",
    name: "Piece Values",
    icon: "♞",
    summary: "Pieces are worth different amounts: pawn 1, knight 3, bishop 3, rook 5, queen 9.",
    rules: [
      "Pawn = 1, knight = 3, bishop = 3, rook = 5, queen = 9 points.",
      "The king has no points, because it can never be captured.",
      "If you can capture several pieces for free, take the one worth the most.",
    ],
    demo: markedDemo("8/8/2r1p3/8/3N4/8/8/8 w - - 0 1", "d4 c6 e6"),
    tip: "Before you capture, count the points: is there a piece worth more that you could take instead?",
  },
  mate1: {
    id: "mate1",
    name: "Checkmate in One",
    icon: "♛",
    summary: "Give a check the king cannot escape, and you win the game.",
    rules: [
      "Checkmate is a check with no way out: no safe square, no block and no capture.",
      "Checkmate ends the game. The player who gives it wins.",
      "A king on the edge of the board has fewer escape squares, so mates often happen there.",
    ],
    demo: markedDemo("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1 a8 g8"),
    tip: "List every check you have, then ask for each one: can the king run, can Black block, can Black capture?",
  },
  special: {
    id: "special",
    name: "Special Moves",
    icon: "♜",
    summary: "Castling, en passant and promotion: three special rules every player needs.",
    rules: [
      "Castling: the king moves two squares toward a rook, and the rook jumps over to the king's other side.",
      "You may castle only if the king and that rook have not moved yet, nothing stands between them, and the king is not in check and does not cross or land on an attacked square.",
      "En passant: when an enemy pawn moves two squares and lands right beside your pawn, you may capture it as if it had moved one square, but only on the very next move.",
      "Promotion: a pawn that reaches the last row turns into a queen, rook, bishop or knight.",
    ],
    demo: markedDemo("4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1", "e1 g1 h1 f1"),
    tip: "Castle early: it tucks your king away to safety and brings a rook into the game.",
  },
  fork: {
    id: "fork",
    name: "Forks",
    icon: "♞",
    summary: "Attack two big pieces with one knight move, and Black can save only one.",
    rules: [
      "A fork is one move that attacks two or more enemy pieces at the same time.",
      "Knights are great at forks because they jump and attack in an L shape.",
      "The best forks hit the king, the queen or a rook, from a square where the knight cannot be taken.",
    ],
    demo: markedDemo("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1", "b5 c7 a8 e8"),
    tip: "Look for a square where the knight would attack two big pieces, then make sure no black piece guards it.",
  },
};
