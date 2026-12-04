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

  it("names the Elo first and the lessons second when both are missing", () => {
    const g = nextGoal(pastTutorial(), NOW);
    expect(g.step).toBe("reachElo");
    expect(g.text).toBe("Reach 450 Elo (50 to go) and learn The Rook by hand to face Pete the Pawn-Pusher.");
    expect(g.rivalSteps).toEqual(["Reach 450 Elo (50 to go)", "Learn The Rook by hand (5 solves each)"]);
  });

  it("agrees with the Rivals row for Professor Zugzwang (Elo, unmastered and locked lessons, chapter stars)", () => {
    const s = pastTutorial((s) => {
      for (const id of LESSON_IDS) {
        s.lessons[id].unlocked = id !== "fork";
        s.lessons[id].mastery = ["values", "mate1", "special", "fork"].includes(id) ? 0 : 5;
      }
      s.titles = 6;
      s.bestTitle = 6;
      s.runInsight = runInsightForElo(846);
      for (const id of ["safety", "tactics", "mates", "italian", "e4e5", "qgd"] as const) s.chapters[id].progress = 5;
      s.chapters.principles.progress = 2;
    });
    const g = nextGoal(s, NOW, (id) => (id === "principles" ? "Opening Principles" : id));
    expect(g.step).toBe("reachElo");
    expect(g.text).toBe(
      "Reach 900 Elo (54 to go), learn Piece Values, Checkmate in One and Special Moves by hand, unlock Forks and earn a star in Opening Principles to face Professor Zugzwang.",
    );
    expect(g.rivalSteps).toEqual([
      "Reach 900 Elo (54 to go)",
      "Learn Piece Values, Checkmate in One and Special Moves by hand (5 solves each)",
      "Unlock Forks in the Academy, then learn it by hand",
      "Earn a star in Opening Principles (2/5 drills) in the Master Class",
    ]);
  });

  it("asks to learn the lessons by hand once the Elo is reached", () => {
    const g = nextGoal(pastTutorial((s) => (s.runInsight = runInsightForElo(450))), NOW);
    expect(g.step).toBe("learnLessons");
    expect(g.text).toBe("Learn The Rook by hand (5 solves each) to face Pete the Pawn-Pusher.");
    expect(g.rivalSteps).toEqual(["Learn The Rook by hand (5 solves each)"]);
  });

  it("asks for the Elo once the lessons are learned", () => {
    const g = nextGoal(pastTutorial((s) => (s.lessons.rook.mastery = 5)), NOW);
    expect(g.step).toBe("reachElo");
    expect(g.text).toContain("450 Elo");
  });

  it("sends the player to the Rivals tab when the match can start", () => {
    const s = pastTutorial((s) => {
      s.lessons.rook.mastery = 5;
      s.runInsight = runInsightForElo(450);
    });
    const g = nextGoal(s, NOW);
    expect(g.step).toBe("playMatch");
    expect(g.text).toBe("Play your match against Pete the Pawn-Pusher in the Rivals tab.");
    expect(g.rivalSteps).toEqual([]);
  });

  it("shows the cooldown after a lost match", () => {
    const s = pastTutorial((s) => {
      s.lessons.rook.mastery = 5;
      s.runInsight = runInsightForElo(450);
      s.matchCooldownUntil = NOW + MATCH_COOLDOWN_MS;
    });
    expect(nextGoal(s, NOW)).toMatchObject({
      step: "cooldown",
      text: expect.stringContaining("30s"),
      rivalSteps: ["Rematch in 30s"],
    });
  });

  it("asks to unlock locked pool lessons when affordable, else to save for them", () => {
    const base = (insight: number) =>
      pastTutorial((s) => {
        s.lessons.rook.mastery = 5;
        s.titles = 1;
        s.bestTitle = 1;
        s.runInsight = runInsightForElo(525);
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

  it("ends with a closing line after the Club Champion", () => {
    const s = pastTutorial((s) => {
      s.titles = RIVALS.length;
      s.bestTitle = RIVALS.length;
      s.won = true;
    });
    expect(nextGoal(s, NOW)).toMatchObject({ step: "mission", text: expect.stringContaining("You are the Club Champion.") });
    const legend = { ...s, stats: { ...s.stats, checkmates: 100_000 } };
    expect(nextGoal(legend, NOW)).toMatchObject({ step: "champion", mission: null, text: expect.stringContaining("Chess Legend") });
  });

  it("asks for a missing chapter star once Elo and lessons are there", () => {
    const s = pastTutorial((s) => {
      for (const id of LESSON_IDS) {
        s.lessons[id].unlocked = true;
        s.lessons[id].mastery = 5;
      }
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = runInsightForElo(825);
      s.chapters.safety.progress = 5;
      s.chapters.tactics.progress = 5;
      s.chapters.mates.progress = 3;
    });
    const g = nextGoal(s, NOW, (id) => (id === "mates" ? "Mating Patterns" : id));
    expect(g.step).toBe("earnStar");
    expect(g.text).toBe("Earn a star in Mating Patterns (3/5 drills) in the Master Class to face The Castellan.");
    expect(g.rivalSteps).toEqual(["Earn a star in Mating Patterns (3/5 drills) in the Master Class"]);
    // Ready: sparring first (no game played yet), then the challenge.
    const ready = { ...s, chapters: { ...s.chapters, mates: { progress: 5, streak: 0, best: 0 } } };
    expect(nextGoal(ready, NOW)).toMatchObject({ step: "spar", text: expect.stringContaining("sparring game in Play") });
    const played = { ...ready, stats: { ...ready.stats, gamesPlayed: 1 } };
    expect(nextGoal(played, NOW)).toMatchObject({
      step: "playMatch",
      text: "Challenge The Castellan to a full game in the Rivals tab.",
    });
    const final = { ...played, titles: 7, bestTitle: 7, runInsight: runInsightForElo(1000) };
    for (const id of ["principles", "italian", "e4e5", "qgd", "endgames"] as const) final.chapters = { ...final.chapters, [id]: { progress: 30, streak: 0, best: 0 } };
    expect(nextGoal(final, NOW).text).toBe("Beat The Club Champion in a full game in the Rivals tab.");
  });

  it("keeps the mission in one line", () => {
    expect(nextGoal(pastTutorial(), NOW).mission).toBe(
      "Win the title Club Rookie and learn Checkmate in One to let your academy checkmate.",
    );
    const learn = pastTutorial((s) => (s.lessons.mate1.unlocked = true));
    expect(nextGoal(learn, NOW).mission).toBe("Learn Checkmate in One so your academy can start checkmating.");
    const hire = pastTutorial((s) => {
      s.lessons.mate1.unlocked = true;
      s.lessons.mate1.mastery = 5;
    });
    expect(nextGoal(hire, NOW).mission).toContain("Hire Checkmate in One students");
    const working = { ...hire, lessons: { ...hire.lessons, mate1: { ...hire.lessons.mate1, students: 3 } } };
    working.stats = { ...working.stats, checkmates: 1234.5 };
    expect(nextGoal(working, NOW).mission).toBe("Your academy still needs 98,766 checkmates.");
  });
});

describe("tabAlerts", () => {
  it("is quiet for a fresh save", () => {
    expect(tabAlerts(make(), NOW)).toEqual({
      academy: false,
      upgrades: false,
      rivals: false,
      promotion: false,
      masterClass: false,
      play: false,
    });
  });

  it("flags affordable unlocks, upgrades, matches and Promotion", () => {
    const s = pastTutorial((s) => {
      for (const id of LESSON_IDS) s.lessons[id].mastery = 5;
      s.lessons.rook.unlocked = true;
      s.titles = 5;
      s.bestTitle = 5;
      s.insight = 1e12;
      s.runInsight = runInsightForElo(800);
    });
    expect(tabAlerts(s, NOW)).toEqual({
      academy: true,
      upgrades: true,
      rivals: false,
      promotion: true,
      masterClass: true,
      play: true,
    });
    const ready = pastTutorial((s) => {
      s.lessons.rook.mastery = 5;
      s.runInsight = runInsightForElo(450);
    });
    expect(tabAlerts(ready, NOW).rivals).toBe(true);
  });
});
