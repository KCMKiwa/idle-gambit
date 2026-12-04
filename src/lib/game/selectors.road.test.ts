// Version 2 ("Road to 1000", SPEC §12) selectors: Elo cap, match checklist, Head Coach plan,
// Master Class, Play, tutorial, Road.
import { describe, expect, it } from "vitest";
import { CHAPTER_IDS } from "../curriculumIds";
import { LESSON_IDS } from "../lessonIds";
import { GAME_REWARD_FLOOR_SOLVES_PER_MINUTE, MATCH_COOLDOWN_MS, SPARRING_REWARD_COOLDOWN_MS, TUTORIAL_STEPS } from "./constants";
import { runInsightForElo } from "./math";
import {
  availableBots,
  baseProduction,
  botRows,
  canStartMatch,
  chapterReward,
  chapterStatus,
  coachChoice,
  coachPlan,
  elo,
  eloCap,
  eloProgress,
  eloUncapped,
  gameReward,
  highestUnlockedLesson,
  learningMode,
  manualReward,
  matchStatus,
  rivalRequirements,
  roadStages,
  sparringStatus,
  tutorialProgress,
} from "./selectors";
import { createInitialState } from "./state";
import type { GameState } from "./types";

const NOW = 1_000_000;

function make(edit: (s: GameState) => void = () => {}): GameState {
  const s = JSON.parse(JSON.stringify(createInitialState(NOW))) as GameState;
  edit(s);
  return s;
}

function allLessons(s: GameState, mastery = 5) {
  for (const id of LESSON_IDS) {
    s.lessons[id].unlocked = true;
    s.lessons[id].mastery = mastery;
  }
}

describe("Elo cap (SPEC §12.1)", () => {
  it("holds the shown Elo at the next unbeaten rival", () => {
    const s = make((s) => (s.runInsight = runInsightForElo(700)));
    expect(eloUncapped(s)).toBe(700);
    expect(elo(s)).toBe(450);
    expect(eloCap(s)).toMatchObject({ active: true, cap: 450, uncapped: 700 });
    expect(eloCap(s).rival?.id).toBe("pete");
    expect(eloProgress(s)).toMatchObject({ elo: 450, fraction: 1, insightToNext: 0 });
  });

  it("is not active below the rival's Elo and gone after the final rival", () => {
    const below = make((s) => (s.runInsight = runInsightForElo(440)));
    expect(eloCap(below)).toMatchObject({ active: false, cap: 450 });
    expect(elo(below)).toBe(440);
    const done = make((s) => {
      s.titles = 8;
      s.runInsight = runInsightForElo(1100);
    });
    expect(elo(done)).toBe(1100);
    expect(eloCap(done)).toMatchObject({ active: false, rival: null, cap: null });
  });

  it("does not block the match: availability uses the uncapped Elo", () => {
    const s = make((s) => {
      s.runInsight = runInsightForElo(900);
      s.lessons.rook.unlocked = true;
      s.lessons.pawn.mastery = 5;
      s.lessons.rook.mastery = 5;
    });
    expect(matchStatus(s, NOW)).toMatchObject({ canStart: true, eloShort: 0, elo: 450 });
  });
});

