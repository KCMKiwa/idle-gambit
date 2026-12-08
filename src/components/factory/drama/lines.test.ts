import { describe, expect, it } from "vitest";
import { LEAGUES } from "@/lib/factory";
import { BOSS_LINES, DAILY_GAMBIT, SPECIAL_EDITION, bossLine, frontPage, type BossMoment } from "./lines";
import { mateCounterTarget, mateInOne, puzzleSeedOf, secondsLeft } from "./shared";

const MAIN: BossMoment[] = ["start", "check", "hit", "nearly", "missed", "victory", "defeat", "freed"];

describe("boss lines", () => {
  it("every boss has two or three lines for every main moment, short and distinct", () => {
    for (const league of LEAGUES) {
      const lines = BOSS_LINES[league.boss];
      for (const m of MAIN) {
        expect(lines[m].length, `${league.boss} ${m}`).toBeGreaterThanOrEqual(2);
        expect(lines[m].length).toBeLessThanOrEqual(3);
        expect(new Set(lines[m]).size).toBe(lines[m].length);
        for (const l of lines[m]) expect(l.length).toBeLessThanOrEqual(70);
      }
      expect(lines.finalMove.length).toBeGreaterThan(0);
      expect(lines.finalWrong.length).toBeGreaterThan(0);
    }
  });

  it("bossLine cycles deterministically", () => {
    const [a, b, c] = BOSS_LINES.pete.start;
    expect([0, 1, 2, 3].map((n) => bossLine("pete", "start", n))).toEqual([a, b, c, a]);
    expect(bossLine("pete", "start", -1)).toBe(b);
    expect(bossLine("pete", "start", Number.NaN)).toBe(a);
  });
});

describe("drama helpers", () => {
  it("puzzleSeedOf changes with the variant; mateInOne is deterministic and has a solution", () => {
    expect(puzzleSeedOf(42, 0)).toBe(42);
    expect(puzzleSeedOf(42, 3)).not.toBe(puzzleSeedOf(42, 5));
    const a = mateInOne(99);
    const b = mateInOne(99);
    expect(a.position).toEqual(b.position);
    expect(a.lessonId).toBe("mate1");
    expect(a.solutions.length).toBeGreaterThan(0);
  });

  it("secondsLeft rounds up and never goes below zero", () => {
    expect(secondsLeft(38_001)).toBe(39);
    expect(secondsLeft(0)).toBe(0);
    expect(secondsLeft(-5)).toBe(0);
    expect(secondsLeft(Number.NaN)).toBe(0);
  });
});

describe("mate counter target", () => {
  it("prefers the checkmate counter and falls back to the gold counter", () => {
    expect(mateCounterTarget()).toBe("[data-gold-counter]");
    const el = document.createElement("span");
    el.setAttribute("data-testid", "mates-value");
    document.body.appendChild(el);
    expect(mateCounterTarget()).toBe('[data-testid="mates-value"]');
    el.remove();
  });
});

describe("The Daily Gambit", () => {
  it("has a short headline in capitals and a quote for every boss, and the special edition for the million", () => {
    for (const league of LEAGUES) {
      const page = frontPage(league.boss);
      expect(page.headline, league.boss).toBe(page.headline.toUpperCase());
      expect(page.headline.length).toBeLessThanOrEqual(48);
      expect(page.quote.length).toBeGreaterThan(10);
      expect(page.quote.length).toBeLessThanOrEqual(70);
    }
    expect(frontPage("million")).toBe(SPECIAL_EDITION);
    expect(SPECIAL_EDITION.headline).toBe("ONE MILLION CHECKMATES! THE CROWN CHANGES HANDS");
    expect(DAILY_GAMBIT.pete.headline).toBe("PARK BENCH CARVER TOPPLES PETE");
    const headlines = Object.values(DAILY_GAMBIT).map((p) => p.headline);
    expect(new Set(headlines).size).toBe(headlines.length);
  });
});
