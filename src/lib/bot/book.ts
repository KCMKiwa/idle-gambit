// Opening book: the lines taught in the Master Class (SPEC §12.3), so the player's preparation
// applies against the bots. Written once as SAN; `book.test.ts` checks that every move is legal.
// The book is used for both colours: in any position reached by a book line, the next moves of
// every line through that position are book moves.

import { createGame, parseSan, playMove, positionKey } from "../chess";
import type { Game, Move } from "../chess";

export interface BookLine {
  id: string;
  /** The SPEC chapter the line comes from. */
  chapter: "italian" | "e4e5" | "qgd";
  san: readonly string[];
}

const line = (id: string, chapter: BookLine["chapter"], moves: string): BookLine => ({
  id,
  chapter,
  san: moves.split(" "),
});

export const BOOK_LINES: readonly BookLine[] = [
  // The Italian Game (White) and Meeting 1.e4 (Black): 3...Bc5 and 3...Nf6.
  line("italian-bc5", "italian", "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O"),
  line("italian-nf6", "italian", "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O"),
  // Meeting 1.e4 (Black): the Ruy Lopez start and the Bishop's Opening.
  line("ruy-lopez", "e4e5", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7"),
  line("bishops-opening", "e4e5", "e4 e5 Bc4 Nf6"),
  // Meeting 1.d4 (Black): the Queen's Gambit Declined and the London set-up.
  line("qgd", "qgd", "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7"),
  line("london", "qgd", "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6"),
];

export interface BookMove {
  move: Move;
  san: string;
  /** The lines this move continues. */
  lines: string[];
}

let index: Map<string, BookMove[]> | null = null;

/** Position key → book moves, built on first use. */
function bookIndex(): Map<string, BookMove[]> {
  if (index) return index;
  const map = new Map<string, BookMove[]>();
  for (const bookLine of BOOK_LINES) {
    let game = createGame();
    for (const san of bookLine.san) {
      const move = parseSan(game.position, san);
      if (!move) throw new Error(`Book line ${bookLine.id}: illegal move ${san}`);
      const key = positionKey(game.position);
      const list = map.get(key) ?? [];
      const known = list.find((b) => b.san === san);
      if (known) known.lines.push(bookLine.id);
      else list.push({ move, san, lines: [bookLine.id] });
      map.set(key, list);
      game = playMove(game, move);
    }
  }
  index = map;
  return map;
}

/** Book moves in the game's current position (empty when it is out of book). */
export function bookMoves(game: Game): BookMove[] {
  return bookIndex().get(positionKey(game.position)) ?? [];
}
