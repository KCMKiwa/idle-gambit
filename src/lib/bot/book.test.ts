import { describe, expect, it } from "vitest";
import { createGame, gameFromSan, isLegalMove, parseSan, playMove } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import { BOOK_LINES, bookMoves } from "./book";
import { chooseMove } from "./choose";

const sans = (game: ReturnType<typeof createGame>) => bookMoves(game).map((b) => b.san).sort();

describe("opening book", () => {
  it("every move of every line is legal", () => {
    for (const line of BOOK_LINES) {
      let game = createGame();
      for (const san of line.san) {
        const move = parseSan(game.position, san);
        expect(move, `${line.id}: ${san}`).not.toBeNull();
        expect(isLegalMove(game.position, move!)).toBe(true);
        game = playMove(game, move!);
      }
    }
  });

  it("covers the taught lines (SPEC 12.3)", () => {
    const text = BOOK_LINES.map((l) => l.san.join(" "));
    expect(text).toContain("e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O");
    expect(text).toContain("e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O");
    expect(text).toContain("e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7");
    expect(text).toContain("e4 e5 Bc4 Nf6");
    expect(text).toContain("d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7");
    expect(text).toContain("d4 d5 Bf4 Nf6 e3 c5 c3 Nc6");
    expect(new Set(BOOK_LINES.map((l) => l.chapter))).toEqual(new Set(["italian", "e4e5", "qgd"]));
  });

  it("offers the moves of every line through a position, for both colours", () => {
    expect(sans(createGame())).toEqual(["d4", "e4"]);
    expect(sans(gameFromSan(["e4"]))).toEqual(["e5"]);
    expect(sans(gameFromSan(["e4", "e5"]))).toEqual(["Bc4", "Nf3"]);
    expect(sans(gameFromSan(["e4", "e5", "Nf3", "Nc6"]))).toEqual(["Bb5", "Bc4"]);
    expect(sans(gameFromSan(["e4", "e5", "Nf3", "Nc6", "Bc4"]))).toEqual(["Bc5", "Nf6"]);
    expect(sans(gameFromSan(["d4", "d5"]))).toEqual(["Bf4", "c4"]);
    expect(sans(gameFromSan(["e4", "c5"]))).toEqual([]);
    expect(sans(gameFromSan(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3", "d6", "O-O"]))).toEqual([]);
  });

  it("b1000 follows the book with both colours, weak levels leave it earlier", () => {
    const bookPlies = (botId: "b400" | "b1000", seed: number) => {
      const rng = mulberry32(seed);
      let game = createGame();
      let plies = 0;
      while (plies < 16) {
        const { move, reason } = chooseMove(game, botId, rng);
        if (reason !== "book") break;
        plies += 1;
        game = playMove(game, move);
      }
      return plies;
    };
    let strong = 0;
    let weak = 0;
    let longLines = 0;
    for (let seed = 0; seed < 60; seed++) {
      const s = bookPlies("b1000", seed);
      strong += s;
      if (s >= 8) longLines += 1;
      weak += bookPlies("b400", seed);
    }
    expect(longLines).toBeGreaterThan(45);
    expect(weak).toBeLessThan(strong / 2);
  });
});
