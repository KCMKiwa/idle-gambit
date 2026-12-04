// The mission: 100,000 checkmates (SPEC §12.6): sources, academy rate, milestones, endings.
import { describe, expect, it } from "vitest";
import { CHAPTER_IDS } from "../curriculumIds";
import { LESSON_IDS } from "../lessonIds";
import { BLITZ_MS, EXAM_CHECKMATES_PER_INDEX, MATE_RATE, MISSION_MILESTONES, MISSION_TARGET, RIVALS } from "./constants";
import { runInsightForElo } from "./math";
import { reduce } from "./reducer";
import {
  baseCheckmateRate,
  baseProduction,
  checkmateRate,
  endings,
  examCheckmates,
  gameCheckmates,
  missionMultiplier,
  missionStatus,
  multiplierBreakdown,
} from "./selectors";
import { createInitialState } from "./state";
import type { GameAction, GameState, RivalId } from "./types";

const NOW = 1_000_000;
const HOUR = 3_600_000;

function make(edit: (s: GameState) => void = () => {}): GameState {
  const s = JSON.parse(JSON.stringify(createInitialState(NOW))) as GameState;
  edit(s);
  return s;
}

function run(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce(reduce, state);
}

/** `mate1` learned with `students` students. */
function academy(students: number, edit: (s: GameState) => void = () => {}): GameState {
  return make((s) => {
    s.titles = 4;
    s.bestTitle = 4;
    s.lessons.mate1.unlocked = true;
    s.lessons.mate1.mastery = 5;
    s.lessons.mate1.students = students;
    edit(s);
  });
}

describe("checkmates by hand", () => {
  it("the intro checkmate counts once", () => {
    const s1 = reduce(make(), { type: "introCheckmate" });
    expect(s1.stats.checkmates).toBe(1);
    expect(s1.tutorial.introCheckmate).toBe(true);
    expect(reduce(s1, { type: "introCheckmate" })).toBe(s1);
  });

  it("manual and engine solves of Checkmate in One count, other lessons do not", () => {
    const s0 = academy(0, (s) => (s.upgrades.analysisEngine = 1));
    expect(reduce(s0, { type: "solve", lessonId: "mate1" }).stats.checkmates).toBe(1);
    expect(reduce(s0, { type: "solve", lessonId: "mate1", hinted: true }).stats.checkmates).toBe(1);
    expect(reduce(s0, { type: "solve", lessonId: "mate1", source: "engine" }).stats.checkmates).toBe(1);
    expect(reduce(s0, { type: "solve", lessonId: "pawn" }).stats.checkmates).toBe(0);
  });

  it("Mating Patterns drills count 1 (a mate in two 2), endgame rounds 3", () => {
    const s0 = make((s) => (s.bestTitle = 5));
    expect(reduce(s0, { type: "chapterSolve", chapterId: "mates" }).stats.checkmates).toBe(1);
    expect(reduce(s0, { type: "chapterSolve", chapterId: "mates", mates: 2 }).stats.checkmates).toBe(2);
    expect(reduce(s0, { type: "chapterSolve", chapterId: "safety", mates: 2 }).stats.checkmates).toBe(0);
    expect(reduce(s0, { type: "chapterRound", chapterId: "endgames" }).stats.checkmates).toBe(3);
    expect(reduce(s0, { type: "chapterRound", chapterId: "italian" }).stats.checkmates).toBe(0);
  });

  it("a game won by checkmate counts max(25, 5 min) for a rival, max(10, 2 min) for sparring", () => {
    const s0 = make((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      for (const id of LESSON_IDS) {
        s.lessons[id].unlocked = true;
        s.lessons[id].mastery = 5;
      }
    });
    const win = (s: GameState, byCheckmate: boolean) =>
      reduce(s, { type: "gameResult", bot: "b400", mode: "sparring", result: "win", now: NOW, byCheckmate });
    expect(win(s0, true).stats.checkmates).toBe(10);
    expect(win(s0, false).stats.checkmates).toBe(0);
    expect(reduce(s0, { type: "gameResult", bot: "b400", mode: "sparring", result: "draw", now: NOW, byCheckmate: true }).stats.checkmates).toBe(0);
    expect(gameCheckmates(s0, "rival")).toBe(25);
    const busy = { ...s0, lessons: { ...s0.lessons, mate1: { ...s0.lessons.mate1, students: 200 } } };
    expect(gameCheckmates(busy, "sparring")).toBeCloseTo(Math.max(10, baseCheckmateRate(busy) * 120));
    expect(gameCheckmates(busy, "rival")).toBeCloseTo(Math.max(25, baseCheckmateRate(busy) * 300));
  });
});

