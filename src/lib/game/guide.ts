// Player guidance for the UI: the "Next goal" banner and the attention dots on the side tabs.
// Pure selectors over GameState; `now` is only used for the match cooldown.
import type { ChapterId } from "../curriculumIds";
import { LESSON_IDS } from "../lessonIds";
import { CHAPTER_STARS, FINAL_TITLE, LESSON_BY_ID, MASTERY_STEP, MATE_LESSON, titleName } from "./constants";
import { formatNumber } from "./format";
import { masteryThreshold } from "./math";
import {
  chapterStatus,
  crownUpgradeRows,
  hireQuote,
  lessonStatus,
  missionStatus,
  masteryLevel,
  matchStatus,
  promotionStatus,
  sparringStatus,
  upgradeRows,
  type ChapterNamer,
  type MatchStatus,
} from "./selectors";
import type { GameState, LessonId } from "./types";

export type GoalStep =
  | "learnPawn"
  | "firstStudent"
  | "unlockRook"
  | "learnLessons"
  | "unlockLesson"
  | "reachElo"
  /** A Master Class chapter star is missing for the next rival. */
  | "earnStar"
  | "cooldown"
  /** Warm up in Play before the first full game against a rival. */
  | "spar"
  | "playMatch"
  /** The Club Champion is beaten; the academy still works on its 100,000 checkmates. */
  | "mission"
  | "champion";

