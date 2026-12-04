import { describe, expect, it } from "vitest";
import {
  BLITZ_MS,
  BLITZ_MULTIPLIER,
  COACH_COST_FACTOR,
  GOLDEN_LUMP_MIN_PAWN_SOLVES,
  GOLDEN_LUMP_SECONDS,
  LESSON_BY_ID,
  MATCH_COOLDOWN_MS,
  RIVALS,
  CHAPTER_REQUIRES_TITLE,
} from "./constants";
import { runInsightForElo } from "./math";
import {
  academyRows,
  baseProduction,
  blitzActive,
  blitzMultiplier,
  blitzRemainingMs,
  goldenLumpAmount,
  goldenRewards,
  comboCap,
  comboInfo,
  comboMultiplier,
  crownUpgradeRows,
  crownsOnPromote,
  currentTitle,
  elo,
  eloProgress,
  globalMultiplier,
  hasProgress,
  hireQuote,
  lessonProduction,
  lessonStatus,
  gradeFor,
  gradeMultiplier,
  manualReward,
  manualRewardPreview,
  matchLessons,
  matchStatus,
  multiplierBreakdown,
  nextRival,
  offlineRules,
  promotionStatus,
  rivalLadder,
  rivalsEverBeaten,
  showCrowns,
  totalProduction,
  upgradeRows,
} from "./selectors";
import { createInitialState } from "./state";
import type { GameState } from "./types";

const NOW = 1_000_000;

function make(edit: (s: GameState) => void = () => {}): GameState {
  const s = JSON.parse(JSON.stringify(createInitialState(NOW))) as GameState;
  edit(s);
  return s;
}

describe("production", () => {
  it("is base · owned · milestones · mastery · global", () => {
    const s = make((s) => {
      s.lessons.pawn.students = 10; // milestone ×2
      s.lessons.pawn.mastery = 15; // level 2 → ×1.5
    });
    expect(lessonProduction(s, "pawn")).toBeCloseTo(0.2 * 10 * 2 * 1.5);
    expect(totalProduction(s)).toBeCloseTo(6);
  });

  it("applies titles ×2 each, Crowns +5 % each, achievements +1 % each and Simul ×3", () => {
    const s = make((s) => {
      s.lessons.pawn.students = 1;
      s.titles = 3;
      s.crownsEarned = 4;
      s.achievements = ["first-solve", "first-student"];
      s.crownUpgrades.simultaneousExhibition = true;
    });
    const global = 8 * 1.2 * 1.02;
    expect(globalMultiplier(s)).toBeCloseTo(global);
    expect(lessonProduction(s, "pawn")).toBeCloseTo(0.2 * global * 3);
    const b = multiplierBreakdown(s);
    expect(b.titles).toEqual({ count: 3, factor: 8 });
    expect(b.crowns.factor).toBeCloseTo(1.2);
    expect(b.achievements.factor).toBeCloseTo(1.02);
    expect(b.students).toBeCloseTo(global * 3);
  });

  it("ignores students of locked lessons", () => {
    const s = make((s) => {
      s.lessons.rook.students = 5;
    });
    expect(lessonProduction(s, "rook")).toBe(0);
  });
});