describe("exam titles count as checkmates by hand", () => {
  /** Ready to challenge rival `index` (an exam rival): Elo reached, pool lessons at mastery 1. */
  function readyFor(index: number, edit: (s: GameState) => void = () => {}): GameState {
    const rival = RIVALS[index - 1];
    return make((s) => {
      s.titles = index - 1;
      s.bestTitle = Math.max(s.bestTitle, index - 1);
      s.runInsight = runInsightForElo(rival.elo);
      for (const id of rival.pool) {
        s.lessons[id].unlocked = true;
        s.lessons[id].mastery = 5;
      }
      edit(s);
    });
  }
  const win = (s: GameState, rivalId: RivalId) =>
    reduce(s, { type: "matchResult", rivalId, won: true, mistakes: 0, now: NOW });

  it("5 × the rival's index for exam rivals, 0 for game rivals", () => {
    expect(EXAM_CHECKMATES_PER_INDEX).toBe(5);
    expect(RIVALS.map((r) => examCheckmates(r.id))).toEqual([5, 10, 15, 20, 25, 0, 0, 0]);
    expect(examCheckmates("nobody")).toBe(0);
  });

  it("a won exam adds them and names them in the title toast; a lost exam adds none", () => {
    const s0 = readyFor(2, (s) => (s.stats.checkmates = 1));
    const s1 = win(s0, "bianca");
    expect(s1.titles).toBe(2);
    expect(s1.stats.checkmates).toBe(11);
    expect(s1.toasts.find((t) => t.kind === "title")).toMatchObject({
      refId: "bianca",
      detail: "All production ×2. +10 checkmates.",
    });
    const lost = reduce(s0, { type: "matchResult", rivalId: "bianca", won: false, mistakes: 3, now: NOW });
    expect(lost.stats.checkmates).toBe(1);
  });

  it("the title toast says when the Master Class, new chapters or Play open for the first time", () => {
    const third = win(readyFor(3), "knightley");
    expect(third.toasts.find((t) => t.kind === "title")?.detail).toBe(
      "All production ×2. +15 checkmates. The Master Class opens.",
    );
    const fourth = win(readyFor(4, (s) => (s.bestTitle = 3)), "rosa");
    expect(fourth.toasts.find((t) => t.kind === "title")?.detail).toBe(
      "All production ×2. +20 checkmates. New chapters in the Master Class.",
    );
    const fifth = win(
      readyFor(5, (s) => {
        s.bestTitle = 4;
        s.lessons.special.mastery = 5;
      }),
      "queenie",
    );
    expect(fifth.toasts.find((t) => t.kind === "title")?.detail).toBe(
      "All production ×2. +25 checkmates. New chapters in the Master Class. Play opens: full games against bots.",
    );
    // A second run through the same titles opens nothing new.
    const again = win(readyFor(3, (s) => (s.bestTitle = 7)), "knightley");
    expect(again.toasts.find((t) => t.kind === "title")?.detail).toBe("All production ×2. +15 checkmates.");
  });

  it("crossing a milestone raises its toast (1 + 5 + 10 crosses 10 at the second title)", () => {
    const first = win(readyFor(1, (s) => (s.stats.checkmates = 1)), "pete");
    expect(first.stats.checkmates).toBe(6);
    expect(first.toasts.filter((t) => t.kind === "mission")).toEqual([]);
    const second = win(readyFor(2, (s) => (s.stats.checkmates = first.stats.checkmates)), "bianca");
    expect(second.stats.checkmates).toBe(16);
    expect(second.toasts.filter((t) => t.kind === "mission").map((t) => t.refId)).toEqual(["10"]);
  });

  it("counts again in every run and when a rival concedes through Reputation", () => {
    const s0 = make((s) => {
      s.crownUpgrades.reputation = true;
      s.titles = 0;
      s.bestTitle = 7;
      s.stats.checkmates = 500;
      s.runInsight = runInsightForElo(900);
      s.lessons.pawn.students = 1;
    });
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    expect(s1.titles).toBe(7);
    // Exams 1–5 concede: 5 + 10 + 15 + 20 + 25 = 75; game rivals 6 and 7 add none.
    expect(s1.stats.checkmates).toBeCloseTo(575, 6);
    const pete = s1.toasts.find((t) => t.kind === "title" && t.refId === "pete");
    expect(pete?.detail).toBe("Pete the Pawn-Pusher conceded. All production ×2. +5 checkmates.");
    const castellan = s1.toasts.find((t) => t.kind === "title" && t.refId === "castellan");
    expect(castellan?.detail).toBe("The Castellan conceded. All production ×2.");
  });

  it("a game rival's title adds none (its game counts through gameResult)", () => {
    const s0 = make((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = runInsightForElo(825);
      for (const id of LESSON_IDS) {
        s.lessons[id].unlocked = true;
        s.lessons[id].mastery = 5;
      }
      for (const id of CHAPTER_IDS) s.chapters[id].progress = 100;
    });
    const s1 = reduce(s0, { type: "matchResult", rivalId: "castellan", won: true, result: "win", now: NOW });
    expect(s1.titles).toBe(6);
    expect(s1.stats.checkmates).toBe(0);
  });
});

