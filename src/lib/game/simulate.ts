// Scripted player used to check the pacing targets of SPEC §7 / §12. Deterministic and pure.
import type { ChapterId } from "../curriculumIds";
import type { LessonId } from "../lessonIds";
import {
  CHAPTER_KIND,
  CROWN_UPGRADES,
  LESSONS,
  MISSION_MILESTONES,
  MISSION_TARGET,
  PROMOTION_MIN_TITLE,
  UPGRADES,
  type RivalDef,
} from "./constants";
import { masteryLevelFor } from "./math";
import { reduce } from "./reducer";
import {
  canHireStudents,
  chapterStatus,
  checkmateCount,
  coachInfo,
  crownsOnPromote,
  hireQuote,
  lessonProduction,
  lessonStatus,
  matchStatus,
  promotionStatus,
  totalProduction,
  upgradeRows,
} from "./selectors";
import { createInitialState } from "./state";
import type { GameAction, GameState } from "./types";

export interface SimOptions {
  /** Simulated time limit (hours). Default 16. */
  maxHours?: number;
  /** Seconds between manual solves. Default 3. */
  solveEvery?: number;
  /** Every n-th answer is a mistake (resets the combo). Default 15. */
  mistakeEvery?: number;
  /**
   * Promote once no title was won for this many minutes (and the gain at least doubles total
   * Crowns). Default 45.
   */
  promoteAfterStallMinutes?: number;
  /**
   * Leave the Auto-Promotion toggle on once bought. Default false: the scripted player plays for
   * the World Champion and promotes by hand (Auto-Promotion would otherwise chain promotions as
   * soon as each run doubles the Crowns).
   */
  useAutoPromotion?: boolean;
  /**
   * Stop once the Club Champion is beaten and the mission (100,000 checkmates) is complete.
   * Default true.
   */
  stopOnWin?: boolean;
  /** Seconds per Master Class drill while a required chapter lacks its star. Default 4. */
  drillEvery?: number;
  /** Seconds per clean line / endgame round. Default 60. */
  roundSeconds?: number;
  /** Seconds per full game against a rival. Default 8 minutes. */
  gameSeconds?: number;
  /** Games needed per game rival (all but the last are lost): rival index → attempts. Default 7 and 8: 2. */
  gameAttempts?: (rivalIndex: number) => number;
  /** Called after every simulated second (for debugging the balance). */
  trace?: (t: number, state: GameState) => void;
}

export interface SimEvent {
  /** Seconds since start. */
  t: number;
  kind:
    | "title"
    | "unlock"
    | "promotionEligible"
    | "promotion"
    | "worldChampion"
    | "crownUpgrade"
    | "game"
    | "star"
    | "mission";
  detail: string;
}

export interface SimResult {
  events: SimEvent[];
  /** Time (s) spent in rival games and Master Class chapters. */
  gameSeconds: number;
  chapterSeconds: number;
  /** First time (s) each title 1..8 was reached in any run. */
  firstTitleAt: Record<number, number>;
  /** First time (s) Promotion became available. */
  promotionEligibleAt: number | null;
  /** Time (s) of each Promotion. */
  promotionsAt: number[];
  worldChampionAt: number | null;
  /** Time (s) the mission was complete (100,000 checkmates), and the best title then. */
  missionAt: number | null;
  missionBestTitle: number | null;
  /** First time (s) each checkmate milestone was reached. */
  milestonesAt: Record<number, number>;
  final: GameState;
}

const START = 1_700_000_000_000;

function bestStudentBuy(state: GameState): LessonId | null {
  const total = totalProduction(state);
  let best: LessonId | null = null;
  let bestValue = -1;
  for (const def of LESSONS) {
    if (!canHireStudents(state, def.id)) continue;
    const q = hireQuote(state, def.id, 1);
    if (!q.affordable) continue;
    const before = lessonProduction(state, def.id);
    const after = lessonProduction(
      { ...state, lessons: { ...state.lessons, [def.id]: { ...state.lessons[def.id], students: state.lessons[def.id].students + 1 } } },
      def.id,
    );
    // Value = production gained per Insight, with a small bonus for keeping up while total is 0.
    const value = (after - before + (total === 0 ? 1e-9 : 0)) / q.cost;
    if (value > bestValue) {
      bestValue = value;
      best = def.id;
    }
  }
  return best;
}

