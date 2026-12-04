// The pure game reducer. Never mutates; invalid actions return the same state object.
import { BOT_ELO, CHAPTER_IDS, isBotId, isChapterId, type BotId, type ChapterId } from "../curriculumIds";
import { LESSON_IDS, type LessonId } from "../lessonIds";
import { pendingAchievements, achievementById } from "./achievements";
import {
  BLITZ_MS,
  BLITZ_MULTIPLIER,
  CHAPTER_REQUIRES_TITLE,
  COACH_MAX_BUYS_OFFLINE,
  COACH_MAX_BUYS_PER_TICK,
  COACH_REQUIRES_TITLE,
  FINAL_TITLE,
  LESSON_BY_ID,
  LESSONS,
  LIVE_TICK_MAX_MS,
  MATE_LESSON,
  MATES_PER_ENDGAME_ROUND,
  MISSION_MILESTONES,
  MISSION_TARGET,
  MATCH_COOLDOWN_MS,
  MAX_TOASTS,
  OFFLINE_REPORT_MIN_MS,
  UPGRADE_BY_ID,
  UPGRADES,
  CROWN_UPGRADE_BY_ID,
  isLessonId,
  rivalById,
  rivalByIndex,
  rivalForBot,
  TUTORIAL_STEPS,
} from "./constants";
import { bulkCost, clampAmount, eloFor, maxAffordable } from "./math";
import { sanitizeState } from "./sanitize";
import {
  baseProduction,
  blitzRemainingMs,
  availableBots,
  baseCheckmateRate,
  checkmateCount,
  examCheckmates,
  gameCheckmates,
  canHireStudents,
  chapterReward,
  chapterUnlocked,
  coachChoice,
  coachCost,
  crownsOnPromote,
  gameReward,
  goldenLumpAmount,
  hasEngine,
  manualReward,
  offlineRules,
  promotionStatus,
  rivalRequirements,
  sparringStatus,
  tutorialProgress,
} from "./selectors";
import { applyRunStartBonuses, createInitialState, defaultUpgrades } from "./state";
import type {
  ChapterState,
  GameAction,
  GameMode,
  GameOutcome,
  GameState,
  GoldenReward,
  HireAmount,
  LessonState,
  OfflineReport,
  Settings,
  SolveGrade,
  Toast,
  ToastKind,
  UpgradeId,
} from "./types";

// ================================================================ small helpers

function setLesson(state: GameState, id: LessonId, patch: Partial<LessonState>): GameState {
  return { ...state, lessons: { ...state.lessons, [id]: { ...state.lessons[id], ...patch } } };
}

function spend(state: GameState, cost: number): GameState {
  return { ...state, insight: clampAmount(state.insight - cost) };
}

/** Adds earned Insight to the balance, the run total (Elo) and the lifetime stat. */
export function addInsight(state: GameState, amount: number): GameState {
  const gain = clampAmount(amount);
  if (gain <= 0) return state;
  return {
    ...state,
    insight: clampAmount(state.insight + gain),
    runInsight: clampAmount(state.runInsight + gain),
    stats: { ...state.stats, totalInsight: clampAmount(state.stats.totalInsight + gain) },
  };
}

/** Adds delivered checkmates (fractions kept) to the lifetime counter. */
export function addCheckmates(state: GameState, amount: number): GameState {
  const gain = clampAmount(amount);
  if (gain <= 0) return state;
  return { ...state, stats: { ...state.stats, checkmates: clampAmount(state.stats.checkmates + gain) } };
}

function pushToast(state: GameState, kind: ToastKind, refId: string, text: string, detail?: string): GameState {
  const toast: Toast = { id: state.nextToastId, kind, refId, text, ...(detail ? { detail } : {}) };
  return {
    ...state,
    toasts: [...state.toasts, toast].slice(-MAX_TOASTS),
    nextToastId: state.nextToastId + 1,
  };
}

