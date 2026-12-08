// What the player should do next: the one-line goal of the banner and the first-minutes coach
// (SPEC §13.4). Both are derived from the state.
import { BOSS_NAME, BOSS_SHORT_NAME, PIECE_PLURAL, PIECES, TUTORIAL_STEPS, WORKSHOP_NAME } from "./constants";
import { atGate, gateOf, isEnded, leagueDef, recipeOf, setsInStock, strikeCostOf, strikesNeeded, workshopCost, workshopPriceFactor } from "./rules";
import { leagueName } from "./selectors";
import type { FactoryState, TutorialStep } from "./types";

export type GoalKind = "fight" | "finalMove" | "challenge" | "cooldown" | "missing" | "mates" | "hallOfFame";

export interface Goal {
  kind: GoalKind;
  /** One line for the banner. */
  text: string;
}

const fmt = (n: number) => Math.floor(n).toLocaleString("en-US");

/** The next goal in one line. */
export function nextGoal(state: FactoryState): Goal {
  const fight = state.boss.fight;
  if (fight) {
    const name = BOSS_NAME[leagueDef(fight.league).boss];
    if (fight.phase === "finalMove") return { kind: "finalMove", text: `Play the last move: checkmate ${name} in one!` };
    return { kind: "fight", text: `Strike ${name}: ${fight.hitsLeft} ${fight.hitsLeft === 1 ? "hit" : "hits"} to go` };
  }
  if (isEnded(state)) return { kind: "hallOfFame", text: `Hall of Fame: ${fmt(state.mates)} checkmates and counting` };
  const boss = leagueDef(state.league).boss;
  if (atGate(state)) {
    const cooldown = Math.max(0, state.boss.cooldownUntil - state.lastSeen);
    if (cooldown > 0) {
      return { kind: "cooldown", text: `${BOSS_SHORT_NAME[boss]} is catching breath: rematch in ${Math.ceil(cooldown / 1000)}s` };
    }
    const have = setsInStock(state.stock, strikeCostOf(state, state.league));
    const need = strikesNeeded(state.league);
    // Short of strikes, the fight is all but lost: say what to do first.
    if (have < need) return { kind: "challenge", text: `Stock up for ${BOSS_NAME[boss]}: ${fmt(have)} / ${need} strikes ready` };
    return { kind: "challenge", text: `Challenge ${BOSS_NAME[boss]}! ${fmt(have)} / ${need} strikes in stock` };
  }
  const recipe = recipeOf(state.league);
  // The newest piece first: it is the one the player has never made.
  for (const p of [...PIECES].reverse()) {
    if (recipe[p] > 0 && state.workshops[p] === 0 && state.stock[p] < recipe[p] && state.league > 0) {
      return { kind: "missing", text: `The ${leagueName(state.league)} needs ${PIECE_PLURAL[p]}: carve them or buy a ${WORKSHOP_NAME[p]}` };
    }
  }
  const left = Math.max(0, gateOf(state.league) - state.mates);
  return { kind: "mates", text: `${fmt(left)} ${left === 1 ? "checkmate" : "checkmates"} until ${BOSS_NAME[boss]}` };
}

export interface TutorialView {
  step: TutorialStep;
  /** A bubble is shown. */
  active: boolean;
  /** 1-based step number and the number of steps, for "2 / 6". */
  index: number;
  total: number;
  text: string;
  /** What to ring: "bench", "board-0", "workshop-pawn", "gate"; null for none. */
  anchor: string | null;
}

const TUTORIAL_TEXT: Readonly<Record<TutorialStep, { text: string; anchor: string | null }>> = {
  carve: { text: "Click the workbench to carve a pawn.", anchor: "bench" },
  carveMore: { text: "One more! A checkmate in the park takes two pawns.", anchor: "bench" },
  attack: { text: "Send them in: click the board to attack the king.", anchor: "board-0" },
  checkmate: { text: "Watch them go. Every checkmate pays prize money.", anchor: "board-0" },
  buyCarver: { text: "Buy a Pawn Carver: it carves pawns while you do other things.", anchor: "workshop-pawn" },
  tenMates: { text: "Ten checkmates and Pete the Pawn-Pusher wants a word.", anchor: "gate" },
  done: { text: "", anchor: null },
};

/** The first-minutes coach bubble. */
export function tutorialView(state: FactoryState): TutorialView {
  const step = TUTORIAL_STEPS[Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, state.tutorial.step))];
  const total = TUTORIAL_STEPS.length - 1;
  let text = TUTORIAL_TEXT[step].text;
  if (step === "buyCarver") {
    // Right after the first checkmate the gold does not pay for a Carver yet: say how to get there.
    const cost = workshopCost("pawn", state.workshops.pawn, workshopPriceFactor(state));
    if (state.gold < cost) text = `Save up ${fmt(cost)} gold for a Pawn Carver (${fmt(state.gold)} / ${fmt(cost)}): keep carving and attacking.`;
  }
  return {
    step,
    active: !state.tutorial.skipped && step !== "done",
    index: Math.min(total, state.tutorial.step + 1),
    total,
    text,
    anchor: TUTORIAL_TEXT[step].anchor,
  };
}

/** From 80 % of a league on the boss comments in the hall (SPEC §13.4). */
export function bossTauntsActive(state: FactoryState): boolean {
  if (isEnded(state) || state.boss.fight) return false;
  const def = leagueDef(state.league);
  return state.mates >= def.start + 0.8 * (def.gate - def.start);
}