describe("rivalRequirements and canStartMatch", () => {
  it("lists Elo and lessons for an exam rival, with hints until met", () => {
    const items = rivalRequirements(make(), "pete");
    expect(items.map((i) => [i.id, i.met])).toEqual([
      ["elo", false],
      ["lesson:pawn", false],
      ["lesson:rook", false],
    ]);
    expect(items[0]).toMatchObject({ kind: "elo", label: "Reach 450 Elo", hint: expect.stringContaining("50 Elo to go") });
    expect(items[1].hint).toBe("Solve The Pawn by hand (0/5)");
    expect(items[2].hint).toContain("Unlock The Rook in the Academy (60 Insight)");
    const bishop = rivalRequirements(make(), "bianca").find((i) => i.id === "lesson:bishop")!;
    expect(bishop.hint).toBe("Unlocks with the title Beginner");
  });

  it("adds chapter stars for game rivals (cumulative) and names them through the namer", () => {
    const s = make((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = runInsightForElo(825);
      allLessons(s);
      s.chapters.safety.progress = 5;
      s.chapters.tactics.progress = 4;
    });
    const items = rivalRequirements(s, "castellan", (id) => id.toUpperCase());
    expect(items.map((i) => i.id)).toEqual([
      "elo",
      ...LESSON_IDS.slice(0, 12).map((id) => `lesson:${id}`),
      "chapter:safety",
      "chapter:tactics",
      "chapter:mates",
    ]);
    const tactics = items.find((i) => i.id === "chapter:tactics")!;
    expect(tactics).toMatchObject({ kind: "chapter", chapterId: "tactics", label: "TACTICS: one star", met: false });
    expect(tactics.hint).toBe("Practise TACTICS in the Master Class (4/5 drills)");
    expect(items.find((i) => i.id === "chapter:safety")!.met).toBe(true);
    expect(canStartMatch(s, "castellan", NOW)).toBe(false);
    expect(matchStatus(s, NOW).blocks).toEqual(["chapters"]);
    expect(matchStatus(s, NOW).missingChapters).toEqual(["tactics", "mates"]);

    s.chapters.tactics.progress = 5;
    s.chapters.mates.progress = 5;
    expect(canStartMatch(s, "castellan", NOW)).toBe(true);
    expect(canStartMatch(s, "zug", NOW)).toBe(false); // not the next rival
    expect(canStartMatch({ ...s, matchCooldownUntil: NOW + MATCH_COOLDOWN_MS }, "castellan", NOW)).toBe(false);
    expect(rivalRequirements(s, "champion").filter((i) => i.kind === "chapter")).toHaveLength(8);
  });

  it("a locked chapter says which title opens it", () => {
    const s = make((s) => (s.bestTitle = 3));
    const mates = rivalRequirements(s, "castellan").find((i) => i.id === "chapter:mates")!;
    expect(mates.hint).toBe("Opens with the title Club Rookie");
  });
});

describe("Head Coach plan (SPEC §12.2)", () => {
  function coached(edit: (s: GameState) => void = () => {}) {
    return make((s) => {
      s.titles = 2;
      for (const id of ["pawn", "rook"] as const) {
        s.lessons[id].unlocked = true;
        s.lessons[id].mastery = 5;
        s.lessons[id].coach = true;
        s.lessons[id].coachEnabled = true;
      }
      edit(s);
    });
  }

  it("picks the shortest payback time and counts a milestone the student reaches", () => {
    // Per student (mastery 1, two titles): pawn 0.2 · 1.25 · 4 = 1 /s, rook 5 /s.
    // Pawn: 17.25 / 1 s, rook: 100 / 5 = 20 s.
    expect(coachChoice(coached((s) => (s.lessons.pawn.students = 1)))?.lessonId).toBe("pawn");
    // 9 pawns: the 10th doubles all ten → gain 11 · 1 → payback ≈ 4.8 s (rook: 115 / 5 = 23 s).
    const nine = coached((s) => {
      s.lessons.pawn.students = 9;
      s.lessons.rook.students = 1;
    });
    expect(coachChoice(nine)?.lessonId).toBe("pawn");
    expect(coachChoice(nine)!.gain).toBeCloseTo(10 * 2 - 9);
    // 8 pawns: 45.9 / 1 ≈ 46 s vs rook 23 s.
    const eight = coached((s) => {
      s.lessons.pawn.students = 8;
      s.lessons.rook.students = 1;
    });
    expect(coachChoice(eight)?.lessonId).toBe("rook");
  });

  it("while nothing produces: the cheapest affordable candidate, else the cheapest to save for", () => {
    expect(coachChoice(coached((s) => (s.insight = 200)))?.lessonId).toBe("pawn");
    const plan = coachPlan(coached((s) => (s.insight = 5)))!;
    expect(plan).toEqual({ lessonId: "pawn", cost: 15, missing: 10, etaSeconds: null });
  });

  it("reports what the coaches save for and when", () => {
    const s = coached((s) => {
      s.lessons.pawn.students = 8;
      s.lessons.rook.students = 1;
      s.insight = 15;
    });
    const plan = coachPlan(s)!;
    expect(plan.lessonId).toBe("rook");
    expect(plan.cost).toBeCloseTo(115);
    expect(plan.missing).toBeCloseTo(100);
    expect(plan.etaSeconds).toBeCloseTo(100 / baseProduction(s));
    expect(coachPlan({ ...s, insight: 1e6 })!.etaSeconds).toBe(0);
    expect(coachPlan(make())).toBeNull();
    // A paused coach is no candidate.
    const paused = coached((s) => (s.lessons.pawn.coachEnabled = false));
    expect(coachChoice(paused)?.lessonId).toBe("rook");
  });
});