function withAchievements(state: GameState): GameState {
  const ids = pendingAchievements(state);
  if (ids.length === 0) return state;
  let s: GameState = { ...state, achievements: [...state.achievements, ...ids] };
  for (const id of ids) {
    const def = achievementById(id);
    s = pushToast(s, "achievement", id, `Achievement: ${def?.name ?? id}`, def?.description);
  }
  return s;
}

/** One toast for the highest checkmate milestone crossed between `prev` and `next`. */
function withMissionToast(prev: GameState, next: GameState): GameState {
  const before = checkmateCount(prev);
  const after = checkmateCount(next);
  if (after <= before) return next;
  const crossed = MISSION_MILESTONES.filter((m) => before < m && after >= m);
  if (crossed.length === 0) return next;
  const top = crossed[crossed.length - 1];
  if (top >= MISSION_TARGET) {
    return pushToast(next, "mission", String(top), "Mission complete: 100,000 checkmates!", "Your academy is a checkmate machine. Student production +10 %.");
  }
  const text = top === 1 ? "Your first checkmate!" : `${String(top).replace(/\B(?=(\d{3})+(?!\d))/g, ",")} checkmates!`;
  return pushToast(next, "mission", String(top), text, "Student production +10 %.");
}

// ================================================================ purchases (shared with automation)

export function tryUnlock(state: GameState, id: LessonId): GameState {
  const def = LESSON_BY_ID[id];
  const l = state.lessons[id];
  if (!def || l.unlocked || state.titles < def.requiresTitle || state.insight < def.unlockCost) return state;
  return setLesson(spend(state, def.unlockCost), id, { unlocked: true });
}

export function tryHire(state: GameState, id: LessonId, amount: HireAmount): GameState {
  if (!canHireStudents(state, id)) return state;
  const def = LESSON_BY_ID[id];
  const owned = state.lessons[id].students;
  const count = amount === "max" ? maxAffordable(def.studentBaseCost, owned, state.insight) : amount;
  if (!(count >= 1)) return state;
  const cost = bulkCost(def.studentBaseCost, owned, count);
  if (!Number.isFinite(cost) || state.insight < cost) return state;
  const s = setLesson(spend(state, cost), id, { students: owned + count });
  return { ...s, stats: { ...s.stats, studentsHired: s.stats.studentsHired + count } };
}

export function tryBuyUpgrade(state: GameState, id: UpgradeId): GameState {
  const def = UPGRADE_BY_ID[id];
  if (!def) return state;
  const level = state.upgrades[id];
  const next = def.levels[level];
  if (!next || state.titles < next.requiresTitle || state.insight < next.cost) return state;
  const s = spend(state, next.cost);
  return { ...s, upgrades: { ...s.upgrades, [id]: level + 1 } };
}

export function tryBuyCoach(state: GameState, id: LessonId): GameState {
  const l = state.lessons[id];
  const cost = coachCost(id);
  if (l.coach || !l.unlocked || state.titles < COACH_REQUIRES_TITLE || state.insight < cost) return state;
  return setLesson(spend(state, cost), id, { coach: true, coachEnabled: true });
}

// ================================================================ titles and promotion

/** What a title opens for the first time (said in its toast): the Master Class, new chapters, Play. */
function titleOpens(before: GameState, after: GameState): string[] {
  const opens = (best: number) => CHAPTER_IDS.filter((id) => CHAPTER_REQUIRES_TITLE[id] <= best);
  const was = opens(before.bestTitle).length;
  const now = opens(after.bestTitle).length;
  const parts: string[] = [];
  if (now > was) parts.push(was === 0 ? "The Master Class opens." : "New chapters in the Master Class.");
  if (!sparringStatus(before).unlocked && sparringStatus(after).unlocked) parts.push("Play opens: full games against bots.");
  return parts;
}

