// Player guidance for the UI: the "Next goal" banner and the attention dots on the side tabs.
// Pure selectors over GameState; `now` is only used for the match cooldown.
import { LESSON_IDS } from "../lessonIds";
import { FINAL_TITLE, LESSON_BY_ID, MASTERY_STEP } from "./constants";
import { formatNumber } from "./format";
import { masteryThreshold } from "./math";
import {
  crownUpgradeRows,
  hireQuote,
  lessonStatus,
  masteryLevel,
  matchStatus,
  promotionStatus,
  upgradeRows,
} from "./selectors";
import type { GameState } from "./types";

export type GoalStep =
  | "learnPawn"
  | "firstStudent"
  | "unlockRook"
  | "learnLessons"
  | "unlockLesson"
  | "reachElo"
  | "cooldown"
  | "playMatch"
  | "champion";

export interface Goal {
  step: GoalStep;
  /** One short sentence telling the player what to do next. */
  text: string;
  /** Optional second hint (e.g. Promotion is ready). */
  extra: string | null;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function promotionHint(state: GameState): string | null {
  const p = promotionStatus(state);
  if (!p.available || p.crownsGain < 1) return null;
  const crowns = `${formatNumber(p.crownsGain)} Crown${p.crownsGain === 1 ? "" : "s"}`;
  return `Promotion is ready: promote for ${crowns} in the Promotion tab.`;
}

/** What the player should do next, from the very first exercise to the World Champion. */
export function nextGoal(state: GameState, now: number): Goal {
  const extra = promotionHint(state);
  const goal = (step: GoalStep, text: string): Goal => ({ step, text, extra });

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

  const match = matchStatus(state, now);
  const rival = match.rival;
  if (!rival || state.titles >= FINAL_TITLE) {
    return goal("champion", "You are the World Champion. Grow your academy as far as it goes.");
  }

  const learnable = match.missingMastery.filter((id) => state.lessons[id].unlocked);
  if (learnable.length > 0) {
    const names = learnable.map((id) => LESSON_BY_ID[id].name);
    return goal(
      "learnLessons",
      `Learn ${joinNames(names)} by hand (${MASTERY_STEP} solves each) to face ${rival.name}.`,
    );
  }
  const locked = match.lockedLessons.map((id) => lessonStatus(state, id));
  const affordable = locked.find((s) => s.affordable);
  if (affordable) {
    return goal(
      "unlockLesson",
      `Unlock ${affordable.def.name} in the Academy tab (${formatNumber(affordable.unlockCost)} Insight).`,
    );
  }
  if (match.eloShort > 0) {
    return goal("reachElo", `Reach ${rival.elo} Elo to challenge ${rival.name} (${match.eloShort} to go).`);
  }
  if (locked.length > 0) {
    const next = locked[0];
    return goal(
      "unlockLesson",
      `Save ${formatNumber(next.unlockCost)} Insight to unlock ${next.def.name} for ${rival.name}.`,
    );
  }
  if (match.cooldownMs > 0) {
    return goal("cooldown", `Rematch against ${rival.name} in ${Math.ceil(match.cooldownMs / 1000)}s.`);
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
  return {
    academy,
    upgrades: upgradeRows(state).some((r) => r.affordable),
    rivals: matchStatus(state, now).canStart,
    promotion:
      (promo.available && promo.crownsGain >= 1) ||
      (promo.unlocked && crownUpgradeRows(state).some((r) => r.affordable)),
  };
}
