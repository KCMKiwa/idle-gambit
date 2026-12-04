// Where a `Go` button of the Road to 1000 leads (SPEC §12.7). Game.tsx carries the jump out:
// lesson → Lessons with that lesson (the Academy tab while it is locked), chapter → Master Class,
// Elo → the Academy tab, rivals → the Rivals tab.
import { chapterStatus, type ChapterId, type GameState, type LessonId, type RequirementItem } from "@/lib/game";

export type RoadJump =
  | { kind: "lesson"; lessonId: LessonId }
  | { kind: "chapter"; chapterId: ChapterId }
  | { kind: "elo" }
  | { kind: "rivals" };

/** The jump for a checklist line; null when there is nowhere to go yet (a chapter that is still closed). */
export function jumpFor(state: GameState, item: RequirementItem): RoadJump | null {
  if (item.kind === "elo") return { kind: "elo" };
  if (item.kind === "lesson" && item.lessonId) return { kind: "lesson", lessonId: item.lessonId };
  if (item.kind === "chapter" && item.chapterId) {
    return chapterStatus(state, item.chapterId).unlocked ? { kind: "chapter", chapterId: item.chapterId } : null;
  }
  return null;
}
