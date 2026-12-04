// Chapter "Opening Principles": curated early positions, White to move.
import { START_FEN, fileOf, isLegalMove, moveToUci, parseFen, applyMove, uciToMove } from "../../chess";
import type { Move, Position } from "../../chess";
import { bestCapture, captureText, moveRisk } from "../material";
import type { Drill } from "../types";
import { makeDrill } from "./common";

export interface PrincipleMove {
  /** Coordinate form, e.g. "g1f3"; castling is the king's move ("e1g1"). */
  move: string;
  reason: string;
  /**
   * The move leaves a pawn that Black may take (the Queen's Gambit pawn on c4); White wins it back
   * later. Only used by the tests that check accepted moves do not hang material.
   */
  gambit?: boolean;
}

export interface PrinciplePosition {
  id: string;
  /** Opening name for the prompt, when the position comes from a named opening. */
  name?: string;
  /** Moves from the start, coordinate form, separated by spaces. White is to move after them. */
  moves: string;
  accepted: PrincipleMove[];
  /** The plan in one sentence, used for moves without a more specific explanation. */
  hint: string;
  /** Something that must be answered first (a piece or pawn under attack, a pawn to take back). */
  threat?: string;
  /** Specific explanations for tempting moves that are not accepted. */
  others?: Record<string, string>;
}

const CASTLE = "Castles: your king is safe, and the rook comes toward the centre.";
const BACK_ON_D4 = "Wins the pawn back and puts your knight on a strong square in the centre.";
const QG_TAKE = "If Black takes on c4, you can win the pawn back later.";
const E3_SHUTS =
  "e3 is solid, but it shuts in your dark bishop on c1. Bring that bishop out first, or play c4 or Nf3.";
const BISHOP_G5_HINT = "Your bishop on g5 is attacked by the pawn on h6: step back or trade it.";