function grantTitle(state: GameState, index: number, via: "match" | "reputation"): GameState {
  const rival = rivalByIndex(index);
  if (!rival) return state;
  const firstWin = index === FINAL_TITLE && !state.won;
  let s: GameState = {
    ...state,
    titles: index,
    bestTitle: Math.max(state.bestTitle, index),
    won: state.won || index === FINAL_TITLE,
  };
  // Exam titles count as checkmates by hand, in every run and through Reputation (SPEC §12.6).
  const mates = examCheckmates(rival.id);
  s = addCheckmates(s, mates);
  const detail = [
    "All production ×2.",
    mates > 0 ? `+${mates} checkmates.` : "",
    ...titleOpens(state, s),
  ]
    .filter((part) => part !== "")
    .join(" ");
  s = pushToast(
    s,
    "title",
    rival.id,
    `Title won: ${rival.title}`,
    via === "reputation" ? `${rival.name} conceded. ${detail}` : detail,
  );
  if (firstWin) s = pushToast(s, "victory", rival.id, `You are the ${rival.title}!`);
  return s;
}

function promote(state: GameState): GameState {
  if (!promotionStatus(state).available) return state;
  const gain = crownsOnPromote(state);
  const lessons = { ...state.lessons };
  for (const id of LESSON_IDS) {
    lessons[id] = { ...lessons[id], students: 0, coach: false, coachEnabled: false };
  }
  let s: GameState = {
    ...state,
    insight: 0,
    runInsight: 0,
    combo: 0,
    lessons,
    titles: 0,
    matchCooldownUntil: 0,
    blitzUntil: 0,
    upgrades: defaultUpgrades(),
    crowns: state.crowns + gain,
    crownsEarned: state.crownsEarned + gain,
    stats: { ...state.stats, promotions: state.stats.promotions + 1 },
  };
  s = applyRunStartBonuses(s);
  return pushToast(s, "promotion", "promotion", `Promotion! +${gain} Crown${gain === 1 ? "" : "s"}`);
}

// ================================================================ Golden Knight

function catchGoldenKnight(state: GameState, reward: GoldenReward, now: number): GameState {
  if (reward !== "blitz" && reward !== "lump") return state;
  let s: GameState;
  if (reward === "blitz") {
    if (!Number.isFinite(now) || now < 0) return state;
    // Starts Blitz, or restarts it at full length (never shortens a later end).
    s = { ...state, blitzUntil: Math.max(state.blitzUntil, now + BLITZ_MS) };
  } else {
    s = addInsight(state, goldenLumpAmount(state));
  }
  return { ...s, stats: { ...s.stats, goldenKnights: s.stats.goldenKnights + 1 } };
}

// ================================================================ automation (run by tick / offline)

const MANAGER_MAX_BUYS = 64;

function managerBuy(state: GameState): GameState {
  let s = state;
  for (let i = 0; i < MANAGER_MAX_BUYS; i++) {
    // Cheapest affordable unlock, upgrade level or coach.
    let best: { cost: number; apply: (st: GameState) => GameState } | null = null;
    const consider = (cost: number, ok: boolean, apply: (st: GameState) => GameState) => {
      if (ok && s.insight >= cost && (!best || cost < best.cost)) best = { cost, apply };
    };
    for (const def of LESSONS) {
      const l = s.lessons[def.id];
      if (!l.unlocked) consider(def.unlockCost, s.titles >= def.requiresTitle, (st) => tryUnlock(st, def.id));
      else if (!l.coach)
        consider(coachCost(def.id), s.titles >= COACH_REQUIRES_TITLE, (st) => tryBuyCoach(st, def.id));
    }
    for (const def of UPGRADES) {
      const next = def.levels[s.upgrades[def.id]];
      if (next) consider(next.cost, s.titles >= next.requiresTitle, (st) => tryBuyUpgrade(st, def.id));
    }
    const chosen = best as { cost: number; apply: (st: GameState) => GameState } | null;
    if (!chosen) break;
    const next = chosen.apply(s);
    if (next === s) break;
    s = next;
  }
  return s;
}

/**
 * The Head Coach (SPEC §12.2): the enabled coaches act as one buyer. It buys the student with the
 * shortest payback time (`coachChoice`) one at a time while affordable, at most `maxBuys` per call;
 * when the best one is unaffordable it saves for it and buys nothing else.
 */
