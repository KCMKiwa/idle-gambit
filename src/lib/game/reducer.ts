// The pure game reducer. Never mutates; invalid actions return the same state object.
import { LESSON_IDS, type LessonId } from "../lessonIds";
import { pendingAchievements, achievementById } from "./achievements";
import {
  BLITZ_MS,
  BLITZ_MULTIPLIER,
  COACH_REQUIRES_TITLE,
  FINAL_TITLE,
  LESSON_BY_ID,
  LESSONS,
  LIVE_TICK_MAX_MS,
  MATCH_COOLDOWN_MS,
  MAX_TOASTS,
  OFFLINE_REPORT_MIN_MS,
  UPGRADE_BY_ID,
  UPGRADES,
  CROWN_UPGRADE_BY_ID,
  isLessonId,
  rivalById,
  rivalByIndex,
} from "./constants";
import { bulkCost, clampAmount, eloFor, masteryLevelFor, maxAffordable } from "./math";
import { sanitizeState } from "./sanitize";
import {
  baseProduction,
  blitzRemainingMs,
  canHireStudents,
  coachCost,
  crownsOnPromote,
  goldenLumpAmount,
  hasEngine,
  manualReward,
  offlineRules,
  promotionStatus,
} from "./selectors";
import { applyRunStartBonuses, createInitialState, defaultUpgrades } from "./state";
import type {
  GameAction,
  GameState,
  GoldenReward,
  HireAmount,
  LessonState,
  OfflineReport,
  Settings,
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
  s = pushToast(
    s,
    "title",
    rival.id,
    `Title won: ${rival.title}`,
    via === "reputation" ? `${rival.name} conceded. All production ×2.` : "All production ×2.",
  );
  if (firstWin) s = pushToast(s, "victory", rival.id, "You are the World Champion!");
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

function coachHire(state: GameState): GameState {
  let s = state;
  // Most expensive lessons first: they usually give the most production per Insight.
  for (let i = LESSONS.length - 1; i >= 0; i--) {
    const id = LESSONS[i].id;
    const l = s.lessons[id];
    if (l.coach && l.coachEnabled) s = tryHire(s, id, "max");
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

function automation(state: GameState): GameState {
  let s = reputation(state);
  if (s.upgrades.academyManager > 0) s = managerBuy(s);
  s = coachHire(s);
  if (s.crownUpgrades.autoPromotion && s.autoPromote && promotionStatus(s).doublesCrowns) s = promote(s);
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
  // Ended Blitz is cleared; one that ends further away than a full Blitz (odd clocks) is pulled in.
  const blitzUntil = state.blitzUntil > now ? Math.min(state.blitzUntil, now + BLITZ_MS) : 0;
  let s = addInsight({ ...state, lastSeen: now, blitzUntil }, gain);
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
  return automation(s);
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
        const s = addInsight(state, manualReward(state, id, { source: "engine" }));
        return { ...s, stats: { ...s.stats, engineSolves: s.stats.engineSolves + 1 } };
      }
      const hinted = action.hinted === true;
      const reward = manualReward(state, id, { hinted, grade: action.grade });
      const s = addInsight(state, reward);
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
      if (eloFor(state.runInsight) < rival.elo) return state;
      if (rival.pool.some((id) => masteryLevelFor(state.lessons[id].mastery) < 1)) return state;
      const mistakes = Number.isFinite(action.mistakes) ? Math.max(0, Math.floor(action.mistakes)) : Infinity;
      const won = action.won === true && mistakes <= rival.allowedMistakes;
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
          perfectMatches: s.stats.perfectMatches + (mistakes === 0 ? 1 : 0),
        },
      };
    }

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
  return withAchievements(next);
}
