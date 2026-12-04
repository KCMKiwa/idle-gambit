// The guided first checkmate of the intro (SPEC §12.6): a fixed back-rank mate in one for White.
// White: Kg1, Ra1. Black: Kg8, pawns f7 g7 h7. Ra1-a8 is the only mate (checked in the test).
import { parseFen, type Move, type Position } from "@/lib/chess";

export const INTRO_MATE_FEN = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1";

/** The position on the intro board. */
export const INTRO_MATE_POSITION: Position = parseFen(INTRO_MATE_FEN);

/** a1 → a8: the rook slides up the a-file to the back rank. */
export const INTRO_MATE_MOVE: Move = { from: 0, to: 56 };

/** The piece the player has to move (it pulses until it is selected). */
export const INTRO_MATE_PIECE = INTRO_MATE_MOVE.from;