function headCoach(state: GameState, maxBuys: number): GameState {
  let s = state;
  for (let i = 0; i < maxBuys; i++) {
    const choice = coachChoice(s);
    if (!choice || s.insight < choice.cost) break;
    const next = tryHire(s, choice.lessonId, 1);
    if (next === s) break;
    s = next;
  }
  return s;
}

function reputation(state: GameState): GameState {
  if (!state.crownUpgrades.reputation) return state;
  let s = state;
  const currentElo = eloFor(s.runInsight);
  while (s.titles < s.bestTitle) {
    const rival = rivalByIndex(s.titles + 1);
    if (!rival || currentElo < rival.elo) break;
    s = grantTitle(s, rival.index, "reputation");
  }
  return s;
}

function automation(state: GameState, offline: boolean): GameState {
  let s = reputation(state);
  if (s.upgrades.academyManager > 0) s = managerBuy(s);
  s = headCoach(s, offline ? COACH_MAX_BUYS_OFFLINE : COACH_MAX_BUYS_PER_TICK);
  if (s.crownUpgrades.autoPromotion && s.autoPromote && promotionStatus(s).doublesCrowns) s = promote(s);
  return s;
}

// ================================================================ Master Class

function setChapter(state: GameState, id: ChapterId, patch: Partial<ChapterState>): GameState {
  return { ...state, chapters: { ...state.chapters, [id]: { ...state.chapters[id], ...patch } } };
}

/** One more clean drill / round: progress, streak and best. */
function chapterProgress(state: GameState, id: ChapterId): GameState {
  const c = state.chapters[id];
  const streak = c.streak + 1;
  return setChapter(state, id, { progress: c.progress + 1, streak, best: Math.max(c.best, streak) });
}

function chapterSolve(
  state: GameState,
  id: ChapterId,
  hinted: boolean,
  grade: SolveGrade | undefined,
  mates: number | undefined,
): GameState {
  if (!isChapterId(id) || !chapterUnlocked(state, id)) return state;
  const g = grade === 0 || grade === 1 || grade === 2 ? grade : 0;
  let s = addInsight(state, chapterReward(state, { hinted, grade: g }));
  // Every correct drill of the Mating Patterns chapter is a checkmate (a mate in two: two).
  if (id === "mates") s = addCheckmates(s, mates === 2 ? 2 : 1);
  // Like a manual solve: an un-hinted answer raises the combo; a hinted one pays half and counts nothing.
  const combo = hinted ? state.combo : state.combo + 1;
  if (!hinted) s = chapterProgress(s, id);
  return {
    ...s,
    combo,
    stats: { ...s.stats, chapterSolves: s.stats.chapterSolves + 1, bestCombo: Math.max(s.stats.bestCombo, combo) },
  };
}

function chapterRound(state: GameState, id: ChapterId): GameState {
  if (!isChapterId(id) || !chapterUnlocked(state, id)) return state;
  // A round pays ten drill rewards at the current combo; it does not change the combo itself.
  let s = chapterProgress(addInsight(state, chapterReward(state, { round: true })), id);
  if (id === "endgames") s = addCheckmates(s, MATES_PER_ENDGAME_ROUND);
  return { ...s, stats: { ...s.stats, chapterRounds: s.stats.chapterRounds + 1 } };
}

// ================================================================ games against bots

function isOutcome(v: unknown): v is GameOutcome {
  return v === "win" || v === "draw" || v === "loss";
}

/** A rival game may be reported for the current game rival or the one just beaten (either order). */
function rivalGameAllowed(state: GameState, bot: BotId): boolean {
  const rival = rivalForBot(bot);
  if (!rival || rival.kind !== "game") return false;
  if (rival.index === state.titles) return true;
  return rival.index === state.titles + 1 && rivalRequirements(state, rival.id).every((r) => r.met);
}