export const PRINCIPLES: readonly PrinciplePosition[] = [
  {
    id: "start",
    moves: "",
    hint: "Put a pawn in the centre, or bring a knight out toward the centre.",
    accepted: [
      { move: "e2e4", reason: "A centre pawn: it takes space and opens lines for your queen and bishop." },
      { move: "d2d4", reason: "A centre pawn: it takes space and opens a line for your bishop." },
      {
        move: "g1f3",
        reason: "Develops a knight toward the centre. To develop means to bring a piece off its starting square into play.",
      },
      { move: "b1c3", reason: "Develops a knight toward the centre, where it watches e4 and d5." },
      { move: "c2c4", reason: "Fights for the centre square d5 from the side." },
    ],
  },
  {
    id: "e4-e5",
    moves: "e2e4 e7e5",
    hint: "Develop a knight or bishop toward the centre, or strike with d4.",
    accepted: [
      { move: "g1f3", reason: "Develops the knight and attacks the pawn on e5." },
      { move: "b1c3", reason: "Develops the knight toward the centre." },
      { move: "f1c4", reason: "Develops the bishop to a strong diagonal aimed at f7." },
      { move: "d2d4", reason: "Strikes at e5 at once and opens lines for your pieces." },
    ],
    others: {
      f1b5: "On b5 the bishop does little yet. Bring out a knight first, or put the bishop on c4, where it aims at f7.",
    },
  },
  {
    id: "e4-e5-nf3-nc6",
    moves: "e2e4 e7e5 g1f3 b8c6",
    hint: "Bring out a bishop or your other knight, or open the centre with d4.",
    accepted: [
      { move: "f1c4", reason: "The Italian Game: the bishop aims at f7, the weak square next to Black's king." },
      { move: "f1b5", reason: "The Spanish Game: the bishop attacks the knight that defends e5." },
      { move: "d2d4", reason: "The Scotch Game: opens the centre and attacks e5 a second time." },
      { move: "b1c3", reason: "Develops the other knight toward the centre." },
    ],
  },
  {
    id: "d4-d5",
    moves: "d2d4 d7d5",
    hint: "Attack the centre with c4, or develop a knight or your dark bishop.",
    accepted: [
      { move: "c2c4", reason: `The Queen's Gambit: the c-pawn attacks d5. ${QG_TAKE}`, gambit: true },
      { move: "g1f3", reason: "Develops the knight toward the centre." },
      { move: "b1c3", reason: "Develops the knight and adds pressure on d5." },
      { move: "c1f4", reason: "The London System: the bishop comes out before e3 closes it in." },
      { move: "c1g5", reason: "Develops the bishop to an active square before e3 closes it in." },
    ],
    others: { e2e3: E3_SHUTS },
  },
  {
    id: "d4-nf6",
    moves: "d2d4 g8f6",
    hint: "Develop a knight or bishop, or take more space with c4.",
    accepted: [
      { move: "c2c4", reason: "Takes more space in the centre and watches d5." },
      { move: "g1f3", reason: "Develops the knight toward the centre." },
      { move: "b1c3", reason: "Develops the knight and helps you play e4 later." },
      { move: "c1f4", reason: "Develops the bishop to a good diagonal." },
      { move: "c1g5", reason: "Develops the bishop and attacks the knight on f6." },
    ],
  },
  {
    id: "sicilian",
    name: "Sicilian Defence",
    moves: "e2e4 c7c5",
    hint: "Develop a knight, or prepare d4 to fight for the centre.",
    accepted: [
      { move: "g1f3", reason: "Develops the knight and prepares d4." },
      { move: "b1c3", reason: "Develops the knight toward the centre." },
      { move: "d2d4", reason: "Strikes in the centre at once. If Black takes, you take back." },
      { move: "c2c3", reason: "Prepares d4, so you can take back with a pawn if Black captures there." },
    ],
    others: {
      f1c4: "On c4 the bishop is easily blocked when Black plays e6 and d5. Bring out the knights first.",
    },
  },
  {
    id: "french",
    name: "French Defence",
    moves: "e2e4 e7e6",
    hint: "Take the whole centre with d4 while you can.",
    accepted: [
      { move: "d2d4", reason: "Builds a big centre with two pawns side by side." },
      { move: "g1f3", reason: "Develops the knight toward the centre." },
      { move: "b1c3", reason: "Develops the knight and protects e4 in advance." },
    ],
  },
  {
    id: "caro-kann",
    name: "Caro-Kann Defence",
    moves: "e2e4 c7c6",
    hint: "Take the centre with d4, or develop a knight.",
    accepted: [
      { move: "d2d4", reason: "Builds a big centre with two pawns side by side." },
      { move: "b1c3", reason: "Develops the knight and protects e4." },
      { move: "g1f3", reason: "Develops the knight toward the centre." },
    ],
  },
  {
    id: "qgd-e6",
    name: "Queen's Gambit",
    moves: "d2d4 d7d5 c2c4 e7e6",
    hint: "Develop a knight and keep up the pressure on d5.",
    accepted: [
      { move: "b1c3", reason: `Develops the knight and adds pressure on d5. ${QG_TAKE}`, gambit: true },
      { move: "g1f3", reason: `Develops the knight toward the centre. ${QG_TAKE}`, gambit: true },
      { move: "c4d5", reason: "The Exchange: you trade your c-pawn for Black's d-pawn and your pieces get open lines." },
    ],
  },
  {
    id: "d4-nf3",
    moves: "d2d4 d7d5 g1f3 g8f6",
    hint: "Develop your dark bishop, or attack d5 with c4.",
    accepted: [
      { move: "c2c4", reason: `Attacks d5 from the side. ${QG_TAKE}`, gambit: true },
      { move: "c1f4", reason: "Develops the bishop to a good diagonal before e3." },
      { move: "c1g5", reason: "Develops the bishop and attacks the knight on f6." },
    ],
    others: { e2e3: E3_SHUTS },
  },
  {
    id: "italian-bc5",
    name: "Italian Game",
    moves: "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5",
    hint: "Prepare d4 with c3, protect e4 with d3, or castle.",
    accepted: [
      { move: "c2c3", reason: "Controls d4 and prepares to push d4 later." },
      { move: "d2d3", reason: "Protects e4 and opens a path for your dark bishop." },
      { move: "e1g1", reason: CASTLE },
      { move: "b1c3", reason: "Develops the last knight toward the centre." },
    ],
    others: {
      d2d4: "d4 opens the centre, but it is not prepared yet: after Black takes on d4 you cannot simply take back. Play c3 first.",
    },
  },
  {
    id: "two-knights",
    name: "Italian Game",
    moves: "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6",
    hint: "Your e4 pawn is attacked by the knight on f6: protect it with d3 or Nc3.",
    threat: "The knight on f6 attacks your pawn on e4.",
    accepted: [
      { move: "d2d3", reason: "Protects e4 with a pawn and opens a path for your dark bishop." },
      { move: "b1c3", reason: "Develops a new piece and protects e4 at the same time." },
    ],
    others: {
      e1g1: "Castling is a good idea, but your e4 pawn is attacked by the knight on f6. Protect it first with d3 or Nc3.",
      d2d4: "d4 opens the game, but it leaves your e4 pawn attacked by the knight on f6. The calm way is d3 or Nc3.",
      f3g5: "Ng5 attacks f7, but it moves the knight a second time and leads to wild play. The calm way is to protect e4 with d3 or Nc3.",
      d1e2: "The queen does protect e4 from e2, but she is better kept back for now. d3 or Nc3 protect e4 and help your other pieces come out.",
    },
  },
  {
    id: "italian-castle",
    name: "Italian Game",
    moves: "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6",
    hint: "Your king is still in the middle. Castle!",
    accepted: [
      { move: "e1g1", reason: CASTLE },
      { move: "b1d2", reason: "Develops the last knight." },
      { move: "c1g5", reason: "Develops the bishop and attacks the knight on f6." },
    ],
  },
  {
    id: "two-knights-castle",
    name: "Italian Game",
    moves: "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7",
    hint: "Your pieces are coming out. Now castle to keep your king safe.",
    accepted: [
      { move: "e1g1", reason: CASTLE },
      { move: "b1c3", reason: "Develops the last knight toward the centre." },
      { move: "c2c3", reason: "Controls d4 and prepares to push d4 later." },
    ],
  },
  {
    id: "spanish-a6",
    name: "Spanish Game",
    moves: "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6",
    hint: "Your bishop is attacked by the pawn on a6: step back to a4, or trade it for the knight.",
    threat: "The pawn on a6 attacks your bishop on b5.",
    accepted: [
      { move: "b5a4", reason: "Steps back and keeps the pressure on the knight that defends e5." },
      {
        move: "b5c6",
        reason: "Trades bishop for knight. Black's pawns get doubled, which means two pawns on the same file.",
      },
    ],
    others: {
      b5c4: "That saves the bishop, but it has now moved three times. On a4 it keeps the pressure on the knight that defends e5.",
      b5e2: "That saves the bishop, but it is passive there. On a4 it keeps the pressure on the knight that defends e5.",
      b5d3: "That saves the bishop, but on d3 it blocks your d-pawn. On a4 it keeps the pressure on the knight that defends e5.",
      b5f1: "That saves the bishop, but it goes all the way home. On a4 it keeps the pressure on the knight that defends e5.",
    },
  },
  {
    id: "scandinavian",
    name: "Scandinavian Defence",
    moves: "e2e4 d7d5",
    hint: "The pawn on d5 attacks your pawn on e4: take it, push past it, or protect it with a knight.",
    threat: "The pawn on d5 attacks your pawn on e4.",
    accepted: [
      {
        move: "e4d5",
        reason: "Takes the pawn that attacks yours. If the queen takes back, you can chase her with Nc3.",
      },
      { move: "b1c3", reason: "Develops and protects e4: if Black takes, your knight takes back." },
      { move: "e4e5", reason: "Pushes past the attack and gains space." },
    ],
    others: {
      d2d3: "d3 protects e4, but after Black takes on e4 and you take back, the queens come off with check and your king loses its right to castle. Take on d5 instead.",
    },
  },
  {
    id: "scotch-recapture",
    name: "Scotch Game",
    moves: "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4",
    hint: "Black took your pawn on d4. Take it back with the knight.",
    threat: "Black just took your pawn on d4.",
    accepted: [{ move: "f3d4", reason: BACK_ON_D4 }],
    others: {
      c2c3: "That is a gambit: you give a pawn for quick development. The simple move is to take back with the knight on d4.",
      f1c4: "That is a gambit: you give a pawn for quick development. The simple move is to take back with the knight on d4.",
    },
  },
  {
    id: "philidor-recapture",
    name: "Philidor Defence",
    moves: "e2e4 e7e5 g1f3 d7d6 d2d4 e5d4",
    hint: "Black took your pawn on d4. Take it back with the knight.",
    threat: "Black just took your pawn on d4.",
    accepted: [{ move: "f3d4", reason: BACK_ON_D4 }],
    others: {
      d1d4: "Taking with the queen works here, but Black can chase her away with Nc6 and win time. Take back with the knight.",
    },
  },
  {
    id: "qga",
    name: "Queen's Gambit Accepted",
    moves: "d2d4 d7d5 c2c4 d5c4",
    hint: "Win the pawn back calmly: e3 prepares Bxc4, or take the whole centre with e4.",
    accepted: [
      { move: "e2e3", reason: "Opens the way for your bishop to take back on c4." },
      { move: "e2e4", reason: "Takes the whole centre. Your bishop can take back on c4 next." },
      { move: "g1f3", reason: "Develops the knight and stops Black from playing e5." },
    ],
    others: {
      d1a4: "Qa4 with check wins the pawn back, but the queen comes out early. e3 and Bxc4 win it back while you develop.",
    },
  },
  {
    id: "qgd-nf6",
    name: "Queen's Gambit Declined",
    moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6",
    hint: "Bring out your dark bishop, or develop the other knight.",
    accepted: [
      {
        move: "c1g5",
        reason: `Develops the bishop and attacks the knight on f6, which stands in front of the queen. ${QG_TAKE}`,
        gambit: true,
      },
      { move: "g1f3", reason: `Develops the knight toward the centre. ${QG_TAKE}`, gambit: true },
      { move: "c1f4", reason: `Develops the bishop to a good diagonal. ${QG_TAKE}`, gambit: true },
      { move: "c4d5", reason: "The Exchange: you trade your c-pawn for Black's d-pawn and your pieces get open lines." },
    ],
  },
  {
    id: "qgd-h6",
    name: "Queen's Gambit Declined",
    moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 h7h6",
    hint: BISHOP_G5_HINT,
    threat: "The pawn on h6 attacks your bishop on g5.",
    accepted: [
      { move: "g5h4", reason: "Steps back and keeps an eye on the knight on f6." },
      { move: "g5f4", reason: "Steps back to a good diagonal." },
      { move: "g5f6", reason: "Trades bishop for knight. That is fine: Black takes back and nobody wins material." },
      { move: "g5e7", reason: "Trades bishops. That is fine: Black takes back and nobody wins material." },
    ],
  },
  {
    id: "qgd-develop",
    name: "Queen's Gambit Declined",
    moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7",
    hint: "Finish your development so you can castle: the bishop on f1 is the last piece at home.",
    accepted: [
      { move: "f1d3", reason: "Develops the last minor piece and makes room to castle." },
      { move: "f1e2", reason: "Develops the last minor piece and makes room to castle." },
      { move: "a1c1", reason: "The rook comes to the c-file, where it will be strong once that file opens." },
      { move: "d1c2", reason: "The queen steps up to a safe square and connects with the rest of your army." },
    ],
  },
  {
    id: "qgd-castle",
    name: "Queen's Gambit Declined",
    moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7 f1d3 d5c4 d3c4 c7c5",
    hint: "The centre is opening up. Castle now!",
    accepted: [{ move: "e1g1", reason: "Castles before the centre opens, so your king is safe." }],
    others: {
      d4c5: "Taking on c5 is fine, but your king is still in the centre while lines open. Castle first.",
    },
  },
  {
    id: "london-develop",
    name: "London System",
    moves: "d2d4 d7d5 c1f4 g8f6 e2e3 e7e6",
    hint: "Develop your kingside pieces so you can castle.",
    accepted: [
      { move: "g1f3", reason: "Develops the knight toward the centre." },
      { move: "f1d3", reason: "Develops the bishop to a good diagonal and makes room to castle." },
      { move: "b1d2", reason: "Develops the knight and keeps the c-pawn free to support d4." },
      { move: "c2c4", reason: "Attacks d5 from the side." },
    ],
  },
  {
    id: "london-castle",
    name: "London System",
    moves: "d2d4 d7d5 c1f4 g8f6 e2e3 e7e6 g1f3 f8d6 f1d3 e8g8",
    hint: "Your king is still in the middle. Castle!",
    accepted: [
      { move: "e1g1", reason: CASTLE },
      { move: "f4g3", reason: "Steps back so you keep your bishop instead of trading it." },
      { move: "b1d2", reason: "Develops the last knight." },
    ],
  },
  {
    id: "london-c5",
    name: "London System",
    moves: "d2d4 d7d5 c1f4 g8f6 e2e3 c7c5",
    hint: "Keep your pawn on d4 strong: support it with c3, or develop with Nf3.",
    accepted: [
      { move: "c2c3", reason: "Supports d4 with another pawn, so it stays strong." },
      { move: "g1f3", reason: "Develops the knight and protects d4 once more." },
      { move: "b1d2", reason: "Develops the knight toward the centre." },
    ],
    others: {
      d4c5: "Taking on c5 gives up your centre pawn. Keep d4 strong with c3 or Nf3.",
    },
  },
  {
    id: "italian-h6",
    name: "Italian Game",
    moves: "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b1c3 g8f6 d2d3 d7d6 c1g5 h7h6",
    hint: BISHOP_G5_HINT,
    threat: "The pawn on h6 attacks your bishop on g5.",
    accepted: [
      { move: "g5h4", reason: "Steps back and keeps an eye on the knight on f6." },
      { move: "g5f6", reason: "Trades bishop for knight. That is fine: Black takes back and nobody wins material." },
      { move: "g5e3", reason: "Steps back and offers to trade bishops." },
      { move: "g5d2", reason: "Steps back to a safe square." },
    ],
    others: {
      g5c1: "Back home? That undoes your development. Try h4, e3 or taking on f6.",
    },
  },
];