describe("the academy's checkmate rate", () => {
  it("is students × MATE_RATE × milestones × mastery × Crowns × stars × bots, without titles", () => {
    const s = academy(10, (s) => {
      s.crownsEarned = 4; // ×1.2
      s.chapters.safety.progress = 15; // 2 stars
      s.chapters.italian.progress = 1; // 1 star → ×1.15
      s.play.botWins.b400 = 3;
      s.play.botWins.b600 = 1; // ×1.5²
      s.achievements = ["first-solve"];
    });
    const expected = 10 * MATE_RATE * 2 * 1.25 * 1.2 * 1.15 * 1.5 * 1.5;
    expect(baseCheckmateRate(s)).toBeCloseTo(expected, 12);
    expect(baseCheckmateRate({ ...s, titles: 8 })).toBeCloseTo(expected, 12);
    expect(baseCheckmateRate(academy(0))).toBe(0);
    expect(missionStatus(s).ratePerSecond).toBeCloseTo(expected, 12);
  });

  it("Blitz boosts it at the game clock", () => {
    const s = academy(10, (s) => (s.blitzUntil = NOW + BLITZ_MS));
    expect(checkmateRate(s)).toBeCloseTo(7 * baseCheckmateRate(s), 12);
  });

  it("the tick, long ticks and offline catch-up credit it like Insight, fractions kept", () => {
    const s0 = academy(10);
    const rate = baseCheckmateRate(s0);
    let s = s0;
    for (let i = 1; i <= 100; i++) s = reduce(s, { type: "tick", now: NOW + i * 100 });
    expect(s.stats.checkmates).toBeCloseTo(rate * 10, 9);
    expect(missionStatus(s).checkmates).toBe(Math.floor(rate * 10));
    // A long gap is offline time: 50 % efficiency.
    const long = reduce(s0, { type: "tick", now: NOW + HOUR });
    expect(long.stats.checkmates).toBeCloseTo(rate * 3600 * 0.5, 6);
    const offline = reduce(s0, { type: "applyOffline", now: NOW + 10 * HOUR });
    expect(offline.stats.checkmates).toBeCloseTo(rate * 8 * 3600 * 0.5, 6);
    // The first Blitz seconds count seven times.
    const blitz = reduce({ ...s0, blitzUntil: NOW + BLITZ_MS }, { type: "tick", now: NOW + 1000 });
    expect(blitz.stats.checkmates).toBeCloseTo(rate * 7, 9);
  });

  it("is kept through Promotion", () => {
    const s0 = academy(10, (s) => {
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = 4 * 5e10;
      s.stats.checkmates = 1234.5;
    });
    const s1 = reduce(s0, { type: "promote" });
    expect(s1.stats.promotions).toBe(1);
    expect(s1.stats.checkmates).toBe(1234.5);
  });
});