function gameResult(
  state: GameState,
  bot: BotId,
  mode: GameMode,
  result: GameOutcome,
  now: number,
  byCheckmate: boolean,
): GameState {
  if (!isBotId(bot) || !isOutcome(result) || !Number.isFinite(now)) return state;
  if (mode === "sparring") {
    if (!availableBots(state).includes(bot)) return state;
  } else if (mode === "rival") {
    if (!rivalGameAllowed(state, bot)) return state;
  } else {
    return state;
  }
  const reward = gameReward(state, { bot, mode, result, now });
  const won = result === "win";
  let s = addInsight(state, reward.amount);
  // Counted at the rate before this win (a first win against a bot raises the rate afterwards).
  if (won && byCheckmate) s = addCheckmates(s, gameCheckmates(state, mode));
  const play = { ...s.play };
  if (won) {
    play.botWins = { ...play.botWins, [bot]: play.botWins[bot] + 1 };
    if (!play.bestBotBeaten || BOT_ELO[bot] > BOT_ELO[play.bestBotBeaten]) play.bestBotBeaten = bot;
  }
  if (reward.kind === "sparringWin") play.sparringRewardAt = { ...play.sparringRewardAt, [bot]: now };
  s = {
    ...s,
    play,
    stats: {
      ...s.stats,
      gamesPlayed: s.stats.gamesPlayed + 1,
      gamesWon: s.stats.gamesWon + (won ? 1 : 0),
      gamesDrawn: s.stats.gamesDrawn + (result === "draw" ? 1 : 0),
    },
  };
  return s;
}

// ================================================================ time

function mergeOffline(prev: OfflineReport | null, next: OfflineReport): OfflineReport {
  if (!prev) return next;
  return {
    elapsedMs: prev.elapsedMs + next.elapsedMs,
    creditedMs: prev.creditedMs + next.creditedMs,
    gain: clampAmount(prev.gain + next.gain),
    efficiency: next.efficiency,
    capped: prev.capped || next.capped,
  };
}

/**
 * Advances the clock to `now`. Live gaps (≤ LIVE_TICK_MAX_MS) are credited at 100 %; longer gaps
 * and explicit offline catch-ups use the offline cap and efficiency and produce an offline report.
 * Both paths move `lastSeen`, so running one after the other never counts time twice.
 */
function advance(state: GameState, now: number, forceOffline: boolean): GameState {
  if (!Number.isFinite(now)) return state;
  const elapsed = now - state.lastSeen;
  if (!(elapsed > 0)) {
    // Clock moved backwards (or no time passed): move the marker, credit nothing. A Blitz end
    // now further away than one Blitz is pulled back, so a clock change cannot stretch it.
    if (now === state.lastSeen) return state;
    return { ...state, lastSeen: now, blitzUntil: Math.min(state.blitzUntil, now + BLITZ_MS) };
  }
  const offline = forceOffline || elapsed > LIVE_TICK_MAX_MS;
  const rules = offlineRules(state);
  const credited = Math.min(elapsed, rules.capMs);
  const efficiency = offline ? rules.efficiency : 1;
  // Blitz covers only the part of the credited time before it ends (offline too: an absence gets
  // what was left of the 30 s, at offline efficiency, never more).
  const boostedMs = Math.min(credited, blitzRemainingMs(state, state.lastSeen));
  const effectiveMs = credited + boostedMs * (BLITZ_MULTIPLIER - 1);
  const gain = clampAmount(baseProduction(state) * (effectiveMs / 1000) * efficiency);
  // The academy's checkmates follow the same time, Blitz and efficiency rules as Insight.
  const mates = baseCheckmateRate(state) * (effectiveMs / 1000) * efficiency;
  // Ended Blitz is cleared; one that ends further away than a full Blitz (odd clocks) is pulled in.
  const blitzUntil = state.blitzUntil > now ? Math.min(state.blitzUntil, now + BLITZ_MS) : 0;
  let s = addCheckmates(addInsight({ ...state, lastSeen: now, blitzUntil }, gain), mates);
  if (offline) {
    if (gain > 0 && elapsed > OFFLINE_REPORT_MIN_MS) {
      s = {
        ...s,
        offline: mergeOffline(s.offline, {
          elapsedMs: elapsed,
          creditedMs: credited,
          gain,
          efficiency,
          capped: elapsed > rules.capMs,
        }),
      };
    }
  } else {
    s = { ...s, stats: { ...s.stats, timePlayedMs: s.stats.timePlayedMs + elapsed } };
  }
  return automation(s, offline);
}

