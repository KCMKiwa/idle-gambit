import { describe, expect, it } from "vitest";
import { createGame, gameFromSan, gameStatus, parseSquare, playMove } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import { analyseGame, createAnalysis } from "./analyse";
import { chooseMove } from "./choose";
import { bestMoveHint } from "./hint";

describe("analyseGame", () => {
  it("names a mate that the move allowed", () => {
    const mistakes = analyseGame(gameFromSan(["f3", "e5", "g4", "Qh4#"]), "w");
    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({ ply: 2, san: "g4", kind: "allowedMate" });
    expect(mistakes[0].swing).toBeGreaterThanOrEqual(300);
  });

  it("names a piece left to be taken, with its square", () => {
    const mistakes = analyseGame(gameFromSan(["e4", "e5", "Qh5", "Nc6", "Qxf7+", "Kxf7"]), "w");
    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({ ply: 4, san: "Qxf7+", kind: "hungPiece", square: parseSquare("f7") });
  });

  it("names a missed mate", () => {
    const game = gameFromSan(["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "d3"]);
    const mistakes = analyseGame(game, "w");
    expect(mistakes[0]).toMatchObject({ ply: 6, san: "d3", bestSan: "Qxf7#", kind: "missedMate" });
  });

  it("names a missed capture, with the square of the piece", () => {
    const mistakes = analyseGame(gameFromSan(["e4", "e5", "Nf3", "Qh4", "d4"]), "w");
    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({ ply: 4, san: "d4", bestSan: "Nxh4", kind: "missedCapture", square: parseSquare("h4") });
    // Black's queen sortie is Black's mistake, not White's.
    expect(analyseGame(gameFromSan(["e4", "e5", "Nf3", "Qh4", "Nxh4"]), "b")[0]).toMatchObject({ ply: 3, kind: "hungPiece" });
  });

  it("reports at most three mistakes in game order, time-sliced like the search", () => {
    const rng = mulberry32(4);
    let game = createGame();
    while (gameStatus(game).state === "playing" && game.moves.length < 80) {
      game = playMove(game, chooseMove(game, game.position.turn === "w" ? "b400" : "b800", rng).move);
    }
    const all = analyseGame(game, "w", { max: 50, threshold: 100 });
    const mistakes = analyseGame(game, "w", { threshold: 100 });
    expect(all.length).toBeGreaterThan(3);
    expect(mistakes).toHaveLength(3);
    const third = [...all].sort((a, b) => b.swing - a.swing)[2].swing;
    for (let i = 1; i < mistakes.length; i++) expect(mistakes[i].ply).toBeGreaterThan(mistakes[i - 1].ply);
    for (const m of mistakes) {
      expect(m.swing).toBeGreaterThanOrEqual(third);
      expect(game.moves[m.ply].color).toBe("w");
      expect(game.moves[m.ply].san).toBe(m.san);
    }
    const standard = analyseGame(game, "w");
    expect(standard.length).toBeLessThanOrEqual(3);
    for (const m of standard) expect(m.swing).toBeGreaterThanOrEqual(300);
    const analysis = createAnalysis(game, "w");
    let steps = 0;
    while (!analysis.step(500)) steps += 1;
    expect(steps).toBeGreaterThan(5);
    expect(analysis.result()).toEqual(standard);
    expect(analyseGame(game, "w", { max: 1, threshold: 100 })).toHaveLength(1);
  }, 30_000);

  it("analyses a 60-move game quickly", () => {
    const rng = mulberry32(12);
    let game = createGame();
    while (game.moves.length < 120) {
      if (gameStatus(game).state !== "playing") game = createGame();
      game = playMove(game, chooseMove(game, game.position.turn === "w" ? "b600" : "b800", rng).move);
    }
    const t0 = performance.now();
    analyseGame(game, "w");
    analyseGame(game, "b");
    const ms = performance.now() - t0;
    // Both colours: twice the work of one review. Well under two seconds per review on a dev machine.
    expect(ms).toBeLessThan(4000);
  }, 30_000);
});

describe("bestMoveHint", () => {
  it("suggests the strong move", () => {
    const game = gameFromSan(["e4", "e5", "Nf3", "Qh4"]);
    expect(bestMoveHint(game)).toEqual({ from: parseSquare("f3"), to: parseSquare("h4") });
    expect(bestMoveHint(createGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"))).toBeNull();
  });
});
