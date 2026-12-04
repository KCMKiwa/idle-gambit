import { describe, expect, it } from "vitest";
import { LESSON_IDS } from "../lessonIds";
import { CROWN_DIVISOR, MATCH_COOLDOWN_MS, RIVALS } from "./constants";
import { nextGoal, tabAlerts } from "./guide";
import { runInsightForElo } from "./math";
import { createInitialState } from "./state";
import type { GameState } from "./types";

const NOW = 1_000_000;

function make(edit: (s: GameState) => void = () => {}): GameState {
  const s = JSON.parse(JSON.stringify(createInitialState(NOW))) as GameState;
  edit(s);
  return s;
}

/** A player past the tutorial steps (pawn learned, a student hired, rook unlocked). */
function pastTutorial(edit: (s: GameState) => void = () => {}): GameState {
  return make((s) => {
    s.lessons.pawn.mastery = 5;
    s.lessons.pawn.students = 1;
    s.stats.studentsHired = 1;
    s.lessons.rook.unlocked = true;
    edit(s);
  });
}

describe("nextGoal", () => {
  it("starts with pawn exercises and counts them", () => {
    expect(nextGoal(make(), NOW)).toMatchObject({ step: "learnPawn", text: expect.stringContaining("(0/5)") });
    const g = nextGoal(make((s) => (s.lessons.pawn.mastery = 3)), NOW);
    expect(g.step).toBe("learnPawn");
    expect(g.text).toContain("(3/5)");
  });

  it("then asks for the first student, then The Rook", () => {
    const hire = nextGoal(make((s) => (s.lessons.pawn.mastery = 5)), NOW);
    expect(hire.step).toBe("firstStudent");
    expect(hire.text).toContain("15 Insight");
    const rook = nextGoal(
      make((s) => {
        s.lessons.pawn.mastery = 5;
        s.stats.studentsHired = 1;
      }),
      NOW,
    );
    expect(rook.step).toBe("unlockRook");
    expect(rook.text).toContain("The Rook");
  });

  it("asks to learn unmastered pool lessons by hand", () => {
    const g = nextGoal(pastTutorial(), NOW);
    expect(g.step).toBe("learnLessons");
    expect(g.text).toContain("The Rook");
    expect(g.text).toContain("Pete the Pawn-Pusher");
  });

  it("asks for the Elo once the lessons are learned", () => {
    const g = nextGoal(pastTutorial((s) => (s.lessons.rook.mastery = 5)), NOW);
    expect(g.step).toBe("reachElo");
    expect(g.text).toContain("600 Elo");
  });

  it("sends the player to the Rivals tab when the match can start", () => {
    const s = pastTutorial((s) => {
      s.lessons.rook.mastery = 5;
      s.runInsight = runInsightForElo(600);
    });
    const g = nextGoal(s, NOW);
    expect(g.step).toBe("playMatch");
    expect(g.text).toBe("Play your match against Pete the Pawn-Pusher in the Rivals tab.");
  });

  it("shows the cooldown after a lost match", () => {
    const s = pastTutorial((s) => {
      s.lessons.rook.mastery = 5;
      s.runInsight = runInsightForElo(600);
      s.matchCooldownUntil = NOW + MATCH_COOLDOWN_MS;
    });
    expect(nextGoal(s, NOW)).toMatchObject({ step: "cooldown", text: expect.stringContaining("30s") });
  });

  it("asks to unlock locked pool lessons when affordable, else to save for them", () => {
    const base = (insight: number) =>
      pastTutorial((s) => {
        s.lessons.rook.mastery = 5;
        s.titles = 1;
        s.bestTitle = 1;
        s.runInsight = runInsightForElo(900);
        s.insight = insight;
      });
    const rich = nextGoal(base(1e6), NOW);
    expect(rich.step).toBe("unlockLesson");
    expect(rich.text).toContain("Unlock The Bishop");
    const poor = nextGoal(base(0), NOW);
    expect(poor.step).toBe("unlockLesson");
    expect(poor.text).toContain("Save 500 Insight");
  });

  it("mentions Promotion when it would give Crowns", () => {
    const s = pastTutorial((s) => {
      for (const id of LESSON_IDS) {
        s.lessons[id].unlocked = true;
        s.lessons[id].mastery = 5;
      }
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = CROWN_DIVISOR * 4;
    });
    const g = nextGoal(s, NOW);
    expect(g.extra).toContain("2 Crowns");
    expect(nextGoal(pastTutorial(), NOW).extra).toBeNull();
  });

  it("ends with a closing line after the World Champion", () => {
    const s = pastTutorial((s) => {
      s.titles = RIVALS.length;
      s.bestTitle = RIVALS.length;
      s.won = true;
    });
    expect(nextGoal(s, NOW).step).toBe("champion");
  });
});

describe("tabAlerts", () => {
  it("is quiet for a fresh save", () => {
    expect(tabAlerts(make(), NOW)).toEqual({ academy: false, upgrades: false, rivals: false, promotion: false });
  });

  it("flags affordable unlocks, upgrades, matches and Promotion", () => {
    const s = pastTutorial((s) => {
      for (const id of LESSON_IDS) s.lessons[id].mastery = 5;
      s.lessons.rook.unlocked = true;
      s.titles = 5;
      s.bestTitle = 5;
      s.insight = 1e12;
      s.runInsight = runInsightForElo(2000);
    });
    expect(tabAlerts(s, NOW)).toEqual({ academy: true, upgrades: true, rivals: false, promotion: true });
    const ready = pastTutorial((s) => {
      s.lessons.rook.mastery = 5;
      s.runInsight = runInsightForElo(600);
    });
    expect(tabAlerts(ready, NOW).rivals).toBe(true);
  });
});