// ================================================================ settings

function setSetting(state: GameState, key: keyof Settings, value: unknown): GameState {
  let v: Settings[keyof Settings];
  if (key === "volume") {
    if (typeof value !== "number" || !Number.isFinite(value)) return state;
    v = Math.min(1, Math.max(0, value));
  } else {
    if (typeof value !== "boolean") return state;
    v = value;
  }
  if (!(key in state.settings) || state.settings[key] === v) return state;
  return { ...state, settings: { ...state.settings, [key]: v } };
}

// ================================================================ reducer

function apply(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "tick":
      return advance(state, action.now, false);

    case "applyOffline":
      return advance(state, action.now, true);

    case "dismissOffline":
      return state.offline ? { ...state, offline: null } : state;

    case "solve": {
      const id = action.lessonId;
      if (!isLessonId(id) || !state.lessons[id].unlocked) return state;
      if (action.source === "engine") {
        if (!hasEngine(state)) return state;
        let s = addInsight(state, manualReward(state, id, { source: "engine" }));
        if (id === MATE_LESSON) s = addCheckmates(s, 1);
        return { ...s, stats: { ...s.stats, engineSolves: s.stats.engineSolves + 1 } };
      }
      const hinted = action.hinted === true;
      const reward = manualReward(state, id, { hinted, grade: action.grade });
      let s = addInsight(state, reward);
      if (id === MATE_LESSON) s = addCheckmates(s, 1);
      const combo = hinted ? state.combo : state.combo + 1;
      const l = s.lessons[id];
      return {
        ...setLesson(s, id, { mastery: l.mastery + 1 }),
        combo,
        stats: {
          ...s.stats,
          manualSolves: s.stats.manualSolves + 1,
          hintedSolves: s.stats.hintedSolves + (hinted ? 1 : 0),
          bestCombo: Math.max(s.stats.bestCombo, combo),
        },
      };
    }

    case "mistake":
      return { ...state, combo: 0, stats: { ...state.stats, mistakes: state.stats.mistakes + 1 } };

    case "unlockLesson":
      return isLessonId(action.lessonId) ? tryUnlock(state, action.lessonId) : state;

    case "hire": {
      const { lessonId, amount } = action;
      if (!isLessonId(lessonId) || !(amount === 1 || amount === 10 || amount === "max")) return state;
      return tryHire(state, lessonId, amount);
    }

    case "buyUpgrade":
      return UPGRADE_BY_ID[action.id] ? tryBuyUpgrade(state, action.id) : state;

    case "buyCoach":
      return isLessonId(action.lessonId) ? tryBuyCoach(state, action.lessonId) : state;

    case "toggleCoach": {
      if (!isLessonId(action.lessonId)) return state;
      const l = state.lessons[action.lessonId];
      if (!l.coach) return state;
      const enabled = action.enabled ?? !l.coachEnabled;
      return enabled === l.coachEnabled ? state : setLesson(state, action.lessonId, { coachEnabled: enabled });
    }

    case "matchResult": {
      const rival = rivalById(action.rivalId);
      if (!rival || rival.index !== state.titles + 1 || !Number.isFinite(action.now)) return state;
      // The uncapped Elo, lessons and chapters (the cooldown is the UI's to respect).
      if (!rivalRequirements(state, rival.id).every((r) => r.met)) return state;
      let won: boolean;
      let perfect = false;
      if (rival.kind === "game") {
        // Only a win counts: a draw or a loss is a lost match.
        won = action.won === true && (action.result === undefined || action.result === "win");
      } else {
        const raw = action.mistakes;
        const mistakes = typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : Infinity;
        won = action.won === true && action.result !== "draw" && action.result !== "loss" && mistakes <= rival.allowedMistakes;
        perfect = mistakes === 0;
      }
      if (!won) {
        return {
          ...state,
          matchCooldownUntil: action.now + MATCH_COOLDOWN_MS,
          stats: { ...state.stats, matchesLost: state.stats.matchesLost + 1 },
        };
      }
      const s = grantTitle(state, rival.index, "match");
      return {
        ...s,
        matchCooldownUntil: 0,
        stats: {
          ...s.stats,
          matchesWon: s.stats.matchesWon + 1,
          perfectMatches: s.stats.perfectMatches + (perfect ? 1 : 0),
        },
      };
    }

    case "chapterSolve":
      return chapterSolve(state, action.chapterId, action.hinted === true, action.grade, action.mates);

    case "chapterMistake": {
      let s: GameState = { ...state, combo: 0, stats: { ...state.stats, mistakes: state.stats.mistakes + 1 } };
      if (isChapterId(action.chapterId) && state.chapters[action.chapterId].streak > 0) {
        s = setChapter(s, action.chapterId, { streak: 0 });
      }
      return s;
    }

    case "chapterRound":
      return chapterRound(state, action.chapterId);

    case "gameResult":
      return gameResult(state, action.bot, action.mode, action.result, action.now, action.byCheckmate === true);

    case "introCheckmate":
      if (state.tutorial.introCheckmate) return state;
      return addCheckmates({ ...state, tutorial: { ...state.tutorial, introCheckmate: true } }, 1);

    case "tutorialAdvance": {
      const p = tutorialProgress(state);
      if (p.done || !p.step || (action.step !== undefined && action.step !== p.step)) return state;
      const last = p.index >= TUTORIAL_STEPS.length - 1;
      return { ...state, tutorial: { ...state.tutorial, step: last ? p.index : p.index + 1, done: last } };
    }

    case "tutorialSkip":
      return state.tutorial.done ? state : { ...state, tutorial: { ...state.tutorial, done: true } };

    case "tutorialRestart":
      return { ...state, tutorial: { ...state.tutorial, step: 0, done: false } };

    case "introSeen":
      return state.tutorial.introSeen ? state : { ...state, tutorial: { ...state.tutorial, introSeen: true } };

    case "promote":
      return promote(state);

    case "goldenKnight":
      return catchGoldenKnight(state, action.reward, action.now);

    case "buyCrownUpgrade": {
      const def = CROWN_UPGRADE_BY_ID[action.id];
      if (!def || state.crownUpgrades[def.id] || state.crowns < def.cost) return state;
      return applyRunStartBonuses({
        ...state,
        crowns: state.crowns - def.cost,
        crownUpgrades: { ...state.crownUpgrades, [def.id]: true },
      });
    }

    case "setAutoPromote":
      return typeof action.enabled === "boolean" && action.enabled !== state.autoPromote
        ? { ...state, autoPromote: action.enabled }
        : state;

    case "setSetting":
      return setSetting(state, action.key, action.value);

    case "markIntroSeen":
      return isLessonId(action.lessonId) && !state.introSeen.includes(action.lessonId)
        ? { ...state, introSeen: [...state.introSeen, action.lessonId] }
        : state;

    case "dismissToasts": {
      if (state.toasts.length === 0) return state;
      if (!action.ids) return { ...state, toasts: [] };
      const drop = new Set(action.ids);
      const toasts = state.toasts.filter((t) => !drop.has(t.id));
      return toasts.length === state.toasts.length ? state : { ...state, toasts };
    }

    case "hardReset": {
      const fresh = createInitialState(Number.isFinite(action.now) ? action.now : state.lastSeen);
      return { ...fresh, settings: state.settings };
    }

    case "load": {
      const loaded = sanitizeState(action.state, state.lastSeen);
      return loaded ?? state;
    }

    default:
      return state;
  }
}

/**
 * The game reducer: pure, never mutates, returns the same object for invalid or no-op actions.
 * Newly earned achievements are recorded after every change and queued as toasts.
 */
export function reduce(state: GameState, action: GameAction): GameState {
  const next = apply(state, action);
  if (next === state) return state;
  if (action.type === "dismissToasts" || action.type === "dismissOffline") return next;
  if (action.type === "load" || action.type === "hardReset") return withAchievements(next);
  return withAchievements(withMissionToast(state, next));
}