describe("Blitz and the Golden Knight lump", () => {
  it("is active only before its end, with the remaining time clamped to one Blitz", () => {
    const s = make((st) => {
      st.blitzUntil = NOW + 10_000;
    });
    expect(blitzActive(s, NOW)).toBe(true);
    expect(blitzRemainingMs(s, NOW)).toBe(10_000);
    expect(blitzRemainingMs(s, NOW + 10_000)).toBe(0);
    expect(blitzActive(s, NOW + 10_000)).toBe(false);
    expect(blitzRemainingMs(s, NOW - 1e9)).toBe(BLITZ_MS);
    expect(blitzActive(make(), NOW)).toBe(false);
  });

  it("production selectors show the boosted rate at the game clock while Blitz runs", () => {
    const s = make((st) => {
      st.lessons.pawn.mastery = 5;
      st.lessons.pawn.students = 10;
    });
    const plain = totalProduction(s);
    const pawnPlain = lessonProduction(s, "pawn");
    const boosted = { ...s, blitzUntil: NOW + 5000 };
    expect(blitzMultiplier(boosted)).toBe(BLITZ_MULTIPLIER);
    expect(totalProduction(boosted)).toBeCloseTo(plain * BLITZ_MULTIPLIER);
    expect(lessonProduction(boosted, "pawn")).toBeCloseTo(pawnPlain * BLITZ_MULTIPLIER);
    expect(baseProduction(boosted)).toBeCloseTo(plain);
    expect(academyRows(boosted)[0].production).toBeCloseTo(pawnPlain * BLITZ_MULTIPLIER);
    const ended = { ...boosted, lastSeen: NOW + 5000 };
    expect(totalProduction(ended)).toBeCloseTo(plain);
  });

  it("offers Blitz only while students produce; with 0/s the lump is the only reward", () => {
    expect(baseProduction(make())).toBe(0);
    expect(goldenRewards(make())).toEqual(["lump"]);
    // Owning a lesson or upgrades without students still produces nothing.
    const unstaffed = make((st) => {
      st.lessons.rook.unlocked = true;
      st.upgrades.sharperFocus = 3;
    });
    expect(goldenRewards(unstaffed)).toEqual(["lump"]);
    const producing = make((st) => {
      st.lessons.pawn.students = 1;
    });
    expect(baseProduction(producing)).toBeGreaterThan(0);
    expect(goldenRewards(producing)).toEqual(["blitz", "lump"]);
  });

  it("the lump is 180 s of base production with a floor of 10 plain pawn rewards", () => {
    expect(goldenLumpAmount(make())).toBe(GOLDEN_LUMP_MIN_PAWN_SOLVES * LESSON_BY_ID.pawn.manualBase);
    const rich = make((st) => {
      st.lessons.queen = { unlocked: true, students: 50, mastery: 50, coach: false, coachEnabled: false };
    });
    expect(goldenLumpAmount(rich)).toBeCloseTo(baseProduction(rich) * GOLDEN_LUMP_SECONDS);
    const focused = make((st) => {
      st.upgrades.sharperFocus = 2;
      st.titles = 1;
    });
    expect(goldenLumpAmount(focused)).toBe(10 * 4 * 2);
  });
});

describe("combo and manual rewards", () => {
  it("combo grows by 0.1 per streak up to the cap", () => {
    expect(comboMultiplier(make())).toBe(1);
    expect(comboMultiplier(make((s) => (s.combo = 7)))).toBe(1.7);
    expect(comboMultiplier(make((s) => (s.combo = 100)))).toBe(3);
    expect(comboCap(make((s) => (s.upgrades.comboTraining = 1)))).toBe(4);
    expect(comboCap(make((s) => (s.upgrades.comboTraining = 2)))).toBe(5);
    const intuition = make((s) => (s.crownUpgrades.grandmastersIntuition = true));
    expect(comboMultiplier(intuition)).toBe(2);
    expect(comboInfo(make((s) => (s.combo = 10))).fraction).toBeCloseTo(0.5);
  });

  it("manual reward = base × focus × combo × global + deep focus × production", () => {
    const s = make((s) => {
      s.combo = 5; // ×1.5
      s.upgrades.sharperFocus = 2; // ×4
      s.upgrades.deepFocus = 1; // 5 s
      s.titles = 1; // ×2
      s.lessons.pawn.students = 1; // 0.2 · 2 = 0.4 /s
    });
    const expected = 1 * 4 * 1.5 * 2 + 5 * 0.4;
    expect(manualReward(s, "pawn")).toBeCloseTo(expected);
    const preview = manualRewardPreview(s, "pawn");
    expect(preview.hinted).toBeCloseTo(expected / 2);
    expect(preview.engine).toBeCloseTo(1 * 4 * 2 + 5 * 0.4);
    expect(preview.deepFocus).toBeCloseTo(2);
  });

  it("Grandmaster's Intuition triples manual rewards", () => {
    const s = make((s) => (s.crownUpgrades.grandmastersIntuition = true));
    expect(manualReward(s, "rook")).toBeCloseTo(3 * 3 * 2); // base 3, ×3, combo starts ×2
  });
});

