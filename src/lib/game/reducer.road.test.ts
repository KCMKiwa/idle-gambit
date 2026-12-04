// Version 2 ("Road to 1000", SPEC §12) reducer behaviour: Head Coach, game rivals, Master Class,
// games against bots, tutorial.
import { describe, expect, it } from "vitest";
import { CHAPTER_IDS } from "../curriculumIds";
import { LESSON_IDS } from "../lessonIds";
import { COACH_MAX_BUYS_PER_TICK, MATCH_COOLDOWN_MS, SPARRING_REWARD_COOLDOWN_MS } from "./constants";
import { runInsightForElo } from "./math";
import { reduce } from "./reducer";
import { chapterReward, coachChoice, gameReward, totalProduction, tutorialProgress } from "./selectors";
import { createInitialState } from "./state";
import type { GameAction, GameState } from "./types";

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

/** Ticks every 100 ms for `seconds`. */
function live(state: GameState, seconds: number): GameState {
  let s = state;
  for (let i = 1; i <= seconds * 10; i++) s = reduce(s, { type: "tick", now: s.lastSeen + 100 });
  return s;
}

function coached(ids: readonly ("pawn" | "rook" | "bishop")[], edit: (s: GameState) => void = () => {}): GameState {
  return make((s) => {
    s.titles = 2;
    s.bestTitle = 2;
    for (const id of ids) {
      s.lessons[id].unlocked = true;
      s.lessons[id].mastery = 5;
      s.lessons[id].coach = true;
      s.lessons[id].coachEnabled = true;
    }
    edit(s);
  });
}

describe("Head Coach (SPEC §12.2)", () => {
  it("with pawn and rook coaches both lessons get students and the rook is not starved", () => {
    let s = coached(["pawn", "rook"], (s) => (s.insight = 20));
    s = live(s, 600);
    expect(s.lessons.pawn.students).toBeGreaterThan(5);
    expect(s.lessons.rook.students).toBeGreaterThan(5);
    // The old per-lesson buyer spent everything on the pawn: the rook now holds most of the production.
    expect(s.lessons.rook.students).toBeGreaterThan(s.lessons.pawn.students / 3);
  });

  it("saves for the best candidate instead of buying a worse one", () => {
    // 8 pawns: next pawn 45.9 for 1 /s (46 s); rook 115 for 5 /s (23 s) → the rook, not yet affordable.
    const s0 = coached(["pawn", "rook"], (s) => {
      s.lessons.pawn.students = 8;
      s.lessons.rook.students = 1;
      s.insight = 60;
    });
    expect(coachChoice(s0)?.lessonId).toBe("rook");
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    expect(s1.lessons.pawn.students).toBe(8);
    expect(s1.lessons.rook.students).toBe(1);
    expect(s1.insight).toBeGreaterThan(60);
    const rich = reduce({ ...s0, insight: 116 }, { type: "tick", now: NOW + 100 });
    expect(rich.lessons.rook.students).toBe(2);
  });

  it("gets going with zero production (cheapest affordable student first)", () => {
    const s0 = coached(["pawn", "rook"], (s) => (s.insight = 120));
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    expect(s1.lessons.pawn.students + s1.lessons.rook.students).toBeGreaterThan(0);
    expect(totalProduction(s1)).toBeGreaterThan(0);
    expect(s1.lessons.pawn.students).toBeGreaterThanOrEqual(1);
  });

  it("a single enabled coach buys like before: as many students as affordable", () => {
    const s0 = coached(["pawn"], (s) => (s.insight = 100));
    expect(reduce(s0, { type: "tick", now: NOW + 100 }).lessons.pawn.students).toBe(4);
    const rook = coached(["rook"], (s) => (s.insight = 1000));
    const r1 = reduce(rook, { type: "tick", now: NOW + 100 });
    expect(r1.lessons.rook.students).toBe(6); // 100 · (1.15^6 − 1) / 0.15 = 875.4; 7 would cost 1106.8
  });

  it("buys at most COACH_MAX_BUYS_PER_TICK per live tick and more after an offline catch-up", () => {
    const s0 = coached(["pawn", "rook", "bishop"], (s) => {
      s.insight = 1e30;
      s.lessons.pawn.students = 1;
    });
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    const bought = (s: GameState) => s.stats.studentsHired;
    expect(bought(s1)).toBe(COACH_MAX_BUYS_PER_TICK);
    const off = reduce(s0, { type: "applyOffline", now: NOW + HOUR });
    expect(bought(off)).toBeGreaterThan(COACH_MAX_BUYS_PER_TICK);
    expect(off.lessons.rook.students).toBeGreaterThan(0);
    expect(off.lessons.bishop.students).toBeGreaterThan(0);
  });

  it("Coaching Tradition still owns and enables every coach, which then buy", () => {
    const s = run(
      make((s) => {
        s.crowns = 5;
        s.lessons.pawn.mastery = 5;
        s.insight = 100;
      }),
      { type: "buyCrownUpgrade", id: "coachingTradition" },
      { type: "tick", now: NOW + 100 },
    );
    expect(s.lessons.pawn.coach && s.lessons.pawn.coachEnabled).toBe(true);
    expect(s.lessons.pawn.students).toBe(4);
  });
});