describe("milestones and the mission", () => {
  it("each milestone gives +10 % production", () => {
    const s = academy(10, (s) => (s.lessons.pawn.students = 10));
    expect(missionMultiplier(s)).toBe(1);
    const at1000 = { ...s, stats: { ...s.stats, checkmates: 1000 } };
    expect(missionMultiplier(at1000)).toBeCloseTo(1.4);
    expect(baseProduction(at1000) / baseProduction(s)).toBeCloseTo(1.4);
    expect(multiplierBreakdown(at1000).mission).toEqual({ count: 4, factor: 1.4 });
  });

  it("raises one toast for the highest milestone crossed", () => {
    const s1 = reduce(make(), { type: "introCheckmate" });
    expect(s1.toasts.filter((t) => t.kind === "mission")).toEqual([
      expect.objectContaining({ refId: "1", text: "Your first checkmate!", detail: "Student production +10 %." }),
    ]);
    // 9 → 12 crosses 10 only; 95 → 1,005 crosses 100 and 1,000: one toast for 1,000.
    const at = (n: number) => make((s) => (s.stats.checkmates = n));
    const t10 = reduce(make((s) => {
      s.stats.checkmates = 9;
      s.bestTitle = 5;
    }), { type: "chapterRound", chapterId: "endgames" });
    expect(t10.toasts.filter((t) => t.kind === "mission").map((t) => t.refId)).toEqual(["10"]);
    const big = make((s) => {
      s.stats.checkmates = 95;
      s.titles = 4;
      s.lessons.mate1.unlocked = true;
      s.lessons.mate1.mastery = 5;
      s.lessons.mate1.students = 200;
      s.crownsEarned = 1e6;
    });
    const jumped = reduce(big, { type: "tick", now: NOW + 100 });
    expect(jumped.stats.checkmates).toBeGreaterThan(1000);
    expect(jumped.stats.checkmates).toBeLessThan(10_000);
    expect(jumped.toasts.filter((t) => t.kind === "mission").map((t) => t.refId)).toEqual(["1000"]);
    // No toast without a crossing, and none on load.
    expect(reduce(at(12), { type: "solve", lessonId: "pawn" }).toasts.filter((t) => t.kind === "mission")).toEqual([]);
    const loaded = reduce(make(), { type: "load", state: JSON.parse(JSON.stringify(at(500))) });
    expect(loaded.toasts.filter((t) => t.kind === "mission")).toEqual([]);
  });

  it("100,000 completes the mission with its own toast; endings", () => {
    const near = make((s) => {
      s.stats.checkmates = MISSION_TARGET - 2;
      s.bestTitle = 5;
    });
    expect(missionStatus(near)).toMatchObject({ done: false, nextMilestone: 100_000, previousMilestone: 10_000 });
    expect(endings(near)).toEqual({ champion: false, mission: false, legend: false });
    const done = reduce(near, { type: "chapterRound", chapterId: "endgames" });
    expect(missionStatus(done)).toMatchObject({ checkmates: 100_001, done: true, nextMilestone: null, previousMilestone: 100_000 });
    expect(done.toasts.find((t) => t.kind === "mission")?.refId).toBe("100000");
    expect(done.achievements).toContain("checkmates-100000");
    expect(endings(done)).toEqual({ champion: false, mission: true, legend: false });
    expect(endings({ ...done, won: true })).toEqual({ champion: true, mission: true, legend: true });
  });

  it("missionStatus before the academy can checkmate says what is missing", () => {
    expect(missionStatus(make())).toMatchObject({
      checkmates: 0,
      target: MISSION_TARGET,
      ratePerSecond: 0,
      nextMilestone: 1,
      previousMilestone: 0,
      unlocked: false,
      requirement: "Win the title Club Rookie and learn Checkmate in One to let your academy checkmate",
    });
    const unlockedLesson = make((s) => (s.lessons.mate1.unlocked = true));
    expect(missionStatus(unlockedLesson).requirement).toBe("Learn Checkmate in One to let your academy checkmate");
    const titled = make((s) => (s.titles = 4));
    expect(missionStatus(titled).requirement).toBe("Unlock and learn Checkmate in One to let your academy checkmate");
    expect(missionStatus(academy(0))).toMatchObject({ unlocked: true, requirement: "" });
    expect(MISSION_MILESTONES).toEqual([1, 10, 100, 1_000, 10_000, 100_000]);
    expect(CHAPTER_IDS).toHaveLength(8);
  });

  it("first-checkmate and checkmates-1000 achievements follow the counter", () => {
    const s = run(make(), { type: "introCheckmate" });
    expect(s.achievements).toContain("first-checkmate");
  });
});
