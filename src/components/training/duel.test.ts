import { describe, expect, it } from "vitest";
import { RIVALS } from "@/lib/game";
import { ALL_DUEL_LINES, DUEL_LINES, PLAYER_CHARACTER, RIVAL_GREETINGS, duelLine } from "./duel";

describe("duel lines", () => {
  it("has a greeting for every rival", () => {
    for (const rival of RIVALS) expect(RIVAL_GREETINGS[rival.id]).toBeTruthy();
    expect(Object.keys(RIVAL_GREETINGS)).toHaveLength(RIVALS.length);
  });

  it("has two or three different lines for every moment", () => {
    for (const pool of Object.values(DUEL_LINES)) {
      expect(pool.length).toBeGreaterThanOrEqual(2);
      expect(pool.length).toBeLessThanOrEqual(3);
      expect(new Set(pool).size).toBe(pool.length);
    }
  });

  it("keeps every line short, friendly English without em dashes", () => {
    for (const line of ALL_DUEL_LINES) {
      expect(line.length).toBeLessThanOrEqual(60);
      expect(line).not.toMatch(/[—–]/);
      expect(line).toMatch(/[.!?]$/);
    }
  });

  it("picks lines by counter, never at random", () => {
    expect(duelLine("correct", 0)).toBe(DUEL_LINES.correct[0]);
    expect(duelLine("correct", 4)).toBe(DUEL_LINES.correct[1]);
    expect(duelLine("correct", -1)).toBe(DUEL_LINES.correct[1]);
    expect(duelLine("won", Number.NaN)).toBe(DUEL_LINES.won[0]);
    expect(duelLine("lost", 7)).toBe(duelLine("lost", 7));
  });

  it("the player is a white king", () => {
    expect(PLAYER_CHARACTER.piece).toBe("k");
    expect(PLAYER_CHARACTER.name).toBe("You");
  });
});