/** One round of greedy buying. Returns the new state. */
function buyGreedily(state: GameState): GameState {
  let s = state;
  const d = (a: GameAction) => (s = reduce(s, a));
  // 1. Lesson unlocks, cheapest first.
  for (const def of LESSONS) {
    if (lessonStatus(s, def.id).affordable) d({ type: "unlockLesson", lessonId: def.id });
  }
  // 2. Upgrades and coaches, cheapest first.
  for (let i = 0; i < 20; i++) {
    const rows = upgradeRows(s).filter((r) => r.affordable && r.action);
    if (rows.length === 0) break;
    rows.sort((a, b) => a.cost - b.cost);
    d(rows[0].action as GameAction);
  }
  // 3. Save for an unlock that is reachable within a minute.
  const production = totalProduction(s);
  const saving = LESSONS.some((def) => {
    const st = lessonStatus(s, def.id);
    return st.unlockable && !st.affordable && st.unlockCost <= s.insight + production * 60;
  });
  if (saving) return s;
  // 4. Students, best production per Insight first.
  for (let i = 0; i < 400; i++) {
    const id = bestStudentBuy(s);
    if (!id) break;
    d({ type: "hire", lessonId: id, amount: 1 });
  }
  return s;
}

/** A chapter the next rival needs that is open and has no star yet. */
function chapterToWork(state: GameState, rival: RivalDef | null): ChapterId | null {
  if (!rival) return null;
  for (const id of rival.requiredChapters) {
    const st = chapterStatus(state, id);
    if (st.unlocked && st.stars < 1) return id;
  }
  return null;
}

function pickLesson(state: GameState, counter: number): LessonId {
  const unlocked = LESSONS.filter((l) => state.lessons[l.id].unlocked);
  const fresh = unlocked.find((l) => masteryLevelFor(state.lessons[l.id].mastery) < 1);
  if (fresh) return fresh.id;
  return unlocked[counter % unlocked.length].id;
}

