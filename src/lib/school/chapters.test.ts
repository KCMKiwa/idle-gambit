import { describe, expect, it } from "vitest";
import { findKing, inCheck } from "../chess";
import { CHAPTER_IDS } from "../curriculumIds";
import * as school from "./index";
import { CHAPTERS } from "./chapters";
import { CHAPTER_KIND } from "../game/constants";
import { completedRounds } from "./rounds";

describe("chapters", () => {
  it("has content for every chapter id with the right kind", () => {
    const kinds: Record<string, string> = {
      safety: "drill",
      tactics: "drill",
      mates: "drill",
      principles: "drill",
      italian: "line",
      e4e5: "line",
      qgd: "line",
      endgames: "endgame",
    };
    for (const id of CHAPTER_IDS) {
      const c = CHAPTERS[id];
      expect(c.id).toBe(id);
      expect(c.kind).toBe(kinds[id]);
      expect(["p", "n", "b", "r", "q", "k"]).toContain(c.icon);
      expect(c.rules.length).toBeGreaterThanOrEqual(2);
      expect(c.rules.length).toBeLessThanOrEqual(4);
      for (const t of [c.name, c.summary, c.tip, ...c.rules]) {
        expect(t.length).toBeGreaterThan(3);
        expect(t).not.toMatch(/—/);
      }
      expect(c.demo.highlights.length).toBeGreaterThan(0);
      expect(findKing(c.demo.position, "w")).not.toBeNull();
      expect(findKing(c.demo.position, "b")).not.toBeNull();
      // The side not to move is never in check.
      expect(inCheck(c.demo.position, c.demo.position.turn === "w" ? "b" : "w")).toBe(false);
    }
  });

  it("explains the jargon it uses", () => {
    expect(CHAPTERS.tactics.rules.join(" ")).toMatch(/A pin:/);
    expect(CHAPTERS.tactics.rules.join(" ")).toMatch(/A skewer:/);
    expect(CHAPTERS.mates.rules.join(" ")).toMatch(/back rank is/);
    expect(CHAPTERS.principles.rules.join(" ")).toMatch(/Develop:/);
    expect(CHAPTERS.principles.rules.join(" ")).toMatch(/Castle/);
  });
});

describe("rounds", () => {
  it("has the same kind per chapter as the economy (stars are counted in src/lib/game)", () => {
    for (const id of CHAPTER_IDS) expect(CHAPTERS[id].kind).toBe(CHAPTER_KIND[id]);
  });

  it("a round counts when every line or endgame is done once more", () => {
    expect(completedRounds([2, 1, 3], 3)).toBe(1);
    expect(completedRounds([2, 2], 3)).toBe(0);
    expect(completedRounds([], 2)).toBe(0);
    expect(completedRounds([4, 4], 2)).toBe(4);
  });
});

describe("public API", () => {
  it("exports the documented entry points", () => {
    for (const name of [
      "CHAPTERS",
      "generateDrill",
      "checkDrillAnswer",
      "continueDrill",
      "OPENINGS",
      "startLine",
      "expectedMove",
      "applyPlayerMove",
      "autoReply",
      "isLineDone",
      "generateEndgame",
      "endgameOutcome",
      "completedRounds",
    ]) {
      expect(school).toHaveProperty(name);
    }
  });
});