/** The position after the entry's moves. Throws on an illegal move (the tests replay every entry). */
export function principlePosition(entry: PrinciplePosition): Position {
  let pos = parseFen(START_FEN);
  for (const uci of entry.moves.split(" ").filter(Boolean)) {
    const m = uciToMove(uci);
    if (!isLegalMove(pos, m)) throw new Error(`Illegal move ${uci} in principle position ${entry.id}`);
    pos = applyMove(pos, m);
  }
  if (pos.turn !== "w") throw new Error(`Principle position ${entry.id} must have White to move`);
  return pos;
}

export function principleDrill(entry: PrinciplePosition): Drill {
  const position = principlePosition(entry);
  const prompt = `${entry.name ? `${entry.name}: f` : "F"}ind a move that follows the opening principles.`;
  return makeDrill("principles", "principle", position, prompt, entry.accepted.map((a) => uciToMove(a.move)), entry.hint, {
    principleId: entry.id,
    history: entry.moves.split(" ").filter(Boolean),
  });
}

export function findPrinciple(id: string | undefined): PrinciplePosition | undefined {
  return PRINCIPLES.find((p) => p.id === id);
}

export function principleCorrect(entry: PrinciplePosition, m: Move): string {
  return entry.accepted.find((a) => a.move === moveToUci(m))?.reason ?? entry.hint;
}

