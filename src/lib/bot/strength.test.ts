import { describe, expect, it } from "vitest";
import { createGame, gameStatus, playMove } from "../chess";
import type { BotId } from "../curriculumIds";
import { mulberry32 } from "../puzzles/rng";
import { chooseMove } from "./choose";

/** Score of `a` against `b` over seeded games with alternating colours (draw after 240 plies). */
function match(a: BotId, b: BotId, games: number, seed: number): number {
  let score = 0;
  for (let i = 0; i < games; i++) {
    const aWhite = i % 2 === 0;
    const rngA = mulberry32(seed * 7919 + i * 2 + 1);
    const rngB = mulberry32(seed * 7919 + i * 2 + 2);
    let game = createGame();
    while (gameStatus(game).state === "playing" && game.moves.length < 240) {
      const aToMove = (game.position.turn === "w") === aWhite;
      game = playMove(game, chooseMove(game, aToMove ? a : b, aToMove ? rngA : rngB).move);
    }
    const status = gameStatus(game);
    if (status.state !== "checkmate") score += 0.5;
    else if ((status.winner === "w") === aWhite) score += 1;
  }
  return score / games;
}

// The reduced ordering check (the full one: `node tools/bot/match.mjs --ladder`, 100+ games per
// pair, every level at least 65 %). Fixed seeds, so the result is the same on every run.
describe("strength ordering", () => {
  const GAMES = 14;
  it.each([
    ["b1000", "b900"],
    ["b900", "b800"],
    ["b800", "b600"],
    ["b600", "b400"],
  ] as [BotId, BotId][])("%s beats %s", (strong, weak) => {
    expect(match(strong, weak, GAMES, 2026)).toBeGreaterThan(0.55);
  }, 30_000);
});