describe("Master Class (SPEC §12.3)", () => {
  it("opens chapters by the best title ever won, so they stay open after Promotion", () => {
    expect(chapterStatus(make(), "safety")).toMatchObject({ unlocked: false, requirement: "Requires Hobby Player", stars: 0, nextStarAt: 5 });
    const s = make((s) => {
      s.titles = 0;
      s.bestTitle = 4;
    });
    expect(chapterStatus(s, "safety").unlocked).toBe(true);
    expect(chapterStatus(s, "mates").unlocked).toBe(true);
    expect(chapterStatus(s, "italian")).toMatchObject({ unlocked: false, requiresTitle: 5, kind: "line" });
  });

  it("gives stars at 5 / 15 / 30 drills and 1 / 2 / 3 clean rounds", () => {
    const at = (id: (typeof CHAPTER_IDS)[number], progress: number) =>
      chapterStatus(make((s) => (s.chapters[id].progress = progress)), id);
    expect([4, 5, 14, 15, 29, 30, 99].map((p) => at("safety", p).stars)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect(at("safety", 15).nextStarAt).toBe(30);
    expect(at("safety", 30).nextStarAt).toBeNull();
    expect([0, 1, 2, 3].map((p) => at("qgd", p).stars)).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((p) => at("endgames", p).stars)).toEqual([0, 1, 2, 3]);
  });

  it("pays twice the manual reward of the highest unlocked lesson; a hint halves it; a round pays ten", () => {
    const s = make((s) => {
      s.lessons.rook.unlocked = true;
      s.lessons.bishop.unlocked = true;
      s.combo = 10;
    });
    expect(highestUnlockedLesson(s)).toBe("bishop");
    expect(chapterReward(s)).toBeCloseTo(2 * manualReward(s, "bishop"));
    expect(chapterReward(s, { grade: 2 })).toBeCloseTo(2 * manualReward(s, "bishop", { grade: 2 }));
    expect(chapterReward(s, { hinted: true })).toBeCloseTo(chapterReward(s) / 2);
    expect(chapterReward(s, { round: true })).toBeCloseTo(10 * chapterReward(s));
  });
});

describe("Play (SPEC §12.4)", () => {
  function sparring(edit: (s: GameState) => void = () => {}) {
    return make((s) => {
      s.bestTitle = 5;
      s.titles = 5;
      allLessons(s);
      edit(s);
    });
  }

  it("opens at title 5 (any run) with Special Moves at mastery 1", () => {
    expect(sparringStatus(make())).toMatchObject({ unlocked: false, missing: ["Win the title Club Player", "Reach mastery 1 in Special Moves"] });
    expect(availableBots(make())).toEqual([]);
    const noSpecial = sparring((s) => (s.lessons.special.mastery = 0));
    expect(sparringStatus(noSpecial).missing).toEqual(["Reach mastery 1 in Special Moves"]);
    expect(sparringStatus(sparring((s) => (s.titles = 0))).unlocked).toBe(true);
  });

  it("offers b400 and b600 first, then each rival's bot once that rival was reached", () => {
    expect(availableBots(sparring())).toEqual(["b400", "b600", "b800"]);
    expect(availableBots(sparring((s) => (s.bestTitle = 7)))).toEqual(["b400", "b600", "b800", "b900", "b1000"]);
    const rows = botRows(sparring(), NOW);
    expect(rows.map((r) => [r.bot, r.available, r.rivalId])).toEqual([
      ["b400", true, null],
      ["b600", true, null],
      ["b800", true, "castellan"],
      ["b900", false, "zug"],
      ["b1000", false, "champion"],
    ]);
    expect(rows[3].requirement).toBe("Reach Professor Zugzwang first");
  });

  it("pays minutes of un-boosted production with a floor; the sparring win reward waits 10 minutes per bot", () => {
    const s = sparring((s) => {
      s.lessons.fork.students = 50;
      s.blitzUntil = NOW + 10_000;
      s.lastSeen = NOW;
    });
    const perMinute = baseProduction(s) * 60;
    expect(gameReward(s, { bot: "b800", mode: "rival", result: "win", now: NOW })).toMatchObject({ kind: "rivalWin", minutes: 10 });
    expect(gameReward(s, { bot: "b800", mode: "rival", result: "win", now: NOW }).amount).toBeCloseTo(10 * perMinute);
    expect(gameReward(s, { bot: "b400", mode: "sparring", result: "win", now: NOW }).amount).toBeCloseTo(5 * perMinute);
    expect(gameReward(s, { bot: "b400", mode: "sparring", result: "draw", now: NOW }).amount).toBeCloseTo(perMinute);
    const recent = { ...s, play: { ...s.play, sparringRewardAt: { ...s.play.sparringRewardAt, b400: NOW - 60_000 } } };
    expect(gameReward(recent, { bot: "b400", mode: "sparring", result: "win", now: NOW }).kind).toBe("other");
    expect(gameReward(recent, { bot: "b600", mode: "sparring", result: "win", now: NOW }).kind).toBe("sparringWin");
    expect(gameReward(recent, { bot: "b400", mode: "sparring", result: "win", now: NOW - 60_000 + SPARRING_REWARD_COOLDOWN_MS }).kind).toBe("sparringWin");
    expect(botRows(recent, NOW)[0].rewardCooldownMs).toBe(SPARRING_REWARD_COOLDOWN_MS - 60_000);
    // Floor while nothing produces: 5 plain manual rewards of the highest lesson per minute.
    const idle = sparring();
    const floor = gameReward(idle, { bot: "b400", mode: "sparring", result: "loss", now: NOW });
    expect(floor.amount).toBeGreaterThan(0);
    expect(floor.amount).toBeCloseTo(GAME_REWARD_FLOOR_SOLVES_PER_MINUTE * manualReward({ ...idle, combo: 0 }, "fork"));
  });
});

