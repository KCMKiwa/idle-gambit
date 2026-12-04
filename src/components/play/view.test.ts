import { describe, expect, it } from "vitest";
import type { Mistake } from "@/lib/bot";
import { gameFromSan, parseSquare } from "@/lib/chess";
import {
  ALL_BOT_LINES,
  botCharacter,
  botName,
  captures,
  formatClock,
  materialGain,
  mistakeText,
  moveRows,
  numberedSan,
  openingNames,
  outcomeOf,
  resultTitle,
  strengthLine,
} from "./view";

const sq = parseSquare;

function mistake(m: Partial<Mistake>): Mistake {
  return { ply: 0, san: "e4", bestSan: "d4", bestMove: { from: sq("d2"), to: sq("d4") }, swing: 400, kind: "other", ...m };
}

describe("play view helpers", () => {
  it("says the strength with the right article", () => {
    expect(strengthLine(400)).toBe("plays roughly like a 400-rated player");
    expect(strengthLine(800)).toBe("plays roughly like an 800-rated player");
    expect(strengthLine(900)).toBe("plays roughly like a 900-rated player");
    expect(strengthLine(1000)).toBe("plays roughly like a 1000-rated player");
    expect(strengthLine(1100)).toBe("plays roughly like an 1100-rated player");
  });

  it("names the bots and their characters", () => {
    expect(botName("b400")).toBe("The Freshman");
    expect(botName("b600")).toBe("The Regular");
    expect(botName("b800")).toBe("The Castellan");
    expect(botName("b900")).toBe("Professor Zugzwang");
    expect(botName("b1000")).toBe("The Club Champion");
    expect(botCharacter("b400")).toBe("student");
    expect(botCharacter("b600")).toBe("manager");
    expect(botCharacter("b1000")).toBe("champion");
  });

  it("formats cooldowns as m:ss", () => {
    expect(formatClock(252_000)).toBe("4:12");
    expect(formatClock(251_001)).toBe("4:12");
    expect(formatClock(9_000)).toBe("0:09");
    expect(formatClock(0)).toBe("0:00");
  });

  it("names the openings per colour", () => {
    expect(openingNames("w")).toEqual(["The Italian Game"]);
    expect(openingNames("b")).toEqual(["Meeting 1.e4", "Meeting 1.d4"]);
  });

  it("counts captures and the material balance", () => {
    const game = gameFromSan(["e4", "d5", "exd5", "Qxd5", "Nc3", "Qxa2", "Rxa2"]);
    const c = captures(game);
    expect(c.byWhite.map((p) => p.type)).toEqual(["q", "p"]);
    expect(c.byBlack.map((p) => p.type)).toEqual(["p", "p"]);
    expect(c.balance).toBe(8);
    expect(materialGain(game)).toBe(9);
    expect(materialGain(gameFromSan(["e4"]))).toBe(0);
  });

  it("puts the moves in rows of two", () => {
    expect(moveRows(gameFromSan(["e4", "e5", "Nf3"]))).toEqual([
      { number: 1, white: "e4", black: "e5" },
      { number: 2, white: "Nf3", black: null },
    ]);
    const fromBlack = gameFromSan(["e5", "Nf3"], "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
    expect(moveRows(fromBlack)).toEqual([
      { number: 1, white: null, black: "e5" },
      { number: 2, white: "Nf3", black: null },
    ]);
  });

  it("numbers moves for both colours", () => {
    const game = gameFromSan(["e4", "e5", "Nf3", "Nc6"]);
    expect(numberedSan(game, 0, "e4")).toBe("1. e4");
    expect(numberedSan(game, 3, "Nc6")).toBe("2... Nc6");
  });

  it("names the results", () => {
    expect(outcomeOf("checkmate", "w", "w")).toBe("win");
    expect(outcomeOf("checkmate", "b", "w")).toBe("loss");
    expect(outcomeOf("resigned", "b", "w")).toBe("loss");
    expect(outcomeOf("repetition", null, "w")).toBe("draw");
    expect(resultTitle("checkmate", "win")).toBe("CHECKMATE — you win");
    expect(resultTitle("checkmate", "loss")).toBe("You were checkmated");
    expect(resultTitle("stalemate", "draw")).toBe("Draw by stalemate");
    expect(resultTitle("repetition", "draw")).toBe("Draw by repetition");
    expect(resultTitle("fiftyMoves", "draw")).toBe("Draw: fifty moves without progress");
    expect(resultTitle("insufficientMaterial", "draw")).toBe("Draw: not enough pieces to mate");
    expect(resultTitle("resigned", "loss")).toBe("You resigned");
  });

  it("explains every kind of mistake in words", () => {
    // 1. e4 e5 2. Nf3 d6 3. Ng5? (the knight is not lost, but the text only follows the kind).
    const game = gameFromSan(["e4", "e5", "Nf3", "Nc6", "Ng5", "Qxg5"]);
    expect(mistakeText(game, mistake({ ply: 4, san: "Ng5", bestSan: "Bc4", kind: "hungPiece", square: sq("g5") }))).toBe(
      "3. Ng5? let Black win your knight on g5. Better: 3. Bc4",
    );
    expect(mistakeText(game, mistake({ ply: 2, san: "Nf3", bestSan: "Qh5#", kind: "missedMate" }))).toBe(
      "You had checkmate with 2. Qh5#. You played 2. Nf3.",
    );
    expect(mistakeText(game, mistake({ ply: 5, san: "Qxg5", bestSan: "Nxe5", kind: "missedCapture", square: sq("e4") }))).toBe(
      "You could have won the pawn with 3... Nxe5. You played 3... Qxg5.",
    );
    expect(mistakeText(game, mistake({ ply: 2, san: "Nf3", bestSan: "d4", kind: "allowedMate" }))).toBe(
      "2. Nf3? This allowed checkmate. Better: 2. d4",
    );
    expect(mistakeText(game, mistake({ ply: 2, san: "Nf3", bestSan: "d4", swing: 120, kind: "other" }))).toBe(
      "2. Nf3? This lost about 1 pawn of material. Better: 2. d4",
    );
  });

  it("keeps the bot's lines short", () => {
    for (const line of ALL_BOT_LINES) expect(line.length).toBeLessThanOrEqual(48);
  });
});
