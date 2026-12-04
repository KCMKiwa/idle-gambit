// The duel around a rival match: who stands at the board and what the rival says. Text only,
// friendly in tone; which line is said is picked by a counter, never at random.
import { characterPalette, type CharacterDef } from "@/components/art";
import type { RivalId } from "@/lib/game";

/** The player's side of the board: a white king with a face. */
export const PLAYER_CHARACTER: CharacterDef = {
  name: "You",
  piece: "k",
  palette: characterPalette({ h: "#ffffff", b: "#fff0cf", s: "#dcb57b", d: "#a9794a" }),
};

/** What each rival says before the first question. */
export const RIVAL_GREETINGS: Readonly<Record<RivalId, string>> = {
  pete: "Pawns forward! Ready when you are.",
  bianca: "I see every diagonal. Do you?",
  knightley: "En garde! My knight never takes the straight road.",
  rosa: "Straight lines, straight answers. Shall we?",
  queenie: "I go wherever I like. Try to keep up!",
  castellan: "My king sits safe behind these walls. Is yours?",
  zug: "Every move matters. Show me your best one.",
  champion: "So you made it to the top board. Let us play.",
};

export type DuelMoment = "start" | "next" | "correct" | "wrong" | "timeout" | "lastHeart" | "won" | "lost";

export const DUEL_LINES: Readonly<Record<DuelMoment, readonly string[]>> = {
  start: ["The fuse is lit. Your move!", "Here we go. Show me what you know.", "First question. Take a good look."],
  next: ["Try this one.", "The fuse is lit again!", "On to the next board."],
  correct: ["Nice move!", "Oh, you saw that one.", "Well played. I felt that."],
  wrong: ["A heart for me! Look closer next time.", "Almost. That one slipped away.", "Not quite. The board shows how."],
  timeout: ["The fuse burned down!", "Too slow this time.", "Time waits for no piece."],
  lastHeart: ["Careful, that was your last heart!", "No more slips now.", "One more mistake and the title stays here."],
  won: ["Well played. The title is yours.", "I bow to you. Good game!", "You earned it. Until next time."],
  lost: ["Good game! Come back after some practice.", "So close. I will be here for the rematch.", "Train a little and try me again."],
};

/** The `n`-th line for a moment; any whole number works. */
export function duelLine(moment: DuelMoment, n: number): string {
  const pool = DUEL_LINES[moment];
  const i = Number.isFinite(n) ? Math.abs(Math.trunc(n)) % pool.length : 0;
  return pool[i];
}

/** Every line a rival can say (for the tests). */
export const ALL_DUEL_LINES: readonly string[] = [...Object.values(RIVAL_GREETINGS), ...Object.values(DUEL_LINES).flat()];
