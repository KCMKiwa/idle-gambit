// Master Class chapter content: names, rules, tips and intro diagrams.
import { START_FEN, applyMove, parseFen, parseSquare, uciToMove } from "../chess";
import type { Position } from "../chess";
import type { ChapterId } from "../curriculumIds";
import type { LessonDemo } from "../puzzles";
import type { ChapterContent } from "./types";

function marked(fen: string, squares: string): LessonDemo {
  return { position: parseFen(fen), highlights: squares.split(" ").map(parseSquare) };
}

/** Position after coordinate moves from the start (the tests check every demo is legal). */
function played(moves: string): Position {
  let pos = parseFen(START_FEN);
  for (const m of moves.split(" ")) pos = applyMove(pos, uciToMove(m));
  return pos;
}

function playedDemo(moves: string, squares: string): LessonDemo {
  return { position: played(moves), highlights: squares.split(" ").map(parseSquare) };
}

export const CHAPTERS: Record<ChapterId, ChapterContent> = {
  safety: {
    id: "safety",
    name: "Hanging Pieces",
    icon: "n",
    kind: "drill",
    summary: "Never leave a piece where it can be taken for free, and grab the ones your opponent leaves.",
    rules: [
      "A piece is hanging when it can be taken and nothing can take back safely.",
      "Before you capture, count: who attacks the square, and who defends it?",
      "Taking a pawn with your queen is a bad deal if a pawn can take your queen back.",
      "When your piece is attacked, move it, defend it, block the attack or take the attacker.",
    ],
    demo: marked("4k3/8/8/3b4/8/4N3/8/4K3 w - - 0 1", "e3 d5"),
    tip: "Before every move, ask two questions: what does Black attack, and what did I just leave unguarded?",
  },
  tactics: {
    id: "tactics",
    name: "Pins and Skewers",
    icon: "b",
    kind: "drill",
    summary: "Line up on a piece and the king behind it or in front of it, and win material.",
    rules: [
      "A pin: your bishop, rook or queen attacks a piece that has its king right behind it. The pinned piece may not move away.",
      "A skewer: you check the king, and when it steps aside you take the piece behind it.",
      "Only bishops, rooks and queens can pin or skewer, because they move along long lines.",
    ],
    demo: marked("4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1", "b5 c6 d7 e8"),
    tip: "Look for two black pieces on one line or diagonal, with the king as one of them.",
  },
  mates: {
    id: "mates",
    name: "Mating Patterns",
    icon: "q",
    kind: "drill",
    summary: "Learn the checkmates that win most beginner games.",
    rules: [
      "Back-rank mate: the back rank is a player's first row. A king stuck there behind its own pawns is mated by a rook or queen on that row.",
      "Ladder mate: one rook or queen guards the row next to the edge, the other gives check on the edge.",
      "Queen mate: the queen checks from right next to the king, protected by another piece, so the king cannot take her.",
      "Mate in two: your first move leaves the king no good answer, and your second move mates.",
    ],
    demo: marked("R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1", "a8 g8 f7 g7 h7"),
    tip: "Look at your checks first. For each one ask: can the king run, can Black block, can Black capture?",
  },
  principles: {
    id: "principles",
    name: "Opening Principles",
    icon: "p",
    kind: "drill",
    summary: "Three rules make every opening good: take the centre, develop your pieces, castle.",
    rules: [
      "Put a pawn in the centre: e4 or d4 for White.",
      "Develop: bring your knights and bishops off their starting squares toward the centre, each piece once.",
      "Castle early: it keeps your king safe and brings a rook toward the middle.",
      "Moves are written like Nf3: N knight, B bishop, R rook, Q queen, K king, then the square. A pawn move is just the square, like e4.",
    ],
    demo: playedDemo("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5", "d4 e4 d5 e5"),
    tip: "Do not bring your queen out early, and move each piece once before you move one twice.",
  },
  italian: {
    id: "italian",
    name: "The Italian Game",
    icon: "b",
    kind: "line",
    summary: "White's classic start: 1.e4 e5 2.Nf3 Nc6 3.Bc4.",
    rules: [
      "You play White. Take the centre with e4, then develop your knight and bishop.",
      "The bishop on c4 aims at f7, the weak square next to Black's king.",
      "Then play c3 and d3, and castle.",
      "First you learn each move with its idea, then you play the line from memory.",
    ],
    demo: playedDemo("e2e4 e7e5 g1f3 b8c6 f1c4", "c4 d5 e6 f7"),
    tip: "Say the idea of each move to yourself: then you remember why, not just what.",
  },
  e4e5: {
    id: "e4e5",
    name: "Meeting 1.e4",
    icon: "n",
    kind: "line",
    summary: "Play Black against 1.e4: answer e5 and develop your pieces.",
    rules: [
      "You play Black. Answer 1.e4 with e5 and protect it with your knight on c6.",
      "Against the bishop on c4 (the Italian), bring your bishop to c5 and your knight to f6.",
      "Against the bishop on b5 (the Spanish), ask it a question with a6 first, then develop and get ready to castle.",
    ],
    demo: playedDemo("e2e4 e7e5 g1f3 b8c6", "e5 c6 f3"),
    tip: "Every move of yours should bring out a piece or fight for the centre.",
  },
  qgd: {
    id: "qgd",
    name: "Meeting 1.d4",
    icon: "q",
    kind: "line",
    summary: "Play Black against 1.d4: hold the centre with d5 and e6.",
    rules: [
      "You play Black. Answer 1.d4 with d5.",
      "When White offers the c-pawn with c4 (the Queen's Gambit), keep your centre with e6.",
      "Develop your knights and bishops, then castle before the centre opens.",
      "Against the London, where White's bishop comes to f4, hit d4 with c5 and Nc6.",
    ],
    demo: playedDemo("d2d4 d7d5 c2c4 e7e6", "d5 e6 c4 d4"),
    tip: "Your pawn on d5 is the heart of your position. Keep it protected.",
  },
  endgames: {
    id: "endgames",
    name: "Winning Endgames",
    icon: "r",
    kind: "endgame",
    summary: "Checkmate a lone king with two rooks, with a queen, or with a single rook.",
    rules: [
      "Two rooks: the ladder. The rooks take turns giving check and guarding a row.",
      "Queen: keep her a knight's jump from the king to shrink its box, but always leave it a move, or it is stalemate, a draw.",
      "Rook: cut the king off with the rook, bring your own king up, and mate on the edge.",
      "Mate within the limit: 12 moves with two rooks, 15 with the queen, 25 with one rook.",
    ],
    demo: marked("1R4k1/R7/8/8/8/8/8/6K1 b - - 0 1", "b8 a7 g8"),
    tip: "Shrink the box step by step. If the king attacks a rook, move it far away along its line.",
  },
};