/** Ready for rival `index`, with every lesson mastered and every chapter starred. */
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

describe("game rivals (SPEC §12.1)", () => {
  it("only a win counts; a draw or a loss is a lost match with the cooldown", () => {
    const s0 = readyFor(6);
    const win = reduce(s0, { type: "matchResult", rivalId: "castellan", won: true, result: "win", now: NOW });
    expect(win.titles).toBe(6);
    expect(win.toasts.some((t) => t.kind === "title" && t.text === "Title won: Tournament Rookie")).toBe(true);
    expect(reduce(s0, { type: "matchResult", rivalId: "castellan", won: true, now: NOW }).titles).toBe(6);
    for (const result of ["draw", "loss"] as const) {
      const lost = reduce(s0, { type: "matchResult", rivalId: "castellan", won: true, result, now: NOW });
      expect(lost.titles).toBe(5);
      expect(lost.matchCooldownUntil).toBe(NOW + MATCH_COOLDOWN_MS);
      expect(lost.stats.matchesLost).toBe(1);
    }
  });

  it("needs the chapter stars", () => {
    const s0 = readyFor(6);
    s0.chapters.mates.progress = 4;
    expect(reduce(s0, { type: "matchResult", rivalId: "castellan", won: true, result: "win", now: NOW })).toBe(s0);
  });

  it("an exam reported as a draw or loss is lost", () => {
    const s0 = readyFor(1);
    expect(reduce(s0, { type: "matchResult", rivalId: "pete", won: true, mistakes: 0, result: "loss", now: NOW }).titles).toBe(0);
    expect(reduce(s0, { type: "matchResult", rivalId: "pete", won: true, now: NOW }).titles).toBe(0); // no mistakes count
  });

  it("Reputation concedes a game rival beaten in an earlier run once its Elo is reached", () => {
    const s0 = make((s) => {
      s.crownUpgrades.reputation = true;
      s.titles = 5;
      s.bestTitle = 7;
      s.runInsight = runInsightForElo(900);
      s.lessons.pawn.students = 1;
    });
    const s1 = reduce(s0, { type: "tick", now: NOW + 100 });
    expect(s1.titles).toBe(7);
    expect(s1.toasts.filter((t) => t.kind === "title").map((t) => t.refId)).toEqual(["castellan", "zug"]);
  });
});