export interface Goal {
  step: GoalStep;
  /** One short sentence telling the player what to do next. */
  text: string;
  /** Optional second hint (e.g. Promotion is ready). */
  extra: string | null;
  /** The academy's mission in one line (SPEC §12.6); null once 100,000 checkmates are delivered. */
  mission: string | null;
  /**
   * What still blocks the current rival's match, one line each, in the same order as `text`
   * (Elo first, then lessons, then chapter stars, then the cooldown). Empty when the match can start or every rival
   * is beaten. Shown in the Rivals tab under the current rival.
   */
  rivalSteps: string[];
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function promotionHint(state: GameState): string | null {
  const p = promotionStatus(state);
  if (!p.available || p.crownsGain < 1) return null;
  const crowns = `${formatNumber(p.crownsGain)} Crown${p.crownsGain === 1 ? "" : "s"}`;
  return `Promotion is ready: promote for ${crowns} in the Promotion tab.`;
}

/** Groups digits: 12345 → "12,345". */
function count(n: number): string {
  return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** The mission line: what the academy needs for its 100,000 checkmates, null when done. */
function missionLine(state: GameState): string | null {
  const m = missionStatus(state);
  if (m.done) return null;
  const name = LESSON_BY_ID[MATE_LESSON].name;
  if (!m.unlocked) {
    return state.lessons[MATE_LESSON].unlocked
      ? `Learn ${name} so your academy can start checkmating.`
      : `${m.requirement}.`;
  }
  if (state.lessons[MATE_LESSON].students === 0) return `Hire ${name} students: they deliver checkmates for the mission.`;
  return `Your academy still needs ${count(m.target - m.checkmates)} checkmates.`;
}

interface RivalNeeds {
  match: MatchStatus;
  /** Pool lessons that are unlocked but not yet at mastery 1. */
  learnable: LessonId[];
  /** Pool lessons that still have to be unlocked. */
  locked: LessonId[];
  /** "reach 900 Elo (120 to go)", or null when reached. */
  eloPart: string | null;
  /** "learn The Bishop and The Knight by hand", or null. */
  learnPart: string | null;
  /** "unlock The Knight", or null. */
  unlockPart: string | null;
  /** "earn a star in Hanging Pieces", or null. */
  starPart: string | null;
  steps: string[];
}

const idName: ChapterNamer = (id) => id;

/** "Hanging Pieces (2/5 drills)" / "The Italian Game (play every line without a mistake)". */
function chapterTask(state: GameState, id: ChapterId, chapterName: ChapterNamer): string {
  const st = chapterStatus(state, id);
  const name = chapterName(id);
  if (st.kind === "drill") return `${name} (${Math.min(st.progress, CHAPTER_STARS.drill[0])}/${CHAPTER_STARS.drill[0]} drills)`;
  if (st.kind === "line") return `${name} (play every line without a mistake)`;
  return `${name} (win every endgame)`;
}

function rivalNeeds(state: GameState, now: number, chapterName: ChapterNamer): RivalNeeds {
  const match = matchStatus(state, now, chapterName);
  const learnable = match.missingMastery.filter((id) => state.lessons[id].unlocked);
  const locked = match.lockedLessons;
  const names = (ids: LessonId[]) => joinNames(ids.map((id) => LESSON_BY_ID[id].name));
  const eloPart = match.rival && match.eloShort > 0 ? `reach ${match.rival.elo} Elo (${match.eloShort} to go)` : null;
  const learnPart = learnable.length > 0 ? `learn ${names(learnable)} by hand` : null;
  const unlockPart = locked.length > 0 ? `unlock ${names(locked)}` : null;
  const stars = match.missingChapters;
  const starPart = stars.length > 0 ? `earn a star in ${joinNames(stars.map(chapterName))}` : null;
  const steps: string[] = [];
  if (match.rival) {
    if (eloPart) steps.push(capitalize(eloPart));
    if (learnPart) steps.push(`${capitalize(learnPart)} (${MASTERY_STEP} solves each)`);
    if (unlockPart) steps.push(`${capitalize(unlockPart)} in the Academy, then learn ${locked.length === 1 ? "it" : "them"} by hand`);
    for (const id of stars) steps.push(`Earn a star in ${chapterTask(state, id, chapterName)} in the Master Class`);
    if (match.cooldownMs > 0) steps.push(`Rematch in ${Math.ceil(match.cooldownMs / 1000)}s`);
  }
  return { match, learnable, locked, eloPart, learnPart, unlockPart, starPart, steps };
}

/**
 * What the player should do next, from the very first exercise to the Club Champion. Pass
 * `chapterName` (from `src/lib/school`) to name Master Class chapters; default: their ids.
 */
export function nextGoal(state: GameState, now: number, chapterName: ChapterNamer = idName): Goal {
  const extra = promotionHint(state);
  const mission = missionLine(state);
  const needs = rivalNeeds(state, now, chapterName);
  const goal = (step: GoalStep, text: string): Goal => ({ step, text, extra, mission, rivalSteps: needs.steps });

  const pawnNeeded = masteryThreshold(1);
  if (masteryLevel(state, "pawn") < 1) {
    const done = Math.min(pawnNeeded, Math.floor(state.lessons.pawn.mastery));
    return goal("learnPawn", `Solve pawn exercises on the board to master The Pawn (${done}/${pawnNeeded}).`);
  }
  if (state.stats.studentsHired === 0) {
    const cost = hireQuote(state, "pawn", 1).nextCost;
    return goal("firstStudent", `Hire your first Pawn student in the Academy tab (${formatNumber(cost)} Insight).`);
  }
  if (!state.lessons.rook.unlocked) {
    return goal("unlockRook", `Unlock The Rook in the Academy tab (${formatNumber(LESSON_BY_ID.rook.unlockCost)} Insight).`);
  }

  const { match, learnable, locked } = needs;
  const rival = match.rival;
  if (!rival || state.titles >= FINAL_TITLE) {
    if (mission) return goal("mission", `You are the Club Champion. ${mission}`);
    return goal("champion", "You are a Chess Legend: Club Champion and 100,000 checkmates. Keep playing and grow your academy as far as it goes.");
  }

  // Elo missing: one sentence naming the Elo first, then lessons and stars (same order as the Rivals row).
  if (needs.eloPart) {
    const parts = [needs.eloPart, needs.learnPart, needs.unlockPart, needs.starPart].filter(
      (p): p is string => p !== null,
    );
    return goal("reachElo", `${capitalize(joinNames(parts))} to face ${rival.name}.`);
  }

  if (learnable.length > 0) {
    return goal(
      "learnLessons",
      `${capitalize(needs.learnPart ?? "")} (${MASTERY_STEP} solves each) to face ${rival.name}.`,
    );
  }
  if (locked.length > 0) {
    const statuses = locked.map((id) => lessonStatus(state, id));
    const affordable = statuses.find((st) => st.affordable);
    if (affordable) {
      return goal(
        "unlockLesson",
        `Unlock ${affordable.def.name} in the Academy tab (${formatNumber(affordable.unlockCost)} Insight).`,
      );
    }
    const next = statuses[0];
    return goal(
      "unlockLesson",
      `Save ${formatNumber(next.unlockCost)} Insight to unlock ${next.def.name} for ${rival.name}.`,
    );
  }
  if (match.missingChapters.length > 0) {
    const id = match.missingChapters[0];
    const st = chapterStatus(state, id);
    if (!st.unlocked) {
      return goal("earnStar", `Win the title ${titleName(st.requiresTitle)} to open ${chapterName(id)} in the Master Class.`);
    }
    return goal("earnStar", `Earn a star in ${chapterTask(state, id, chapterName)} in the Master Class to face ${rival.name}.`);
  }
  if (match.cooldownMs > 0) {
    return goal("cooldown", `Rematch against ${rival.name} in ${Math.ceil(match.cooldownMs / 1000)}s.`);
  }
  if (rival.kind === "game") {
    if (state.stats.gamesPlayed === 0 && sparringStatus(state).unlocked) {
      return goal("spar", `Warm up with a sparring game in Play, then challenge ${rival.name} to a full game.`);
    }
    if (rival.index === FINAL_TITLE) {
      return goal("playMatch", `Beat ${rival.name} in a full game in the Rivals tab.`);
    }
    return goal("playMatch", `Challenge ${rival.name} to a full game in the Rivals tab.`);
  }
  return goal("playMatch", `Play your match against ${rival.name} in the Rivals tab.`);
}

export interface TabAlerts {
  /** A lesson unlock is affordable. */
  academy: boolean;
  /** An Insight upgrade or coach is affordable. */
  upgrades: boolean;
  /** The next rival match can start. */
  rivals: boolean;
  /** Promoting would give Crowns, or a Crown upgrade is affordable. */
  promotion: boolean;
  /** A chapter the next rival needs is open and still has no star. */
  masterClass: boolean;
  /** Sparring is open and no game has been played yet. */
  play: boolean;
}

/** Brass dots on the side tabs: something there can be done right now. */
export function tabAlerts(state: GameState, now: number): TabAlerts {
  let academy = false;
  for (const id of LESSON_IDS) {
    if (lessonStatus(state, id).affordable) {
      academy = true;
      break;
    }
  }
  const promo = promotionStatus(state);
  const match = matchStatus(state, now);
  return {
    academy,
    upgrades: upgradeRows(state).some((r) => r.affordable),
    rivals: match.canStart,
    promotion:
      (promo.available && promo.crownsGain >= 1) ||
      (promo.unlocked && crownUpgradeRows(state).some((r) => r.affordable)),
    masterClass: match.missingChapters.some((id) => chapterStatus(state, id).unlocked),
    play: state.stats.gamesPlayed === 0 && sparringStatus(state).unlocked,
  };
}
