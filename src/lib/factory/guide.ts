// What the player should do next: the one-line goal and the three-step tutorial (SPEC §15.9).
// Both are derived from the state.
import { BOSS_NAME, BOSS_SHORT_NAME, TUTORIAL_STEPS } from "./constants";
import { atGate, gateOf, isEnded, leagueDef } from "./rules";
import type { FactoryState, TutorialStep } from "./types";

export type GoalKind = "fight" | "challenge" | "cooldown" | "mates" | "hallOfFame";

export interface Goal {
  kind: GoalKind;
  /** One line for the banner. */
  text: string;
}

const fmt = (n: number) => Math.floor(n).toLocaleString("en-US");

/** The next goal in one line. */
export function nextGoal(state: FactoryState, now: number = state.lastSeen): Goal {
  const fight = state.boss.fight;
  if (fight) {
    const name = BOSS_NAME[leagueDef(fight.league).boss];
    return { kind: "fight", text: `Mate ${name} before the flag falls!` };
  }
  if (isEnded(state)) return { kind: "hallOfFame", text: `Hall of Fame: ${fmt(state.mates)} checkmates and counting` };
  const boss = leagueDef(state.league).boss;
  if (atGate(state)) {
    const cooldown = Math.max(0, state.boss.cooldownUntil - now);
    if (cooldown > 0) {
      return { kind: "cooldown", text: `${BOSS_SHORT_NAME[boss]} is catching breath: rematch in ${Math.ceil(cooldown / 1000)} s` };
    }
    return { kind: "challenge", text: `Challenge ${BOSS_NAME[boss]}!` };
  }
  const left = Math.max(0, gateOf(state.league) - state.mates);
  return { kind: "mates", text: `${fmt(left)} ${left === 1 ? "checkmate" : "checkmates"} until ${BOSS_NAME[boss]}` };
}

export interface TutorialView {
  step: TutorialStep;
  /** A bubble is shown. */
  active: boolean;
  /** 1-based step number and the number of steps, for "2 / 3". */
  index: number;
  total: number;
  text: string;
  /** What to ring: "board", "king", "up-next"; null for none. */
  anchor: string | null;
}

const TUTORIAL_TEXT: Readonly<Record<TutorialStep, { text: string; anchor: string | null }>> = {
  hit: { text: "Click a black piece to take it.", anchor: "board" },
  mate: { text: "Take his guards, then hit the king: checkmate!", anchor: "king" },
  buy: { text: "Spend your prize money: buy a level in Up next.", anchor: "up-next" },
  done: { text: "", anchor: null },
};

/** The first-minutes coach bubble. */
export function tutorialView(state: FactoryState): TutorialView {
  const step = TUTORIAL_STEPS[Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, state.tutorial.step))];
  const total = TUTORIAL_STEPS.length - 1;
  return {
    step,
    active: !state.tutorial.skipped && step !== "done",
    index: Math.min(total, state.tutorial.step + 1),
    total,
    text: TUTORIAL_TEXT[step].text,
    anchor: TUTORIAL_TEXT[step].anchor,
  };
}

/** From 80 % of a league on the boss comments on the board (SPEC §13.4). */
export function bossTauntsActive(state: FactoryState): boolean {
  if (isEnded(state) || state.boss.fight) return false;
  const def = leagueDef(state.league);
  return state.mates >= def.start + 0.8 * (def.gate - def.start);
}