describe("Master Class actions (SPEC §12.3)", () => {
  const open = () =>
    make((s) => {
      s.bestTitle = 5;
      s.lessons.rook.unlocked = true;
      s.combo = 3;
    });

  it("chapterSolve pays the drill reward, raises combo, progress and the chapter streak", () => {
    const s0 = open();
    const s1 = reduce(s0, { type: "chapterSolve", chapterId: "safety", grade: 2 });
    expect(s1.insight).toBeCloseTo(chapterReward(s0, { grade: 2 }));
    expect(s1.combo).toBe(4);
    expect(s1.chapters.safety).toEqual({ progress: 1, streak: 1, best: 1 });
    expect(s1.stats.chapterSolves).toBe(1);
    expect(s1.stats.manualSolves).toBe(0);
    expect(s1.lessons.rook.mastery).toBe(0);
  });

  it("a hinted drill pays half and counts no progress", () => {
    const s0 = open();
    const s1 = reduce(s0, { type: "chapterSolve", chapterId: "safety", hinted: true });
    expect(s1.insight).toBeCloseTo(chapterReward(s0) / 2);
    expect(s1.combo).toBe(3);
    expect(s1.chapters.safety.progress).toBe(0);
  });

  it("chapterMistake resets the combo and the chapter streak, keeps the best", () => {
    const s1 = run(open(), { type: "chapterSolve", chapterId: "safety" }, { type: "chapterSolve", chapterId: "safety" });
    const s2 = reduce(s1, { type: "chapterMistake", chapterId: "safety" });
    expect(s2.combo).toBe(0);
    expect(s2.stats.mistakes).toBe(1);
    expect(s2.chapters.safety).toEqual({ progress: 2, streak: 0, best: 2 });
    expect(reduce(s1, { type: "chapterMistake" }).chapters.safety.streak).toBe(2);
  });

  it("chapterRound counts one clean round and pays ten drills", () => {
    const s0 = open();
    const s1 = reduce(s0, { type: "chapterRound", chapterId: "italian" });
    expect(s1.chapters.italian.progress).toBe(1);
    expect(s1.insight).toBeCloseTo(10 * chapterReward(s0));
    expect(s1.stats.chapterRounds).toBe(1);
  });

  it("ignores locked or unknown chapters; progress survives Promotion", () => {
    const fresh = make();
    expect(reduce(fresh, { type: "chapterSolve", chapterId: "safety" })).toBe(fresh);
    expect(reduce(fresh, { type: "chapterRound", chapterId: "nope" as never })).toBe(fresh);
    const s = run(
      make((s) => {
        s.bestTitle = 5;
        s.titles = 5;
        s.runInsight = 4 * 5e10;
      }),
      { type: "chapterRound", chapterId: "endgames" },
      { type: "promote" },
    );
    expect(s.titles).toBe(0);
    expect(s.chapters.endgames.progress).toBe(1);
    // Still open after Promotion.
    expect(reduce(s, { type: "chapterRound", chapterId: "endgames" }).chapters.endgames.progress).toBe(2);
  });
});

describe("gameResult (SPEC §12.4)", () => {
  const sparring = () =>
    make((s) => {
      s.bestTitle = 5;
      s.titles = 5;
      for (const id of LESSON_IDS) {
        s.lessons[id].unlocked = true;
        s.lessons[id].mastery = 5;
      }
      s.lessons.queen.students = 30;
    });

  it("pays the sparring win once per bot per 10 minutes and counts the stats", () => {
    const s0 = sparring();
    const full = gameReward(s0, { bot: "b400", mode: "sparring", result: "win", now: NOW });
    const s1 = reduce(s0, { type: "gameResult", bot: "b400", mode: "sparring", result: "win", now: NOW });
    expect(s1.insight).toBeCloseTo(full.amount);
    expect(s1.play.sparringRewardAt.b400).toBe(NOW);
    expect(s1.play.botWins.b400).toBe(1);
    expect(s1.play.bestBotBeaten).toBe("b400");
    expect(s1.stats).toMatchObject({ gamesPlayed: 1, gamesWon: 1, gamesDrawn: 0 });
    // Again within 10 minutes: the small reward, the timestamp stays.
    const s2 = reduce(s1, { type: "gameResult", bot: "b400", mode: "sparring", result: "win", now: NOW + 60_000 });
    const small = gameReward(s1, { bot: "b400", mode: "sparring", result: "win", now: NOW + 60_000 });
    expect(small.kind).toBe("other");
    expect(small.minutes).toBe(1);
    expect(s2.insight - s1.insight).toBeCloseTo(small.amount);
    expect(s2.play.sparringRewardAt.b400).toBe(NOW);
    const s3 = reduce(s2, { type: "gameResult", bot: "b400", mode: "sparring", result: "win", now: NOW + SPARRING_REWARD_COOLDOWN_MS });
    expect(s3.play.sparringRewardAt.b400).toBe(NOW + SPARRING_REWARD_COOLDOWN_MS);
    const draw = reduce(s3, { type: "gameResult", bot: "b600", mode: "sparring", result: "draw", now: NOW });
    expect(draw.stats).toMatchObject({ gamesPlayed: 4, gamesWon: 3, gamesDrawn: 1 });
    expect(draw.play.bestBotBeaten).toBe("b400");
  });

  it("rejects locked bots, bad input and rival games that are not due", () => {
    const fresh = make();
    expect(reduce(fresh, { type: "gameResult", bot: "b400", mode: "sparring", result: "win", now: NOW })).toBe(fresh);
    const s0 = sparring();
    expect(reduce(s0, { type: "gameResult", bot: "b900", mode: "sparring", result: "win", now: NOW })).toBe(s0);
    expect(reduce(s0, { type: "gameResult", bot: "b9" as never, mode: "sparring", result: "win", now: NOW })).toBe(s0);
    expect(reduce(s0, { type: "gameResult", bot: "b400", mode: "sparring", result: "won" as never, now: NOW })).toBe(s0);
    expect(reduce(s0, { type: "gameResult", bot: "b400", mode: "blitz" as never, result: "win", now: NOW })).toBe(s0);
    expect(reduce(s0, { type: "gameResult", bot: "b400", mode: "rival", result: "win", now: NOW })).toBe(s0);
    // Castellan's chapters are missing.
    expect(reduce(s0, { type: "gameResult", bot: "b800", mode: "rival", result: "win", now: NOW })).toBe(s0);
  });

  it("rival flow: gameResult (10 minutes) then matchResult (title)", () => {
    const s0 = readyFor(6);
    s0.lessons.queen.students = 30;
    const reward = gameReward(s0, { bot: "b800", mode: "rival", result: "win", now: NOW });
    expect(reward.kind).toBe("rivalWin");
    const s1 = run(
      s0,
      { type: "gameResult", bot: "b800", mode: "rival", result: "win", now: NOW },
      { type: "matchResult", rivalId: "castellan", won: true, result: "win", now: NOW },
    );
    expect(s1.titles).toBe(6);
    expect(s1.insight).toBeCloseTo(reward.amount);
    expect(s1.play.bestBotBeaten).toBe("b800");
    // The other order works too.
    const s2 = run(
      s0,
      { type: "matchResult", rivalId: "castellan", won: true, result: "win", now: NOW },
      { type: "gameResult", bot: "b800", mode: "rival", result: "win", now: NOW },
    );
    expect(s2.titles).toBe(6);
    expect(s2.stats.gamesWon).toBe(1);
  });
});