const HOME: Record<string, number[]> = { n: [1, 6], b: [2, 5] };

function minorsAtHome(pos: Position): number {
  let n = 0;
  for (const [type, squares] of Object.entries(HOME)) {
    for (const sq of squares) {
      const p = pos.board[sq];
      if (p && p.color === "w" && p.type === type) n++;
    }
  }
  return n;
}

/** Why a legal move that is not accepted is worse, as specific as the position allows. */
export function principleWrong(entry: PrinciplePosition, pos: Position, m: Move): string {
  const key = moveToUci(m);
  const specific = entry.others?.[key];
  if (specific) return specific;

  const before = bestCapture(pos, "b");
  const beforeGain = before && before.gain > 0 ? before.gain : 0;
  const risk = moveRisk(pos, m);
  if (risk.net < 0 && risk.threat) {
    const sameThreat = !!before && beforeGain > 0 && risk.threat.move.to === before.move.to && -risk.net <= beforeGain;
    if (!sameThreat) return `After that move, Black can take ${captureText(applyMove(pos, m), risk.threat)} and win material.`;
    if (entry.threat) return `Deal with the threat first. ${entry.threat}`;
  }

  const piece = pos.board[m.from]!;
  const home = minorsAtHome(pos);
  if (piece.type === "k" && Math.abs(fileOf(m.to) - fileOf(m.from)) !== 2) {
    return "Moving the king gives up castling. Keep it at home until you castle.";
  }
  if (piece.type === "q" && m.to >= 16 && home >= 2) {
    return "Bringing the queen out early lets Black chase her with new pieces and win time. Develop your knights and bishops first.";
  }
  if ((piece.type === "n" || piece.type === "b") && !HOME[piece.type].includes(m.from) && !pos.board[m.to] && !entry.threat && home >= 1) {
    return `You moved your ${piece.type === "n" ? "knight" : "bishop"} a second time while other pieces still wait at home. In the opening, bring out a new piece with each move.`;
  }
  if (piece.type === "n" && (fileOf(m.to) === 0 || fileOf(m.to) === 7)) {
    return "A knight on the edge of the board reaches fewer squares. Bring it toward the centre instead.";
  }
  if (piece.type === "p" && (fileOf(m.from) === 0 || fileOf(m.from) === 7)) {
    return "Edge pawn moves do little for the centre or for your development. Use your moves to bring out pieces.";
  }
  if (piece.type === "p" && fileOf(m.from) === 5) {
    return "Moving the f-pawn early opens a line toward your own king and weakens it. Leave it at home for now.";
  }
  return `That move is legal, but there is a better plan here. ${entry.hint}`;
}
