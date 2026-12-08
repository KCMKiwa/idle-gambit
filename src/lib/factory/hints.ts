// One-time explanations of version 3.1 (task 32): the first Trophy, Tempo, the first Brilliant
// checkmate, the Apprentice, hold-to-carve (Touch-Move) and the Opening Tree hint of the coach.
// Each is shown once per game: `state.hints` lists the ones already shown, saved with the game and
// kept by a new season. The tips are toasts of kind "tip", pushed by the reducer the moment their
// thing first happens; the tree hint is a coach bubble of the UI (`hintSeen { id: "tree" }` when it
// is dismissed or the tree is opened; buying a gold node also ends it).
import { TUTORIAL_STEPS } from "./constants";
import { apprenticeStrokes, holdRate, tempoMaxMult, tempoUnlocked } from "./rules";
import { goldLevelsOwned } from "./treeRules";
import { formatMultiplier, formatNumber } from "../game/format";
import type { FactoryState, HintId, Toast } from "./types";

export const HINT_IDS: readonly HintId[] = ["tree", "trophies", "tempo", "brilliant", "apprentice", "hold"];

export function isHintId(value: unknown): value is HintId {
  return typeof value === "string" && (HINT_IDS as readonly string[]).includes(value);
}

/** The tutorial (first-minutes coach) is over or skipped. */
function tutorialOver(state: FactoryState): boolean {
  return state.tutorial.skipped || TUTORIAL_STEPS[state.tutorial.step] === "done";
}

/** Whether the thing a hint explains has happened in this game (the hint is due or was due). */
export function hintDue(state: FactoryState, id: HintId): boolean {
  switch (id) {
    case "tree":
      return goldLevelsOwned(state) > 0 || state.league > 0;
    case "trophies":
      return state.achievements.length > 0;
    case "tempo":
      return tempoUnlocked(state);
    case "brilliant":
      return state.stats.brilliants > 0;
    case "apprentice":
      return apprenticeStrokes(state) > 0;
    case "hold":
      return holdRate(state) > 0;
  }
}

/** The hints a save without the field counts as shown: everything its progress already passed. */
export function hintsFromProgress(state: FactoryState): HintId[] {
  return HINT_IDS.filter((id) => hintDue(state, id));
}

/** The toast of a tip (null for the tree hint, which is the coach's). */
export function tipToast(state: FactoryState, id: HintId): Omit<Toast, "id"> | null {
  switch (id) {
    case "trophies":
      return {
        kind: "tip",
        refId: id,
        text: "Trophies",
        detail: "Every achievement pays one. They buy Mastery nodes (gold rim) in the Opening Tree, and those stay forever.",
      };
    case "tempo":
      return {
        kind: "tip",
        refId: id,
        text: "Tempo",
        detail: `Carve, attack and fight by hand to fill the flame: checkmates pay up to ${formatMultiplier(tempoMaxMult(state))} gold. It cools after 3 s.`,
      };
    case "brilliant":
      return {
        kind: "tip",
        refId: id,
        text: "A Brilliant checkmate!",
        detail: "A lucky attack pays its checkmates and gold several times over. The Knight branch makes them more likely.",
      };
    case "apprentice":
      return {
        kind: "tip",
        refId: id,
        text: "The Apprentice",
        detail: `He carves the piece you pick at the bench, ${formatNumber(apprenticeStrokes(state))} strokes a second. Point him at what you are short of.`,
      };
    case "hold":
      return {
        kind: "tip",
        refId: id,
        text: "Touch-Move",
        detail: "Hold the mouse button (or Space) on the workbench to keep carving.",
      };
    default:
      return null;
  }
}

/**
 * The tips due now and not shown yet (oldest idea first). The Trophy tip waits for the end of the
 * first-minutes coach, so it does not talk over him.
 */
export function pendingTips(state: FactoryState): HintId[] {
  const out: HintId[] = [];
  for (const id of HINT_IDS) {
    if (id === "tree" || state.hints.includes(id) || !hintDue(state, id)) continue;
    if (id === "trophies" && !tutorialOver(state)) continue;
    out.push(id);
  }
  return out;
}