describe("tutorial (SPEC §12.5)", () => {
  it("derives the current step from the game", () => {
    const steps = (edit: (s: GameState) => void) => tutorialProgress(make(edit)).step;
    expect(tutorialProgress(make())).toEqual({ step: "lessonCard", index: 0, total: TUTORIAL_STEPS.length, done: false });
    expect(steps((s) => (s.introSeen = ["pawn"]))).toBe("selectPiece");
    expect(steps((s) => (s.tutorial.step = 2))).toBe("moveToStar");
    expect(steps((s) => {
      s.stats.manualSolves = 1;
      s.lessons.pawn.mastery = 1;
    })).toBe("solveMore");
    expect(steps((s) => (s.lessons.pawn.mastery = 5))).toBe("hireStudent");
    expect(steps((s) => {
      s.lessons.pawn.mastery = 5;
      s.stats.studentsHired = 1;
    })).toBe("unlockRook");
    expect(steps((s) => {
      s.lessons.pawn.mastery = 5;
      s.stats.studentsHired = 1;
      s.lessons.rook.unlocked = true;
    })).toBe("eloExplained");
    expect(steps((s) => {
      s.lessons.pawn.mastery = 5;
      s.stats.studentsHired = 1;
      s.lessons.rook.unlocked = true;
      s.runInsight = runInsightForElo(450);
    })).toBe("challengeRival");
    expect(steps((s) => (s.bestTitle = 1))).toBe("finished");
    expect(tutorialProgress(make((s) => (s.tutorial.done = true)))).toMatchObject({ step: null, done: true });
  });

  it("learning mode: movement lessons while their mastery level is 0", () => {
    expect(learningMode(make(), "pawn")).toBe(true);
    expect(learningMode(make((s) => (s.lessons.pawn.mastery = 4)), "pawn")).toBe(true);
    expect(learningMode(make((s) => (s.lessons.pawn.mastery = 5)), "pawn")).toBe(false);
    expect(learningMode(make(), "king")).toBe(true);
    expect(learningMode(make(), "capture")).toBe(false);
  });
});

describe("roadStages", () => {
  it("lists the eight stages with what they teach, their status and checklist", () => {
    const stages = roadStages(make((s) => (s.titles = 5)));
    expect(stages).toHaveLength(8);
    expect(stages.map((st) => st.status)).toEqual(["done", "done", "done", "done", "done", "current", "locked", "locked"]);
    expect(stages[0]).toMatchObject({ rivalId: "pete", elo: 450, title: "Beginner", kind: "exam", teaches: ["The Pawn", "The Rook"], chapters: [] });
    expect(stages[5]).toMatchObject({ kind: "game", teaches: ["Special Moves"], chapters: ["safety", "tactics", "mates"] });
    expect(stages[6].chapters).toEqual(["principles", "italian", "e4e5", "qgd"]);
    expect(stages[7]).toMatchObject({ name: "The Club Champion", elo: 1000, chapters: ["endgames"], teaches: [] });
    expect(stages[5].requirements[0].id).toBe("elo");
  });
});
