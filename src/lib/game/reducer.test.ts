import { describe, expect, it } from "vitest";
import { CHAPTER_IDS } from "../curriculumIds";
import { LESSON_IDS } from "../lessonIds";
import { ACHIEVEMENTS } from "./achievements";
import {
  BLITZ_MS,
  BLITZ_MULTIPLIER,
  GOLDEN_LUMP_SECONDS,
  LIVE_TICK_MAX_MS,
  MATCH_COOLDOWN_MS,
  MAX_TOASTS,
} from "./constants";
import { bulkCost, runInsightForElo } from "./math";
import { reduce } from "./reducer";
import {
  baseProduction,
  blitzActive,
  coachCost,
  comboMultiplier,
  goldenLumpAmount,
  manualReward,
  matchStatus,
  missionMultiplier,
  totalProduction,
} from "./selectors";
import { createInitialState } from "./state";
import type { GameAction, GameState } from "./types";

const NOW = 1_000_000;
const HOUR = 3_600_000;

function make(edit: (s: GameState) => void = () => {}): GameState {
  const s = JSON.parse(JSON.stringify(createInitialState(NOW))) as GameState;
  edit(s);
  return s;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

function run(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce(reduce, state);
}

/** State that can play rival `index`: title index−1, Elo reached, all lessons mastered, every chapter starred. */
function readyFor(index: number): GameState {
  const elos = [450, 525, 600, 675, 750, 825, 900, 1000];
  return make((s) => {
    s.titles = index - 1;
    s.bestTitle = index - 1;
    s.runInsight = runInsightForElo(elos[index - 1]);
    for (const id of LESSON_IDS) {
      s.lessons[id].unlocked = true;
      s.lessons[id].mastery = 5;
    }
    for (const id of CHAPTER_IDS) s.chapters[id].progress = 30;
  });
}

describe("initial state", () => {
  it("starts with only the pawn lesson, nothing owned", () => {
    const s = createInitialState(NOW);
    expect(s.lastSeen).toBe(NOW);
    expect(s.lessons.pawn.unlocked).toBe(true);
    expect(LESSON_IDS.filter((id) => s.lessons[id].unlocked)).toEqual(["pawn"]);
    expect(s.insight).toBe(0);
    expect(s.won).toBe(false);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe("solve and mistake", () => {
  it("a manual solve pays, raises combo and mastery, counts as a manual solve", () => {
    const s0 = make();
    const s1 = reduce(s0, { type: "solve", lessonId: "pawn" });
    expect(s1.insight).toBeCloseTo(1);
    expect(s1.runInsight).toBeCloseTo(1);
    expect(s1.stats.totalInsight).toBeCloseTo(1);
    expect(s1.combo).toBe(1);
    expect(s1.lessons.pawn.mastery).toBe(1);
    expect(s1.stats.manualSolves).toBe(1);
    expect(s1.stats.bestCombo).toBe(1);
    const s2 = reduce(s1, { type: "solve", lessonId: "pawn", source: "manual" });
    expect(s2.insight - s1.insight).toBeCloseTo(1.1 * 1.01); // combo ×1.1, first-solve achievement +1 %
  });

  it("a hinted solve pays half and keeps the combo", () => {
    const s0 = make((s) => (s.combo = 4));
    const expected = manualReward(s0, "pawn") / 2;
    const s1 = reduce(s0, { type: "solve", lessonId: "pawn", hinted: true });
    expect(s1.insight).toBeCloseTo(expected);
    expect(s1.combo).toBe(4);
    expect(s1.lessons.pawn.mastery).toBe(1);
    expect(s1.stats.hintedSolves).toBe(1);
    expect(s1.stats.manualSolves).toBe(1);
  });

  it("engine solves need the engine, pay without combo and add no mastery or manual solves", () => {
    const noEngine = make();
    expect(reduce(noEngine, { type: "solve", lessonId: "pawn", source: "engine" })).toBe(noEngine);
    const s0 = make((s) => {
      s.upgrades.analysisEngine = 1;
      s.combo = 10;
    });
    const s1 = reduce(s0, { type: "solve", lessonId: "pawn", source: "engine" });
    expect(s1.insight).toBeCloseTo(1);
    expect(s1.combo).toBe(10);
    expect(s1.lessons.pawn.mastery).toBe(0);
    expect(s1.stats.manualSolves).toBe(0);
    expect(s1.stats.engineSolves).toBe(1);
    expect(s1.achievements).not.toContain("first-solve");
  });

  it("solving a locked or unknown lesson does nothing", () => {
    const s = make();
    expect(reduce(s, { type: "solve", lessonId: "rook" })).toBe(s);
    expect(reduce(s, { type: "solve", lessonId: "nope" as never })).toBe(s);
  });

  it("a mistake resets the combo and costs nothing else", () => {
    const s0 = make((s) => {
      s.combo = 12;
      s.insight = 50;
    });
    const s1 = reduce(s0, { type: "mistake" });
    expect(s1.combo).toBe(0);
    expect(s1.insight).toBe(50);
    expect(s1.stats.mistakes).toBe(1);
  });

  it("combo is capped at ×3", () => {
    let s = make();
    for (let i = 0; i < 40; i++) s = reduce(s, { type: "solve", lessonId: "pawn" });
    expect(comboMultiplier(s)).toBe(3);
    expect(s.stats.bestCombo).toBe(40);
  });
});

describe("lessons and students", () => {
  it("unlocks a lesson when the title and Insight allow", () => {
    const s0 = make((s) => (s.insight = 70));
    const s1 = reduce(s0, { type: "unlockLesson", lessonId: "rook" });
    expect(s1.lessons.rook.unlocked).toBe(true);
    expect(s1.insight).toBeCloseTo(10);
    expect(reduce(s1, { type: "unlockLesson", lessonId: "rook" })).toBe(s1); // already unlocked
    expect(reduce(make((s) => (s.insight = 59)), { type: "unlockLesson", lessonId: "rook" }).lessons.rook.unlocked).toBe(false);
    const rich = make((s) => (s.insight = 1e9));
    expect(reduce(rich, { type: "unlockLesson", lessonId: "bishop" })).toBe(rich); // needs Club Rookie
    const titled = make((s) => {
      s.insight = 1e9;
      s.titles = 1;
    });
    expect(reduce(titled, { type: "unlockLesson", lessonId: "bishop" }).lessons.bishop.unlocked).toBe(true);
  });

  it("students need mastery level 1", () => {
    const s0 = make((s) => (s.insight = 1000));
    expect(reduce(s0, { type: "hire", lessonId: "pawn", amount: 1 })).toBe(s0);
    const s1 = make((s) => {
      s.insight = 1000;
      s.lessons.pawn.mastery = 5;
    });
    const s2 = reduce(s1, { type: "hire", lessonId: "pawn", amount: 1 });
    expect(s2.lessons.pawn.students).toBe(1);
    expect(s2.insight).toBeCloseTo(985);
    expect(s2.stats.studentsHired).toBe(1);
    expect(s2.achievements).toContain("first-student");
  });

  it("hires 10 at the geometric price, max as many as affordable, never on credit", () => {
    const s0 = make((s) => {
      s.insight = 1000;
      s.lessons.pawn.mastery = 5;
    });
    const ten = reduce(s0, { type: "hire", lessonId: "pawn", amount: 10 });
    expect(ten.lessons.pawn.students).toBe(10);
    expect(ten.insight).toBeCloseTo(1000 - bulkCost(15, 0, 10));
    const max = reduce(s0, { type: "hire", lessonId: "pawn", amount: "max" });
    const n = max.lessons.pawn.students;
    expect(bulkCost(15, 0, n)).toBeLessThanOrEqual(1000);
    expect(bulkCost(15, 0, n + 1)).toBeGreaterThan(1000);
    expect(max.insight).toBeGreaterThanOrEqual(0);
    const poor = make((s) => {
      s.insight = 100;
      s.lessons.pawn.mastery = 5;
    });
    expect(reduce(poor, { type: "hire", lessonId: "pawn", amount: 10 })).toBe(poor);
    const broke = make((s) => (s.lessons.pawn.mastery = 5));
    expect(reduce(broke, { type: "hire", lessonId: "pawn", amount: "max" })).toBe(broke);
    expect(reduce(poor, { type: "hire", lessonId: "pawn", amount: 3 as never })).toBe(poor);
  });

  it("buy max stays finite with absurd Insight", () => {
    const s = make((s) => {
      s.insight = 1e300;
      s.lessons.pawn.mastery = 5;
    });
    const s1 = reduce(s, { type: "hire", lessonId: "pawn", amount: "max" });
    expect(Number.isFinite(s1.lessons.pawn.students)).toBe(true);
    expect(Number.isFinite(s1.insight)).toBe(true);
    expect(Number.isFinite(totalProduction(s1))).toBe(true);
  });
});

describe("upgrades and coaches", () => {
  it("buys upgrade levels in order and refuses when unaffordable, maxed or title missing", () => {
    const s0 = make((s) => (s.insight = 150));
    const s1 = reduce(s0, { type: "buyUpgrade", id: "sharperFocus" });
    expect(s1.upgrades.sharperFocus).toBe(1);
    expect(s1.insight).toBeCloseTo(50);
    expect(reduce(s1, { type: "buyUpgrade", id: "sharperFocus" })).toBe(s1);
    const maxed = make((s) => {
      s.insight = 1e15;
      s.upgrades.comboTraining = 2;
    });
    expect(reduce(maxed, { type: "buyUpgrade", id: "comboTraining" })).toBe(maxed);
    const rich = make((s) => (s.insight = 1e15));
    expect(reduce(rich, { type: "buyUpgrade", id: "academyManager" })).toBe(rich);
    expect(reduce({ ...rich, titles: 4 }, { type: "buyUpgrade", id: "academyManager" }).upgrades.academyManager).toBe(1);
    expect(reduce(rich, { type: "buyUpgrade", id: "analysisEngine" })).toBe(rich);
    expect(reduce({ ...rich, titles: 5 }, { type: "buyUpgrade", id: "analysisEngine" }).upgrades.analysisEngine).toBe(1);
    expect(reduce(rich, { type: "buyUpgrade", id: "bogus" as never })).toBe(rich);
  });

  it("coaches need Club Player, start enabled and can be toggled", () => {
    const s0 = make((s) => (s.insight = 1e6));
    expect(reduce(s0, { type: "buyCoach", lessonId: "pawn" })).toBe(s0);
    const s1 = reduce({ ...s0, titles: 2 }, { type: "buyCoach", lessonId: "pawn" });
    expect(s1.lessons.pawn).toMatchObject({ coach: true, coachEnabled: true });
    expect(s1.insight).toBeCloseTo(1e6 - coachCost("pawn"));
    expect(reduce(s1, { type: "buyCoach", lessonId: "pawn" })).toBe(s1);
    expect(reduce({ ...s0, titles: 2 }, { type: "buyCoach", lessonId: "rook" }).lessons.rook.coach).toBe(false); // locked
    const off = reduce(s1, { type: "toggleCoach", lessonId: "pawn" });
    expect(off.lessons.pawn.coachEnabled).toBe(false);
    expect(reduce(off, { type: "toggleCoach", lessonId: "pawn", enabled: true }).lessons.pawn.coachEnabled).toBe(true);
    expect(reduce(off, { type: "toggleCoach", lessonId: "pawn", enabled: false })).toBe(off);
    expect(reduce(s0, { type: "toggleCoach", lessonId: "pawn" })).toBe(s0);
  });
});

describe("tick and offline", () => {
  const producing = () =>
    make((s) => {
      s.lessons.pawn.mastery = 5; // ×1.25
      s.lessons.pawn.students = 1; // 0.25 /s
    });

  it("applies production for the real elapsed time", () => {
    const s0 = producing();
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    expect(s1.insight).toBeCloseTo(0.025);
    expect(s1.lastSeen).toBe(NOW + 100);
    expect(s1.stats.timePlayedMs).toBe(100);
    const s2 = reduce(s0, { type: "tick", now: NOW + 60_000 });
    expect(s2.insight).toBeCloseTo(15);
    expect(s2.offline).toBeNull();
  });

  it("does nothing for the same time and never goes negative when the clock moves back", () => {
    const s0 = producing();
    expect(reduce(s0, { type: "tick", now: NOW })).toBe(s0);
    const back = reduce(s0, { type: "tick", now: NOW - 50_000 });
    expect(back.insight).toBe(0);
    expect(back.lastSeen).toBe(NOW - 50_000);
    const forward = reduce(back, { type: "tick", now: NOW - 49_000 });
    expect(forward.insight).toBeCloseTo(0.25);
    expect(reduce(s0, { type: "tick", now: NaN })).toBe(s0);
  });

  it("a huge tick gap behaves like offline time (cap and efficiency) and reports it", () => {
    const s0 = producing();
    const s1 = reduce(s0, { type: "tick", now: NOW + 20 * HOUR });
    expect(s1.insight).toBeCloseTo(0.25 * 8 * 3600 * 0.5);
    expect(s1.offline).toMatchObject({ elapsedMs: 20 * HOUR, creditedMs: 8 * HOUR, efficiency: 0.5, capped: true });
    expect(s1.stats.timePlayedMs).toBe(0);
    const live = reduce(s0, { type: "tick", now: NOW + LIVE_TICK_MAX_MS });
    expect(live.insight).toBeCloseTo(0.25 * 300);
  });

  it("applyOffline credits at offline efficiency, then a tick does not double count", () => {
    const s0 = producing();
    const s1 = reduce(s0, { type: "applyOffline", now: NOW + HOUR });
    expect(s1.insight).toBeCloseTo(0.25 * 3600 * 0.5);
    expect(s1.offline).toMatchObject({ elapsedMs: HOUR, creditedMs: HOUR, gain: s1.insight, capped: false });
    const s2 = reduce(s1, { type: "tick", now: NOW + HOUR });
    expect(s2).toBe(s1);
    const s3 = reduce(s1, { type: "tick", now: NOW + HOUR + 1000 });
    expect(s3.insight - s1.insight).toBeCloseTo(0.25);
    const dismissed = reduce(s3, { type: "dismissOffline" });
    expect(dismissed.offline).toBeNull();
    expect(reduce(dismissed, { type: "dismissOffline" })).toBe(dismissed);
  });

  it("no offline report for short absences or zero production", () => {
    expect(reduce(producing(), { type: "applyOffline", now: NOW + 30_000 }).offline).toBeNull();
    expect(reduce(make(), { type: "applyOffline", now: NOW + HOUR }).offline).toBeNull();
    expect(reduce(producing(), { type: "applyOffline", now: NOW - HOUR }).insight).toBe(0);
  });

  it("Endgame Tablebase: 24 h at 100 %", () => {
    const s0 = producing();
    s0.crownUpgrades.endgameTablebase = true;
    const s1 = reduce(s0, { type: "applyOffline", now: NOW + 30 * HOUR });
    expect(s1.insight).toBeCloseTo(0.25 * 24 * 3600);
    expect(s1.offline).toMatchObject({ efficiency: 1, creditedMs: 24 * HOUR, capped: true });
  });

  it("coaches auto-hire during ticks", () => {
    const s0 = make((s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.pawn.coach = true;
      s.lessons.pawn.coachEnabled = true;
      s.insight = 100;
    });
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    expect(s1.lessons.pawn.students).toBe(4);
    const paused = { ...s0, lessons: { ...s0.lessons, pawn: { ...s0.lessons.pawn, coachEnabled: false } } };
    expect(reduce(paused, { type: "tick", now: NOW + 100 }).lessons.pawn.students).toBe(0);
  });

  it("the Academy Manager auto-buys upgrades and unlocks", () => {
    const s0 = make((s) => {
      s.upgrades.academyManager = 1;
      s.titles = 4;
      s.insight = 2000;
    });
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    expect(s1.lessons.rook.unlocked).toBe(true);
    expect(s1.lessons.bishop.unlocked).toBe(true);
    expect(s1.upgrades.sharperFocus).toBe(1);
    expect(s1.insight).toBeLessThan(2000);
    expect(s1.insight).toBeGreaterThanOrEqual(0);
  });

  it("is cheap enough for 10 ticks per second", () => {
    let s = readyFor(8);
    s = { ...s, insight: 1e20, upgrades: { ...s.upgrades, academyManager: 1 } };
    for (const id of LESSON_IDS) s.lessons[id] = { ...s.lessons[id], students: 120, coach: true, coachEnabled: true };
    const t0 = performance.now();
    for (let i = 1; i <= 2000; i++) s = reduce(s, { type: "tick", now: NOW + i * 100 });
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(Number.isFinite(s.insight)).toBe(true);
  });
});

describe("matches and titles", () => {
  it("winning grants the title, a toast and the next lessons", () => {
    const s0 = readyFor(1);
    const s1 = reduce(s0, { type: "matchResult", rivalId: "pete", won: true, mistakes: 1, now: NOW });
    expect(s1.titles).toBe(1);
    expect(s1.bestTitle).toBe(1);
    expect(s1.stats.matchesWon).toBe(1);
    expect(s1.stats.perfectMatches).toBe(0);
    expect(s1.toasts.some((t) => t.kind === "title" && t.refId === "pete")).toBe(true);
    expect(s1.achievements).toContain("title-1");
  });

  it("a perfect match counts and earns its achievement", () => {
    const s1 = reduce(readyFor(1), { type: "matchResult", rivalId: "pete", won: true, mistakes: 0, now: NOW });
    expect(s1.stats.perfectMatches).toBe(1);
    expect(s1.achievements).toContain("perfect-match");
  });

  it("losing (or too many mistakes) starts a 30 s cooldown", () => {
    const s0 = readyFor(1);
    const lost = reduce(s0, { type: "matchResult", rivalId: "pete", won: false, mistakes: 3, now: NOW });
    expect(lost.titles).toBe(0);
    expect(lost.stats.matchesLost).toBe(1);
    expect(lost.matchCooldownUntil).toBe(NOW + MATCH_COOLDOWN_MS);
    expect(matchStatus(lost, NOW + 1000).blocks).toEqual(["cooldown"]);
    const cheat = reduce(s0, { type: "matchResult", rivalId: "pete", won: true, mistakes: 2, now: NOW });
    expect(cheat.titles).toBe(0);
    expect(cheat.stats.matchesLost).toBe(1);
  });

  it("titles are sequential and need Elo and pool mastery", () => {
    const s0 = readyFor(1);
    expect(reduce(s0, { type: "matchResult", rivalId: "bianca", won: true, mistakes: 0, now: NOW })).toBe(s0);
    const lowElo = { ...s0, runInsight: 0 };
    expect(reduce(lowElo, { type: "matchResult", rivalId: "pete", won: true, mistakes: 0, now: NOW })).toBe(lowElo);
    const noMastery = { ...s0, lessons: { ...s0.lessons, rook: { ...s0.lessons.rook, mastery: 4 } } };
    expect(reduce(noMastery, { type: "matchResult", rivalId: "pete", won: true, mistakes: 0, now: NOW })).toBe(noMastery);
    expect(reduce(s0, { type: "matchResult", rivalId: "nobody" as never, won: true, mistakes: 0, now: NOW })).toBe(s0);
  });

  it("the final is a game: a win sets `won` with a victory toast once", () => {
    const s0 = readyFor(8);
    const s1 = reduce(s0, { type: "matchResult", rivalId: "champion", won: true, result: "win", now: NOW });
    expect(s1.toasts.find((t) => t.kind === "victory")?.text).toBe("You are the Club Champion!");
    expect(s1.stats.perfectMatches).toBe(0);
    expect(s1.titles).toBe(8);
    expect(s1.won).toBe(true);
    expect(s1.toasts.filter((t) => t.kind === "victory")).toHaveLength(1);
    expect(s1.achievements).toContain("world-champion");
    expect(s1.achievements).not.toContain("title-8" as never);
    // Beating it again in a later run gives no second victory toast.
    const again = reduce({ ...s0, won: true, toasts: [] }, { type: "matchResult", rivalId: "champion", won: true, mistakes: 0, now: NOW });
    expect(again.toasts.filter((t) => t.kind === "victory")).toHaveLength(0);
  });

  it("each title doubles production", () => {
    const s0 = readyFor(1);
    s0.lessons.pawn.students = 1;
    const p0 = totalProduction(s0);
    const s1 = reduce(s0, { type: "matchResult", rivalId: "pete", won: true, mistakes: 1, now: NOW });
    // The title's 5 checkmates also cross the first mission milestone (+10 % student production).
    expect(totalProduction(s1) / p0).toBeCloseTo(
      (2 * (1 + 0.01 * s1.achievements.length) / (1 + 0.01 * s0.achievements.length)) *
        (missionMultiplier(s1) / missionMultiplier(s0)),
    );
  });
});

describe("Promotion", () => {
  function promotable(): GameState {
    return make((s) => {
      s.titles = 5;
      s.bestTitle = 6;
      s.runInsight = 9 * 5e10; // 3 Crowns
      s.insight = 1e9;
      s.combo = 7;
      s.matchCooldownUntil = NOW + 5000;
      s.upgrades.sharperFocus = 3;
      s.upgrades.academyManager = 1;
      s.crowns = 2;
      s.crownsEarned = 4;
      s.crownUpgrades.reputation = true;
      s.achievements = ["first-solve"];
      s.introSeen = ["pawn", "rook"];
      s.settings.volume = 0.3;
      s.autoPromote = false;
      s.won = true;
      s.stats.manualSolves = 77;
      for (const id of LESSON_IDS) {
        s.lessons[id] = { unlocked: true, students: 30, mastery: 20, coach: true, coachEnabled: false };
      }
    });
  }

  it("is refused before title 5 or without a Crown to gain", () => {
    const early = { ...promotable(), titles: 4 };
    expect(reduce(early, { type: "promote" })).toBe(early);
    const poor = { ...promotable(), runInsight: 1e10 };
    expect(reduce(poor, { type: "promote" })).toBe(poor);
  });

  it("resets the run and keeps the permanent progress", () => {
    const s0 = promotable();
    const s1 = reduce(s0, { type: "promote" });
    // reset
    expect(s1.insight).toBe(0);
    expect(s1.runInsight).toBe(0);
    expect(s1.titles).toBe(0);
    expect(s1.combo).toBe(0);
    expect(s1.matchCooldownUntil).toBe(0);
    expect(Object.values(s1.upgrades).every((v) => v === 0)).toBe(true);
    for (const id of LESSON_IDS) {
      expect(s1.lessons[id]).toEqual({ unlocked: true, students: 0, mastery: 20, coach: false, coachEnabled: false });
    }
    // keep
    expect(s1.crowns).toBe(5);
    expect(s1.crownsEarned).toBe(7);
    expect(s1.crownUpgrades.reputation).toBe(true);
    expect(s1.bestTitle).toBe(6);
    expect(s1.won).toBe(true);
    expect(s1.introSeen).toEqual(["pawn", "rook"]);
    expect(s1.settings.volume).toBe(0.3);
    expect(s1.autoPromote).toBe(false);
    expect(s1.stats.manualSolves).toBe(77);
    expect(s1.stats.promotions).toBe(1);
    expect(s1.achievements).toContain("first-solve");
    expect(s1.achievements).toContain("first-promotion");
    expect(s1.toasts.some((t) => t.kind === "promotion")).toBe(true);
  });
});

describe("Crown upgrades", () => {
  it("cost Crowns, can be bought once and refuse when unaffordable", () => {
    const s0 = make((s) => (s.crowns = 3));
    const s1 = reduce(s0, { type: "buyCrownUpgrade", id: "reputation" });
    expect(s1.crowns).toBe(1);
    expect(s1.crownUpgrades.reputation).toBe(true);
    expect(reduce(s1, { type: "buyCrownUpgrade", id: "reputation" })).toBe(s1);
    expect(reduce(s1, { type: "buyCrownUpgrade", id: "endgameTablebase" })).toBe(s1);
    expect(reduce(s1, { type: "buyCrownUpgrade", id: "nope" as never })).toBe(s1);
  });

  it("Opening Preparation: 10 pawn and 10 rook students now and after each Promotion", () => {
    const s0 = make((s) => {
      s.crowns = 1;
      s.lessons.rook.unlocked = true;
      s.lessons.pawn.students = 3;
    });
    const s1 = reduce(s0, { type: "buyCrownUpgrade", id: "openingPreparation" });
    expect(s1.lessons.pawn.students).toBe(10);
    expect(s1.lessons.rook.students).toBe(10);
    expect(s1.stats.studentsHired).toBe(17);
    const s2 = reduce(
      { ...s1, titles: 5, runInsight: 5e10 },
      { type: "promote" },
    );
    expect(s2.lessons.pawn.students).toBe(10);
    expect(s2.lessons.rook.students).toBe(10);
  });

  it("Reputation: earlier-beaten rivals concede in tick when their Elo is reached", () => {
    const s0 = make((s) => {
      s.crownUpgrades.reputation = true;
      s.bestTitle = 2;
      s.runInsight = runInsightForElo(550);
      s.lessons.pawn.students = 1;
    });
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    expect(s1.titles).toBe(2);
    expect(s1.toasts.filter((t) => t.kind === "title").map((t) => t.refId)).toEqual(["pete", "bianca"]);
    expect(s1.stats.matchesWon).toBe(0);
    // Not beyond the best title ever won, and not without the upgrade.
    expect(reduce({ ...s0, runInsight: runInsightForElo(800) }, { type: "tick", now: NOW + 100 }).titles).toBe(2);
    const without = { ...s0, crownUpgrades: { ...s0.crownUpgrades, reputation: false } };
    expect(reduce(without, { type: "tick", now: NOW + 100 }).titles).toBe(0);
  });

  it("Coaching Tradition: all coaches owned and on, now and after Promotion", () => {
    const s1 = reduce(make((s) => (s.crowns = 5)), { type: "buyCrownUpgrade", id: "coachingTradition" });
    expect(LESSON_IDS.every((id) => s1.lessons[id].coach && s1.lessons[id].coachEnabled)).toBe(true);
    const s2 = reduce({ ...s1, titles: 5, runInsight: 5e10 }, { type: "promote" });
    expect(LESSON_IDS.every((id) => s2.lessons[id].coach && s2.lessons[id].coachEnabled)).toBe(true);
  });

  it("Grandmaster's Intuition: manual ×3 and combo starts at ×2", () => {
    const s1 = reduce(make((s) => (s.crowns = 8)), { type: "buyCrownUpgrade", id: "grandmastersIntuition" });
    expect(comboMultiplier(s1)).toBe(2);
    const s2 = reduce(s1, { type: "solve", lessonId: "pawn" });
    expect(s2.insight).toBeCloseTo(1 * 3 * 2);
  });

  it("Simultaneous Exhibition: students ×3", () => {
    const s0 = make((s) => {
      s.crowns = 15;
      s.lessons.pawn.students = 1;
    });
    const p0 = totalProduction(s0);
    const s1 = reduce(s0, { type: "buyCrownUpgrade", id: "simultaneousExhibition" });
    expect(totalProduction(s1)).toBeCloseTo(p0 * 3);
  });

  it("Auto-Promotion fires in tick only when owned, on, and the run doubles total Crowns", () => {
    const base = make((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      s.crownsEarned = 4;
      s.crownUpgrades.autoPromotion = true;
      s.runInsight = 16 * 5e10; // gain 4 = doubles
    });
    const s1 = reduce(base, { type: "tick", now: NOW + 100 });
    expect(s1.stats.promotions).toBe(1);
    expect(s1.crownsEarned).toBe(8);
    const notDoubling = { ...base, runInsight: 9 * 5e10 };
    expect(reduce(notDoubling, { type: "tick", now: NOW + 100 }).stats.promotions).toBe(0);
    const off = reduce(base, { type: "setAutoPromote", enabled: false });
    expect(off.autoPromote).toBe(false);
    expect(reduce(off, { type: "tick", now: NOW + 100 }).stats.promotions).toBe(0);
    expect(reduce(off, { type: "setAutoPromote", enabled: false })).toBe(off);
    const notOwned = { ...base, crownUpgrades: { ...base.crownUpgrades, autoPromotion: false } };
    expect(reduce(notOwned, { type: "tick", now: NOW + 100 }).stats.promotions).toBe(0);
  });
});

describe("settings, intro, toasts, reset, load", () => {
  it("setSetting validates values", () => {
    const s0 = make();
    expect(reduce(s0, { type: "setSetting", key: "volume", value: 0.25 }).settings.volume).toBe(0.25);
    expect(reduce(s0, { type: "setSetting", key: "volume", value: 7 }).settings.volume).toBe(1);
    expect(reduce(s0, { type: "setSetting", key: "volume", value: NaN })).toBe(s0);
    expect(reduce(s0, { type: "setSetting", key: "muted", value: true }).settings.muted).toBe(true);
    expect(reduce(s0, { type: "setSetting", key: "muted", value: "yes" as never })).toBe(s0);
    expect(reduce(s0, { type: "setSetting", key: "relaxedTimers", value: false })).toBe(s0);
    expect(reduce(s0, { type: "setSetting", key: "reducedMotion", value: true }).settings.reducedMotion).toBe(true);
  });

  it("markIntroSeen records each lesson once", () => {
    const s1 = reduce(make(), { type: "markIntroSeen", lessonId: "pawn" });
    expect(s1.introSeen).toEqual(["pawn"]);
    expect(reduce(s1, { type: "markIntroSeen", lessonId: "pawn" })).toBe(s1);
    expect(reduce(s1, { type: "markIntroSeen", lessonId: "zzz" as never })).toBe(s1);
  });

  it("toasts are queued with ids, dismissed by id or all, and capped", () => {
    let s = make();
    s = reduce(s, { type: "solve", lessonId: "pawn" });
    expect(s.toasts).toHaveLength(1);
    expect(s.toasts[0]).toMatchObject({ id: 1, kind: "achievement", refId: "first-solve" });
    s = run(s, ...Array.from({ length: 9 }, () => ({ type: "solve", lessonId: "pawn" }) as GameAction));
    expect(s.toasts.map((t) => t.refId)).toEqual(["first-solve", "solves-10", "combo-10"]);
    const one = reduce(s, { type: "dismissToasts", ids: [1] });
    expect(one.toasts.map((t) => t.id)).toEqual([2, 3]);
    expect(reduce(one, { type: "dismissToasts", ids: [99] })).toBe(one);
    const none = reduce(one, { type: "dismissToasts" });
    expect(none.toasts).toEqual([]);
    expect(reduce(none, { type: "dismissToasts" })).toBe(none);
    // Cap
    let many = make((s) => {
      s.toasts = Array.from({ length: MAX_TOASTS - 1 }, (_, i) => ({ id: i + 1, kind: "title" as const, refId: "pete", text: "old" }));
      s.nextToastId = MAX_TOASTS;
    });
    many = run(many, ...Array.from({ length: 10 }, () => ({ type: "solve", lessonId: "pawn" }) as GameAction));
    expect(many.toasts).toHaveLength(MAX_TOASTS);
    expect(many.toasts[0].id).toBe(3);
    expect(many.toasts.at(-1)?.refId).toBe("combo-10");
  });

  it("achievements unlock exactly once", () => {
    let s = make();
    for (let i = 0; i < 120; i++) s = reduce(s, { type: "solve", lessonId: "pawn" });
    const counts = s.achievements.reduce<Record<string, number>>((m, id) => ({ ...m, [id]: (m[id] ?? 0) + 1 }), {});
    expect(Object.values(counts).every((c) => c === 1)).toBe(true);
    expect(s.achievements).toEqual(expect.arrayContaining(["first-solve", "solves-10", "solves-100", "combo-10", "combo-25"]));
    expect(s.toasts.filter((t) => t.refId === "solves-10")).toHaveLength(1);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });

  it("hardReset starts over but keeps the settings", () => {
    const s0 = make((s) => {
      s.insight = 1e6;
      s.crowns = 9;
      s.settings.muted = true;
    });
    const s1 = reduce(s0, { type: "hardReset", now: NOW + 5 });
    expect(s1.insight).toBe(0);
    expect(s1.crowns).toBe(0);
    expect(s1.lastSeen).toBe(NOW + 5);
    expect(s1.settings.muted).toBe(true);
  });

  it("load replaces the state with a sanitised copy; garbage is ignored", () => {
    const s0 = make();
    const other = make((s) => {
      s.insight = 42;
      s.toasts = [{ id: 1, kind: "title", refId: "pete", text: "x" }];
    });
    const s1 = reduce(s0, { type: "load", state: other });
    expect(s1.insight).toBe(42);
    expect(s1.toasts).toEqual([]);
    expect(reduce(s0, { type: "load", state: "garbage" })).toBe(s0);
    expect(reduce(s0, { type: "load", state: { foo: 1 } })).toBe(s0);
  });

  it("unknown actions return the same state", () => {
    const s0 = make();
    expect(reduce(s0, { type: "nope" } as unknown as GameAction)).toBe(s0);
  });
});

describe("Golden Knight", () => {
  /** 10 pawn students at mastery 1, clock at NOW. */
  const producing = () =>
    make((s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.pawn.students = 10;
    });

  it("blitz starts a 30 s buff, counts the catch and pays ×7 for live ticks", () => {
    const s0 = producing();
    const base = baseProduction(s0);
    const s1 = reduce(s0, { type: "goldenKnight", reward: "blitz", now: NOW });
    expect(s1.blitzUntil).toBe(NOW + BLITZ_MS);
    expect(s1.stats.goldenKnights).toBe(1);
    expect(s1.insight).toBe(s0.insight);
    expect(blitzActive(s1, NOW + BLITZ_MS - 1)).toBe(true);
    expect(totalProduction(s1)).toBeCloseTo(base * BLITZ_MULTIPLIER);
    const s2 = reduce(s1, { type: "tick", now: NOW + 1000 });
    expect(s2.insight).toBeCloseTo(base * BLITZ_MULTIPLIER);
  });

  it("a tick across the end boosts only the Blitz part, then clears the buff", () => {
    const s0 = reduce(producing(), { type: "goldenKnight", reward: "blitz", now: NOW });
    const base = baseProduction(s0);
    // Jump to 2 s before the end, then tick 5 s: 2 s boosted, 3 s plain.
    const s1 = reduce(s0, { type: "tick", now: NOW + BLITZ_MS - 2000 });
    const before = s1.insight;
    const s2 = reduce(s1, { type: "tick", now: NOW + BLITZ_MS + 3000 });
    expect(s2.insight - before).toBeCloseTo(base * (2 * BLITZ_MULTIPLIER + 3));
    expect(s2.blitzUntil).toBe(0);
    expect(totalProduction(s2)).toBeCloseTo(base);
  });

  it("catching another knight restarts Blitz at full length", () => {
    let s = reduce(producing(), { type: "goldenKnight", reward: "blitz", now: NOW });
    s = reduce(s, { type: "tick", now: NOW + 20_000 });
    s = reduce(s, { type: "goldenKnight", reward: "blitz", now: NOW + 20_000 });
    expect(s.blitzUntil).toBe(NOW + 20_000 + BLITZ_MS);
    expect(s.stats.goldenKnights).toBe(2);
  });

  it("offline time gets Blitz only for what was left of it, at offline efficiency", () => {
    let s = reduce(producing(), { type: "goldenKnight", reward: "blitz", now: NOW });
    s = reduce(s, { type: "tick", now: NOW + 10_000 }); // 20 s left
    const base = baseProduction(s);
    const before = s.insight;
    const s1 = reduce(s, { type: "applyOffline", now: NOW + 10_000 + HOUR });
    expect(s1.insight - before).toBeCloseTo(base * ((HOUR + 20_000 * (BLITZ_MULTIPLIER - 1)) / 1000) * 0.5, 3);
    expect(s1.blitzUntil).toBe(0);
  });

  it("lump pays 180 s of un-boosted production into Insight, run Insight and the lifetime stat", () => {
    const s0 = make((s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.pawn.students = 200;
    });
    const amount = goldenLumpAmount(s0);
    expect(amount).toBeCloseTo(baseProduction(s0) * GOLDEN_LUMP_SECONDS);
    const s1 = reduce(s0, { type: "goldenKnight", reward: "lump", now: NOW });
    expect(s1.insight).toBeCloseTo(amount);
    expect(s1.runInsight).toBeCloseTo(amount);
    expect(s1.stats.totalInsight).toBeCloseTo(amount);
    expect(s1.stats.goldenKnights).toBe(1);
    // During Blitz the lump stays un-boosted.
    const blitzed = reduce(s0, { type: "goldenKnight", reward: "blitz", now: NOW });
    expect(totalProduction(blitzed)).toBeCloseTo(baseProduction(blitzed) * BLITZ_MULTIPLIER);
    expect(goldenLumpAmount(blitzed)).toBeCloseTo(baseProduction(blitzed) * GOLDEN_LUMP_SECONDS);
  });

  it("lump has a floor of 10 pawn rewards in the very early game", () => {
    const s0 = make();
    expect(baseProduction(s0)).toBe(0);
    const s1 = reduce(s0, { type: "goldenKnight", reward: "lump", now: NOW });
    expect(s1.insight).toBe(10);
    expect(goldenLumpAmount(s0)).toBe(10);
  });

  it("refuses unknown rewards and a blitz without a valid time", () => {
    const s0 = producing();
    expect(reduce(s0, { type: "goldenKnight", reward: "gold" as never, now: NOW })).toBe(s0);
    expect(reduce(s0, { type: "goldenKnight", reward: "blitz", now: Number.NaN })).toBe(s0);
  });

  it("Promotion and hard reset end Blitz", () => {
    const s0 = make((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = 9 * 5e10;
    });
    const blitzed = reduce(s0, { type: "goldenKnight", reward: "blitz", now: NOW });
    expect(blitzed.blitzUntil).toBeGreaterThan(0);
    expect(reduce(blitzed, { type: "promote" }).blitzUntil).toBe(0);
    expect(reduce(blitzed, { type: "hardReset", now: NOW }).blitzUntil).toBe(0);
  });

  it("a clock jump cannot stretch Blitz beyond one full Blitz", () => {
    let s = reduce(producing(), { type: "goldenKnight", reward: "blitz", now: NOW });
    s = reduce(s, { type: "tick", now: NOW - HOUR });
    expect(s.blitzUntil).toBeLessThanOrEqual(NOW - HOUR + BLITZ_MS);
    const far = reduce(producing(), { type: "goldenKnight", reward: "blitz", now: NOW + 10 * HOUR });
    const ticked = reduce(far, { type: "tick", now: NOW + 100 });
    expect(ticked.blitzUntil).toBe(NOW + 100 + BLITZ_MS);
  });
});

describe("purity", () => {
  it("never mutates its input", () => {
    const actions: GameAction[] = [
      { type: "tick", now: NOW + 1000 },
      { type: "tick", now: NOW + 10 * HOUR },
      { type: "applyOffline", now: NOW + HOUR },
      { type: "solve", lessonId: "pawn" },
      { type: "solve", lessonId: "pawn", hinted: true },
      { type: "solve", lessonId: "pawn", source: "engine" },
      { type: "mistake" },
      { type: "unlockLesson", lessonId: "special" },
      { type: "hire", lessonId: "rook", amount: "max" },
      { type: "buyUpgrade", id: "deepFocus" },
      { type: "buyCoach", lessonId: "rook" },
      { type: "toggleCoach", lessonId: "pawn" },
      { type: "matchResult", rivalId: "queenie", won: true, mistakes: 0, now: NOW },
      { type: "matchResult", rivalId: "queenie", won: false, mistakes: 3, now: NOW },
      { type: "promote" },
      { type: "goldenKnight", reward: "blitz", now: NOW },
      { type: "goldenKnight", reward: "lump", now: NOW },
      { type: "buyCrownUpgrade", id: "coachingTradition" },
      { type: "setAutoPromote", enabled: false },
      { type: "setSetting", key: "volume", value: 0.1 },
      { type: "markIntroSeen", lessonId: "fork" },
      { type: "dismissToasts" },
      { type: "dismissOffline" },
      { type: "hardReset", now: NOW },
      { type: "load", state: make() },
    ];
    const s0 = readyFor(5);
    s0.insight = 1e15;
    s0.crowns = 10;
    s0.lessons.pawn.coach = true;
    s0.lessons.pawn.students = 20;
    s0.upgrades.analysisEngine = 1;
    s0.toasts = [{ id: 1, kind: "title", refId: "pete", text: "x" }];
    s0.offline = { elapsedMs: 1, creditedMs: 1, gain: 1, efficiency: 0.5, capped: false };
    deepFreeze(s0);
    for (const a of actions) expect(() => reduce(s0, a)).not.toThrow();
  });
});
