// Names of the elements the tutorial points at (SPEC §12.5). An element is marked with
// `data-tutorial={TUTORIAL_ANCHOR.x}`; `TutorialCoach` finds it with `anchorSelector`.
// One anchor per name on screen at a time.
export const TUTORIAL_ANCHOR = {
  /** The "Start" button of the lesson card (TrainingPanel / LessonCard). */
  lessonStart: "lesson-start",
  /** The training board (TrainingPanel). */
  board: "board",
  /** The hire button of the Pawn lesson's students (AcademyTab). */
  hirePawn: "hire-pawn",
  /** The unlock button of The Rook (AcademyTab). */
  unlockRook: "unlock-rook",
  /** The Rook's button in the lesson strip above the board (TrainingPanel). */
  rookLesson: "lesson-rook",
  /** The Elo block in the top bar (TopBar). */
  elo: "elo",
  /** The Rivals tab button (SidePanel). */
  rivalsTab: "rivals-tab",
  /** The challenge button of the next rival (RivalsTab). */
  challenge: "challenge",
  /** The button that opens the Road to 1000 (GoalBanner / TopBar). */
  road: "road",
  /** The checkmate counter in the top bar (TopBar). */
  mission: "mission",
  /** The info column beside the training board (TrainingPanel): never pointed at; the bubble of a
   *  board step keeps clear of it. */
  lessonInfo: "lesson-info",
} as const;

export type TutorialAnchor = (typeof TUTORIAL_ANCHOR)[keyof typeof TUTORIAL_ANCHOR];

export function anchorSelector(anchor: TutorialAnchor): string {
  return `[data-tutorial="${anchor}"]`;
}
