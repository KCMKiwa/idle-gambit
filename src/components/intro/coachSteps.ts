// What the tutorial coach says and points at for each step (SPEC §12.5). Pure: the texts come
// from the state through selectors, the component only adds where the anchor is on screen.
import {
  RIVALS,
  eloUncapped,
  formatNumber,
  masteryProgress,
  rivalRequirements,
  type GameState,
  type TutorialStep,
} from "@/lib/game";
import { LESSONS } from "@/lib/puzzles";
import { TUTORIAL_ANCHOR, type TutorialAnchor } from "./anchors";

export interface CoachLine {
  /** Anchors to point at, the first one on screen wins. */
  anchors: readonly TutorialAnchor[];
  /** One or two short sentences. */
  text: string;
  /** Said instead of the ring when no anchor is on screen (another tab or mode). */
  where: string | null;
  /** The step has no action of its own: the bubble offers "Got it". */
  gotIt: boolean;
  /** The last bubble also offers "Show me the road". */
  road: boolean;
}

const FIRST_RIVAL = RIVALS[0];
/** "Pete the Pawn-Pusher" → "Pete". */
const FIRST_RIVAL_SHORT = FIRST_RIVAL.name.split(" ")[0];

const TO_LESSONS = "Go back to Lessons to see the board.";
const TO_ACADEMY = "Open the Academy tab on the right.";

/** The coach's line for `step`. */
export function coachLine(state: GameState, step: TutorialStep): CoachLine {
  const base = { where: null, gotIt: false, road: false };
  switch (step) {
    case "lessonCard":
      return {
        ...base,
        anchors: [TUTORIAL_ANCHOR.lessonStart],
        text: "Read the card, then press Start training.",
        where: `Open ${LESSONS.pawn.name} in Lessons.`,
      };
    case "selectPiece":
      return { ...base, anchors: [TUTORIAL_ANCHOR.board], text: "Click your pawn.", where: TO_LESSONS };
    case "moveToStar":
      return {
        ...base,
        anchors: [TUTORIAL_ANCHOR.board],
        text: "Now click a ★ square it can reach.",
        where: TO_LESSONS,
      };
    case "solveMore": {
      const m = masteryProgress(state, "pawn");
      const left = Math.max(1, Math.ceil(m.nextAt - m.points));
      return {
        ...base,
        anchors: [TUTORIAL_ANCHOR.board],
        text: `That earned Insight. Solve ${formatNumber(left)} more to master the pawn (${formatNumber(Math.floor(m.points))} / ${formatNumber(m.nextAt)}).`,
        where: TO_LESSONS,
      };
    }
    case "hireStudent":
      return {
        ...base,
        anchors: [TUTORIAL_ANCHOR.hirePawn],
        text: "Hire your first student. Students solve exercises for you, forever.",
        where: TO_ACADEMY,
      };
    case "unlockRook":
      return {
        ...base,
        anchors: [TUTORIAL_ANCHOR.unlockRook],
        text: `Save up and unlock ${LESSONS.rook.name}. Every piece is a new lesson.`,
        where: TO_ACADEMY,
      };
    case "eloExplained":
      return {
        ...base,
        anchors: [TUTORIAL_ANCHOR.elo],
        text: `Your Elo rises as you learn. At ${FIRST_RIVAL.elo} ${FIRST_RIVAL.name} tests you.`,
        gotIt: true,
      };
    case "challengeRival": {
      // Pete also needs The Rook learned and 450 Elo: the coach says what is still missing
      // instead of sending the player to a challenge button that is not there yet.
      const open = rivalRequirements(state, FIRST_RIVAL.id).filter((r) => !r.met);
      const lesson = open.find((r) => r.kind === "lesson" && r.lessonId);
      if (lesson?.lessonId) {
        const m = masteryProgress(state, lesson.lessonId);
        const name = LESSONS[lesson.lessonId].name;
        return {
          ...base,
          anchors: lesson.lessonId === "rook" ? [TUTORIAL_ANCHOR.rookLesson] : [TUTORIAL_ANCHOR.board],
          text: `To face ${FIRST_RIVAL_SHORT}, learn ${name} by hand: ${formatNumber(Math.floor(m.points))} / ${formatNumber(m.nextAt)} solves.`,
          where: TO_LESSONS,
        };
      }
      if (open.some((r) => r.kind === "elo")) {
        const left = Math.max(1, Math.ceil(FIRST_RIVAL.elo - eloUncapped(state)));
        return {
          ...base,
          anchors: [TUTORIAL_ANCHOR.elo],
          text: `Keep solving and hiring students. ${FIRST_RIVAL_SHORT} is ready for you at ${FIRST_RIVAL.elo} Elo (${formatNumber(left)} to go).`,
        };
      }
      return {
        ...base,
        anchors: [TUTORIAL_ANCHOR.challenge, TUTORIAL_ANCHOR.rivalsTab],
        text: `Open Rivals and challenge ${FIRST_RIVAL_SHORT}.`,
        where: "Open the Rivals tab on the right.",
      };
    }
    case "finished":
      return {
        ...base,
        anchors: [TUTORIAL_ANCHOR.road],
        text: "You know the loop. The Road to 1000 shows what comes next.",
        gotIt: true,
        road: true,
      };
  }
}