export function simulate(options: SimOptions = {}): SimResult {
  const maxSeconds = (options.maxHours ?? 16) * 3600;
  const solveEvery = options.solveEvery ?? 3;
  const mistakeEvery = options.mistakeEvery ?? 15;
  const stall = (options.promoteAfterStallMinutes ?? 45) * 60;
  const stopOnWin = options.stopOnWin ?? true;
  const drillEvery = options.drillEvery ?? 4;
  const roundSeconds = options.roundSeconds ?? 60;
  const gameSeconds = options.gameSeconds ?? 8 * 60;
  const gameAttempts = options.gameAttempts ?? ((index: number) => (index >= 7 ? 2 : 1));

  let s = createInitialState(START);
  const d = (a: GameAction) => (s = reduce(s, a));
  if (!(options.useAutoPromotion ?? false)) d({ type: "setAutoPromote", enabled: false });
  // The intro ends with one guided checkmate (SPEC §12.6).
  d({ type: "introSeen" });
  d({ type: "introCheckmate" });
  const events: SimEvent[] = [];
  const firstTitleAt: Record<number, number> = {};
  let promotionEligibleAt: number | null = null;
  const promotionsAt: number[] = [];
  let worldChampionAt: number | null = null;
  let missionAt: number | null = null;
  let missionBestTitle: number | null = null;
  const milestonesAt: Record<number, number> = {};
  let answers = 0;
  let lastTitleAt = 0;
  let lastTitles = 0;
  let lastPromotions = 0;
  const unlockedSeen = new Set<string>(["pawn"]);
  // The player is busy with one thing at a time: a rival game or a chapter (no lesson solving then).
  let game: { rival: RivalDef; endsAt: number; win: boolean } | null = null;
  let round: { chapterId: ChapterId; endsAt: number } | null = null;
  let nextDrillAt = 0;
  const losses: Record<string, number> = {};
  let spentInGames = 0;
  let spentInChapters = 0;

  for (let t = 1; t <= maxSeconds; t++) {
    const now = START + t * 1000;
    d({ type: "tick", now });

    if (game) {
      spentInGames += 1;
      if (t >= game.endsAt) {
        const { rival, win } = game;
        game = null;
        const result = win ? "win" : "loss";
        d({ type: "gameResult", bot: rival.bot!, mode: "rival", result, now, byCheckmate: win });
        d({ type: "matchResult", rivalId: rival.id, won: win, result, now });
        if (!win) losses[rival.id] = (losses[rival.id] ?? 0) + 1;
        events.push({ t, kind: "game", detail: `${rival.id} ${result}` });
      }
    } else if (round) {
      spentInChapters += 1;
      if (t >= round.endsAt) {
        d({ type: "chapterRound", chapterId: round.chapterId });
        events.push({ t, kind: "star", detail: `${round.chapterId} round` });
        round = null;
      }
    } else {
      const chapter = chapterToWork(s, matchStatus(s, now).rival);
      if (chapter && CHAPTER_KIND[chapter] !== "drill") {
        round = { chapterId: chapter, endsAt: t + roundSeconds };
        spentInChapters += 1;
      } else if (chapter) {
        spentInChapters += 1;
        if (t >= nextDrillAt) {
          d({ type: "chapterSolve", chapterId: chapter });
          nextDrillAt = t + drillEvery;
          if (chapterStatus(s, chapter).stars >= 1) events.push({ t, kind: "star", detail: chapter });
        }
      } else if (t % solveEvery === 0) {
        answers += 1;
        if (answers % mistakeEvery === 0) d({ type: "mistake" });
        else d({ type: "solve", lessonId: pickLesson(s, answers), hinted: false, source: "manual" });
      }
    }

    const match = matchStatus(s, now);
    if (!game && !round && match.canStart && match.rival) {
      const rival = match.rival;
      const concedes = s.crownUpgrades.reputation && rival.index <= s.bestTitle;
      if (rival.kind === "game" && concedes) {
        // Reputation: the rival concedes on the next tick, no game needed.
      } else if (rival.kind === "game") {
        const win = (losses[rival.id] ?? 0) + 1 >= gameAttempts(rival.index);
        game = { rival, endsAt: t + gameSeconds, win };
      } else {
        d({ type: "matchResult", rivalId: rival.id, won: true, mistakes: 0, now });
      }
    }

    s = buyGreedily(s);

    // Crown upgrades, in table order (cheapest first).
    for (const def of CROWN_UPGRADES) {
      if (!s.crownUpgrades[def.id] && s.crowns >= def.cost) {
        d({ type: "buyCrownUpgrade", id: def.id });
        events.push({ t, kind: "crownUpgrade", detail: def.name });
      }
    }

    // Bookkeeping.
    for (const def of LESSONS) {
      if (s.lessons[def.id].unlocked && !unlockedSeen.has(def.id)) {
        unlockedSeen.add(def.id);
        events.push({ t, kind: "unlock", detail: def.id });
      }
    }
    if (s.stats.promotions !== lastPromotions) {
      // Auto-Promotion fired inside a tick.
      lastPromotions = s.stats.promotions;
      promotionsAt.push(t);
      events.push({ t, kind: "promotion", detail: `auto, crowns earned ${s.crownsEarned}` });
      lastTitles = 0;
      lastTitleAt = t;
    }
    if (s.titles !== lastTitles) {
      if (s.titles > lastTitles) {
        lastTitleAt = t;
        events.push({ t, kind: "title", detail: `title ${s.titles} (run ${s.stats.promotions + 1})` });
        for (let i = lastTitles + 1; i <= s.titles; i++) if (firstTitleAt[i] === undefined) firstTitleAt[i] = t;
      }
      lastTitles = s.titles;
    }
    if (promotionEligibleAt === null && s.titles >= PROMOTION_MIN_TITLE && promotionStatus(s).available) {
      promotionEligibleAt = t;
      events.push({ t, kind: "promotionEligible", detail: `gain ${crownsOnPromote(s)}` });
    }
    for (const m of MISSION_MILESTONES) {
      if (milestonesAt[m] === undefined && checkmateCount(s) >= m) {
        milestonesAt[m] = t;
        events.push({ t, kind: "mission", detail: `${m} checkmates (title ${s.titles}, best ${s.bestTitle})` });
      }
    }
    if (missionAt === null && checkmateCount(s) >= MISSION_TARGET) {
      missionAt = t;
      missionBestTitle = s.bestTitle;
    }
    if (worldChampionAt === null && s.won) {
      worldChampionAt = t;
      events.push({ t, kind: "worldChampion", detail: `promotions ${s.stats.promotions}` });
    }
    if (stopOnWin && worldChampionAt !== null && missionAt !== null) break;

    options.trace?.(t, s);

    // Manual promotion once progress stalls and the run at least doubles total Crowns.
    const promo = promotionStatus(s);
    if (!game && promo.available && promo.doublesCrowns && t - lastTitleAt >= stall) {
      d({ type: "promote" });
      lastPromotions = s.stats.promotions;
      promotionsAt.push(t);
      events.push({ t, kind: "promotion", detail: `crowns earned ${s.crownsEarned}` });
      lastTitles = 0;
      lastTitleAt = t;
    }
  }

  return {
    events,
    gameSeconds: spentInGames,
    chapterSeconds: spentInChapters,
    firstTitleAt,
    promotionEligibleAt,
    promotionsAt,
    worldChampionAt,
    missionAt,
    missionBestTitle,
    milestonesAt,
    final: s,
  };
}

/** Helper for debugging the balance: production and coach state per lesson. */
export function describeEconomy(state: GameState): string {
  return LESSONS.filter((l) => state.lessons[l.id].unlocked)
    .map((l) => {
      const ls = state.lessons[l.id];
      return `${l.id}: ${ls.students} st, m${masteryLevelFor(ls.mastery)}, ${lessonProduction(state, l.id).toExponential(2)}/s${coachInfo(state, l.id).owned ? " C" : ""}`;
    })
    .join(" | ") + ` | upgrades ${UPGRADES.map((u) => state.upgrades[u.id]).join("/")}`;
}
