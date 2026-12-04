// Achievements: stable ids (Steam-ready), each worth +1 % production. Checked by the reducer after
// every state-changing action; newly earned ones are appended to `state.achievements` and queued
// as toasts.
import { LESSON_IDS } from "../lessonIds";
import { FINAL_TITLE, RIVALS } from "./constants";
import { masteryLevelFor } from "./math";
import { checkmateCount, totalStudents } from "./selectors";
import type { AchievementId, GameState } from "./types";

export interface AchievementDef {
  id: AchievementId;
  name: string;
  description: string;
  check: (state: GameState) => boolean;
}

const titleAchievements: AchievementDef[] = RIVALS.filter((r) => r.index < FINAL_TITLE).map((r) => ({
  id: `title-${r.index}` as AchievementId,
  name: r.title,
  description: `Beat ${r.name} and earn the title ${r.title}.`,
  check: (s: GameState) => s.bestTitle >= r.index,
}));

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "first-solve", name: "First Move", description: "Solve your first exercise.", check: (s) => s.stats.manualSolves >= 1 },
  { id: "solves-10", name: "Getting the Hang of It", description: "Solve 10 exercises.", check: (s) => s.stats.manualSolves >= 10 },
  { id: "solves-100", name: "Diligent Student", description: "Solve 100 exercises.", check: (s) => s.stats.manualSolves >= 100 },
  { id: "solves-1000", name: "Tireless Scholar", description: "Solve 1,000 exercises.", check: (s) => s.stats.manualSolves >= 1000 },
  { id: "combo-10", name: "On a Roll", description: "Answer 10 exercises in a row correctly.", check: (s) => s.stats.bestCombo >= 10 },
  { id: "combo-25", name: "In the Zone", description: "Answer 25 exercises in a row correctly.", check: (s) => s.stats.bestCombo >= 25 },
  { id: "first-student", name: "First Student", description: "Hire your first student.", check: (s) => s.stats.studentsHired >= 1 },
  { id: "students-100", name: "Full Classroom", description: "Have 100 students at once.", check: (s) => totalStudents(s) >= 100 },
  { id: "students-1000", name: "Packed Academy", description: "Have 1,000 students at once.", check: (s) => totalStudents(s) >= 1000 },
  ...titleAchievements,
  { id: "perfect-match", name: "Flawless", description: "Win a rival match without a single mistake.", check: (s) => s.stats.perfectMatches >= 1 },
  { id: "first-promotion", name: "Promotion!", description: "Promote for the first time.", check: (s) => s.stats.promotions >= 1 },
  { id: "crowns-10", name: "Crowned", description: "Earn 10 Crowns in total.", check: (s) => s.crownsEarned >= 10 },
  {
    id: "mastery-all-5",
    name: "Well-Rounded",
    description: "Reach mastery 5 in every lesson.",
    check: (s) => LESSON_IDS.every((id) => masteryLevelFor(s.lessons[id].mastery) >= 5),
  },
  { id: "world-champion", name: "Club Champion", description: "Beat the Club Champion in a full game.", check: (s) => s.won },
  // The mission (SPEC §12.6), appended so the earlier rows keep their places.
  { id: "first-checkmate", name: "Checkmate!", description: "Deliver your first checkmate.", check: (s) => checkmateCount(s) >= 1 },
  { id: "checkmates-1000", name: "Mating Net", description: "Deliver 1,000 checkmates.", check: (s) => checkmateCount(s) >= 1_000 },
  {
    id: "checkmates-100000",
    name: "The Mission",
    description: "Deliver 100,000 checkmates: the academy's mission is complete.",
    check: (s) => checkmateCount(s) >= 100_000,
  },
];

export const ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENTS.map((a) => a.id);

export function isAchievementId(value: unknown): value is AchievementId {
  return typeof value === "string" && (ACHIEVEMENT_IDS as readonly string[]).includes(value);
}

/** Ids that `state` qualifies for but has not recorded yet. */
export function pendingAchievements(state: GameState): AchievementId[] {
  if (state.achievements.length >= ACHIEVEMENTS.length) return [];
  const have = new Set<AchievementId>(state.achievements);
  const out: AchievementId[] = [];
  for (const a of ACHIEVEMENTS) if (!have.has(a.id) && a.check(state)) out.push(a.id);
  return out;
}

export interface AchievementRow {
  def: AchievementDef;
  unlocked: boolean;
}

/** For the Records tab. */
export function achievementRows(state: GameState): AchievementRow[] {
  const have = new Set<AchievementId>(state.achievements);
  return ACHIEVEMENTS.map((def) => ({ def, unlocked: have.has(def.id) }));
}

export function achievementById(id: AchievementId): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}