describe("speed grades", () => {
  it("grades by answer time", () => {
    expect(gradeFor(0)).toBe(2);
    expect(gradeFor(2_000)).toBe(2);
    expect(gradeFor(2_001)).toBe(1);
    expect(gradeFor(5_000)).toBe(1);
    expect(gradeFor(5_001)).toBe(0);
    expect(gradeFor(-1)).toBe(0);
    expect(gradeFor(Number.NaN)).toBe(0);
  });

  it("multiplies the manual reward, but not hinted or engine solves", () => {
    const s = createInitialState(0);
    const plain = manualReward(s, "pawn");
    expect(gradeMultiplier(undefined)).toBe(1);
    expect(manualReward(s, "pawn", { grade: 1 })).toBeCloseTo(plain * 1.5);
    expect(manualReward(s, "pawn", { grade: 2 })).toBeCloseTo(plain * 2);
    expect(manualReward(s, "pawn", { hinted: true, grade: 2 })).toBeCloseTo(manualReward(s, "pawn", { hinted: true }));
    expect(manualReward(s, "pawn", { source: "engine", grade: 2 })).toBeCloseTo(manualReward(s, "pawn", { source: "engine" }));
  });
});

describe("Elo, titles and rivals", () => {
  it("derives Elo, title and next rival", () => {
    const s = make((s) => (s.runInsight = runInsightForElo(440)));
    expect(elo(s)).toBe(440);
    expect(currentTitle(s)).toEqual({ index: 0, name: "Novice" });
    expect(nextRival(s)?.id).toBe("pete");
    expect(nextRival(make((s) => (s.titles = 8)))).toBeNull();
    expect(currentTitle(make((s) => (s.titles = 2))).name).toBe("Casual Player");
    expect(currentTitle(make((s) => (s.titles = 8))).name).toBe("Club Champion");
  });

  it("reports progress towards the next rival", () => {
    const s = make((s) => {
      s.titles = 1;
      s.runInsight = runInsightForElo(487.5);
    });
    const p = eloProgress(s);
    expect(p.fromElo).toBe(450);
    expect(p.toElo).toBe(525);
    expect(p.fraction).toBeCloseTo(0.5, 2);
    expect(p.insightToNext).toBeCloseTo(runInsightForElo(525) - s.runInsight);
    expect(eloProgress(make((s) => (s.titles = 8))).fraction).toBe(1);
  });

  it("gates a match on Elo, pool mastery and cooldown", () => {
    const fresh = matchStatus(make(), NOW);
    expect(fresh.canStart).toBe(false);
    expect(fresh.blocks).toEqual(["elo", "mastery"]);
    expect(fresh.missingMastery).toEqual(["pawn", "rook"]);
    expect(fresh.lockedLessons).toEqual(["rook"]);
    expect(fresh.message).toMatch(/Reach 450 Elo/);

    const ready = make((s) => {
      s.runInsight = runInsightForElo(450);
      s.lessons.rook.unlocked = true;
      s.lessons.pawn.mastery = 5;
      s.lessons.rook.mastery = 5;
    });
    expect(matchStatus(ready, NOW).canStart).toBe(true);
    expect(matchStatus(ready, NOW).timerSeconds).toBe(20);

    const cooling = { ...ready, matchCooldownUntil: NOW + 10_000 };
    const st = matchStatus(cooling, NOW);
    expect(st.canStart).toBe(false);
    expect(st.blocks).toEqual(["cooldown"]);
    expect(st.cooldownMs).toBe(10_000);
    expect(st.message).toBe("Rematch in 10s");
    expect(matchStatus(cooling, NOW + 10_000).canStart).toBe(true);
    // Clock moved backwards: never more than the cooldown length.
    expect(matchStatus(cooling, NOW - 1e9).cooldownMs).toBe(MATCH_COOLDOWN_MS);

    const relaxed = { ...ready, settings: { ...ready.settings, relaxedTimers: true } };
    expect(matchStatus(relaxed, NOW).timerSeconds).toBe(60);
    expect(matchStatus(make((s) => (s.titles = 8)), NOW).blocks).toEqual(["allBeaten"]);
  });

  it("lists the ladder with beaten/current/upcoming and Reputation", () => {
    const s = make((s) => {
      s.titles = 2;
      s.bestTitle = 4;
      s.crownUpgrades.reputation = true;
    });
    const rows = rivalLadder(s);
    expect(rows.map((r) => r.status)).toEqual([
      "beaten",
      "beaten",
      "current",
      "upcoming",
      "upcoming",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(rows.map((r) => r.concedes)).toEqual([false, false, true, true, false, false, false, false]);
    expect(rivalsEverBeaten(s)).toEqual(["pete", "bianca", "knightley", "rosa"]);
  });

  it("draws exam lessons from the pool; game rivals have none", () => {
    let seed = 1;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const first = matchLessons("pete", rand);
    expect(first).toHaveLength(5);
    expect(first.every((id) => id === "pawn" || id === "rook")).toBe(true);
    const queenie = matchLessons("queenie", rand);
    expect(queenie).toHaveLength(6);
    expect(queenie.every((id) => RIVALS[4].pool.includes(id))).toBe(true);
    expect(matchLessons("queenie", () => 0.9999999)).toContain("mate1");
    expect(matchLessons("queenie", () => 0)[0]).toBe("pawn");
    for (const id of ["castellan", "zug", "champion"] as const) expect(matchLessons(id, rand)).toEqual([]);
  });
});

describe("lessons, students, upgrades", () => {
  it("lesson status: requirement, cost, affordability", () => {
    const s = make((s) => (s.insight = 100));
    expect(lessonStatus(s, "pawn").unlocked).toBe(true);
    expect(lessonStatus(s, "rook")).toMatchObject({ unlockable: true, affordable: true, unlockCost: 60, requirement: "Unlock for 60 Insight" });
    expect(lessonStatus(s, "bishop")).toMatchObject({ titleMissing: true, unlockable: false, requiredTitle: "Beginner", requirement: "Requires Beginner" });
  });

  it("hire quotes for 1 / 10 / max", () => {
    const s = make((s) => {
      s.insight = 100;
      s.lessons.pawn.mastery = 5;
    });
    expect(hireQuote(s, "pawn", 1)).toMatchObject({ count: 1, affordable: true });
    expect(hireQuote(s, "pawn", 1).cost).toBeCloseTo(15);
    const ten = hireQuote(s, "pawn", 10);
    expect(ten.affordable).toBe(false);
    expect(ten.cost).toBeCloseTo((15 * (Math.pow(1.15, 10) - 1)) / 0.15);
    const max = hireQuote(s, "pawn", "max");
    expect(max.count).toBe(4); // 5 would cost 101.1
    expect(max.cost).toBeLessThanOrEqual(100);
    expect(hireQuote(make((s) => (s.insight = 100)), "pawn", 1).affordable).toBe(false); // mastery 0
  });

  it("academy rows carry everything a row needs", () => {
    const rows = academyRows(make());
    expect(rows).toHaveLength(13);
    expect(rows[0]).toMatchObject({ id: "pawn", hireBlocked: "mastery", students: 0, production: 0 });
    expect(rows[1].hireBlocked).toBe("locked");
    expect(rows[0].coach).toMatchObject({ owned: false, available: false, cost: 15 * COACH_COST_FACTOR });
  });

  it("upgrade rows show level, cost, requirement and the action to dispatch", () => {
    const s = make((s) => {
      s.insight = 150;
      s.upgrades.sharperFocus = 1;
    });
    const rows = upgradeRows(s);
    const focus = rows.find((r) => r.key === "sharperFocus")!;
    expect(focus).toMatchObject({ name: "Sharper Focus II", level: 1, maxLevel: 6, current: "Manual rewards ×2", next: "Manual rewards ×4", affordable: false });
    expect(focus.action).toEqual({ type: "buyUpgrade", id: "sharperFocus" });
    const manager = rows.find((r) => r.key === "academyManager")!;
    expect(manager.requirement).toBe("Requires Club Rookie");
    expect(manager.available).toBe(false);
    const coach = rows.find((r) => r.key === "coach:rook")!;
    expect(coach.requirement).toBe("Unlock The Rook first");
    expect(rows.find((r) => r.key === "coach:pawn")!.requirement).toBe("Requires Casual Player");
    const maxed = upgradeRows(make((s) => (s.upgrades.sharperFocus = 6))).find((r) => r.key === "sharperFocus")!;
    expect(maxed).toMatchObject({ maxed: true, name: "Sharper Focus VI", action: null, next: null });
  });
});

describe("Promotion, Crowns, offline", () => {
  it("promotion needs title 5 and at least one Crown", () => {
    expect(promotionStatus(make()).available).toBe(false);
    expect(promotionStatus(make()).unlocked).toBe(false);
    const s = make((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = 4 * 5e10;
    });
    expect(crownsOnPromote(s)).toBe(2);
    expect(promotionStatus(s)).toMatchObject({ available: true, unlocked: true, crownsGain: 2, doublesCrowns: true });
    expect(promotionStatus(s).nextCrownAt).toBe(9 * 5e10);
    expect(promotionStatus({ ...s, crownsEarned: 3 }).doublesCrowns).toBe(false);
    expect(showCrowns(make())).toBe(false);
    expect(showCrowns(s)).toBe(true);
  });

  it("crown upgrade rows reflect cost and ownership", () => {
    const rows = crownUpgradeRows(make((s) => (s.crowns = 2)));
    expect(rows.map((r) => r.affordable)).toEqual([true, true, false, false, false, false, false]);
    expect(rows[0].action).toEqual({ type: "buyCrownUpgrade", id: "openingPreparation" });
  });

  it("offline rules: 8 h at 50 %, Tablebase 24 h at 100 %", () => {
    expect(offlineRules(make())).toEqual({ capMs: 8 * 3600_000, efficiency: 0.5 });
    expect(offlineRules(make((s) => (s.crownUpgrades.endgameTablebase = true)))).toEqual({ capMs: 24 * 3600_000, efficiency: 1 });
  });
});

describe("tables", () => {
  it("rivals: five exams with growing pools, then three games against bots (SPEC §12.1)", () => {
    expect(RIVALS.map((r) => r.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(RIVALS.map((r) => r.elo)).toEqual([450, 525, 600, 675, 750, 825, 900, 1000]);
    expect(RIVALS.map((r) => r.title)).toEqual([
      "Beginner",
      "Casual Player",
      "Hobby Player",
      "Club Rookie",
      "Club Player",
      "Tournament Rookie",
      "Tournament Player",
      "Club Champion",
    ]);
    expect(RIVALS.map((r) => r.kind)).toEqual(["exam", "exam", "exam", "exam", "exam", "game", "game", "game"]);
    expect(RIVALS.slice(5).map((r) => [r.bot, r.playerColor])).toEqual([
      ["b800", "white"],
      ["b900", "black"],
      ["b1000", "white"],
    ]);
    expect(RIVALS.slice(0, 5).map((r) => [r.questions, r.allowedMistakes])).toEqual([[5, 1], [5, 1], [5, 1], [6, 1], [6, 1]]);
    for (const r of RIVALS.slice(5)) expect(r.pool).toEqual([]);
    expect(RIVALS[5].requiredLessons).toHaveLength(12);
    expect(RIVALS[6].requiredLessons).toHaveLength(13);
    expect(RIVALS[7].requiredChapters).toHaveLength(8);
    for (const r of RIVALS) for (const id of r.requiredLessons) expect(LESSON_BY_ID[id].requiresTitle).toBeLessThan(r.index);
    for (const r of RIVALS) for (const id of r.requiredChapters) expect(CHAPTER_REQUIRES_TITLE[id]).toBeLessThan(r.index);
  });
});

describe("hasProgress", () => {
  it("is false for a fresh save, also after time has passed", () => {
    expect(hasProgress(make())).toBe(false);
    expect(hasProgress(make((s) => (s.stats.timePlayedMs = 60_000)))).toBe(false);
  });

  it("is true once anything was earned, solved, missed, hired or promoted", () => {
    expect(hasProgress(make((s) => (s.insight = 1)))).toBe(true);
    expect(hasProgress(make((s) => (s.stats.totalInsight = 5)))).toBe(true);
    expect(hasProgress(make((s) => (s.stats.manualSolves = 1)))).toBe(true);
    expect(hasProgress(make((s) => (s.stats.mistakes = 1)))).toBe(true);
    expect(hasProgress(make((s) => (s.stats.studentsHired = 1)))).toBe(true);
    expect(hasProgress(make((s) => (s.stats.promotions = 1)))).toBe(true);
    expect(hasProgress(make((s) => (s.crownsEarned = 3)))).toBe(true);
  });
});