describe("tutorial actions (SPEC §12.5)", () => {
  it("a fresh game starts at the first step; advance, skip, restart and the intro", () => {
    const s0 = make();
    expect(s0.tutorial).toEqual({ step: 0, done: false, introSeen: false, introCheckmate: false });
    const s1 = reduce(s0, { type: "tutorialAdvance", step: "lessonCard" });
    expect(tutorialProgress(s1).step).toBe("selectPiece");
    // A stale advance for another step does nothing.
    expect(reduce(s1, { type: "tutorialAdvance", step: "lessonCard" })).toBe(s1);
    const s2 = reduce(s1, { type: "tutorialAdvance" });
    expect(tutorialProgress(s2).step).toBe("moveToStar");
    // Solving moves on by itself.
    const s3 = reduce(s2, { type: "solve", lessonId: "pawn" });
    expect(tutorialProgress(s3).step).toBe("solveMore");
    const skipped = reduce(s3, { type: "tutorialSkip" });
    expect(tutorialProgress(skipped)).toMatchObject({ step: null, done: true });
    expect(reduce(skipped, { type: "tutorialSkip" })).toBe(skipped);
    const again = reduce(skipped, { type: "tutorialRestart" });
    expect(again.tutorial).toMatchObject({ step: 0, done: false });
    expect(tutorialProgress(again).step).toBe("solveMore");
    const intro = reduce(s0, { type: "introSeen" });
    expect(intro.tutorial.introSeen).toBe(true);
    expect(reduce(intro, { type: "introSeen" })).toBe(intro);
  });

  it("dismissing the last bubble finishes the tutorial", () => {
    const s0 = make((s) => (s.bestTitle = 1));
    expect(tutorialProgress(s0).step).toBe("finished");
    const s1 = reduce(s0, { type: "tutorialAdvance", step: "finished" });
    expect(s1.tutorial.done).toBe(true);
    expect(reduce(s1, { type: "tutorialAdvance" })).toBe(s1);
  });

  it("Promotion keeps chapters, games and the tutorial", () => {
    const s0 = make((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = 4 * 5e10;
      s.tutorial.done = true;
      s.play.botWins.b400 = 2;
      s.chapters.safety.progress = 7;
    });
    const s1 = reduce(s0, { type: "promote" });
    expect(s1.stats.promotions).toBe(1);
    expect(s1.tutorial.done).toBe(true);
    expect(s1.play.botWins.b400).toBe(2);
    expect(s1.chapters.safety.progress).toBe(7);
  });
});
