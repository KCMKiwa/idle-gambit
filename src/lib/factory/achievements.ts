// Achievements of the Checkmate Factory: stable string ids (Steam-ready), checked by the reducer
// after every state change; new ones are appended to `state.achievements` and queued as toasts.
import { BOSS_NAME, LEAGUES } from "./constants";
import { coachCount } from "./rules";
import { goldLevelsOwned, masteryLevelsOwned } from "./treeRules";
import type { AchievementId, FactoryState } from "./types";

export interface AchievementDef {
  id: AchievementId;
  name: string;
  description: string;
  check: (state: FactoryState) => boolean;
}

const bossAchievement = (league: number, id: AchievementId, name: string): AchievementDef => ({
  id,
  name,
  description: `Beat ${BOSS_NAME[LEAGUES[league].boss]}.`,
  check: (s) => s.league > league,
});

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "first-pawn", name: "Woodworker", description: "Carve your first pawn.", check: (s) => s.stats.made.pawn >= 1 },
  { id: "first-checkmate", name: "Checkmate!", description: "Deliver your first checkmate.", check: (s) => s.mates >= 1 },
  { id: "first-knight", name: "Horsepower", description: "Make your first knight.", check: (s) => s.stats.made.knight >= 1 },
  { id: "first-bishop", name: "Diagonal Thinking", description: "Make your first bishop.", check: (s) => s.stats.made.bishop >= 1 },
  { id: "first-rook", name: "Castle Builder", description: "Make your first rook.", check: (s) => s.stats.made.rook >= 1 },
  { id: "first-queen", name: "Long Live the Queen", description: "Make your first queen.", check: (s) => s.stats.made.queen >= 1 },
  bossAchievement(0, "beat-pete", "Off the Park Bench"),
  bossAchievement(1, "beat-knightley", "Unhorsed"),
  bossAchievement(2, "beat-bianca", "Club Favourite"),
  bossAchievement(3, "beat-rosa", "City Slicker"),
  bossAchievement(4, "beat-queenie", "National Treasure"),
  bossAchievement(5, "beat-castellan", "Castle Stormed"),
  bossAchievement(6, "beat-zug", "No More Zugzwang"),
  { id: "boards-4", name: "Simultaneous", description: "Own 4 boards.", check: (s) => s.boards.length >= 4 },
  { id: "boards-8", name: "The Full Hall", description: "Own 8 boards.", check: (s) => s.boards.length >= 8 },
  { id: "first-coach", name: "Delegation", description: "Hire your first coach.", check: (s) => coachCount(s) >= 1 },
  { id: "foreman", name: "Middle Management", description: "Put the foreman to work.", check: (s) => s.foreman },
  { id: "checks-blocked-25", name: "Iron Defence", description: "Block 25 CHECK!s in boss fights.", check: (s) => s.stats.checksBlocked >= 25 },
  {
    id: "flawless-boss",
    name: "Untouchable",
    description: "Beat a boss without missing a single CHECK!.",
    check: (s) => s.stats.flawlessWins >= 1,
  },
  { id: "first-brilliancy", name: "Brilliant!!", description: "Solve a Brilliancy.", check: (s) => s.stats.brilliancySolved >= 1 },
  { id: "brilliancies-10", name: "Brilliancy Prize", description: "Solve 10 Brilliancies.", check: (s) => s.stats.brilliancySolved >= 10 },
  { id: "golden-knight", name: "Golden Touch", description: "Catch a Golden Knight.", check: (s) => s.stats.goldenKnights >= 1 },
  { id: "mates-1000", name: "Mating Net", description: "Deliver 1,000 checkmates.", check: (s) => s.mates >= 1_000 },
  { id: "mates-100000", name: "Mass Production", description: "Deliver 100,000 checkmates.", check: (s) => s.mates >= 100_000 },
  {
    id: "one-million",
    name: "One Million",
    description: "Play checkmate number 1,000,000 against The Champion.",
    check: (s) => s.wonAtMs !== null,
  },
  // Version 3.1: the Opening Tree, Tempo, luck and seasons (SPEC §14). Each pays a Trophy.
  { id: "first-node", name: "Opening Theory", description: "Buy your first node of the Opening Tree.", check: (s) => goldLevelsOwned(s) >= 1 },
  { id: "nodes-100", name: "Deep Preparation", description: "Own 100 levels of the Opening Tree.", check: (s) => goldLevelsOwned(s) >= 100 },
  { id: "tempo-full", name: "On Fire", description: "Fill the Tempo bar.", check: (s) => s.stats.tempoFull >= 1 },
  { id: "perfect-cut", name: "Clean Cut", description: "Carve a Perfect Cut.", check: (s) => s.stats.perfectCuts >= 1 },
  { id: "first-brilliant", name: "Brilliant Move", description: "Play a Brilliant attack.", check: (s) => s.stats.brilliants >= 1 },
  { id: "brilliants-100", name: "Brilliant Career", description: "Play 100 Brilliant attacks.", check: (s) => s.stats.brilliants >= 100 },
  { id: "first-immortal", name: "The Immortal Game", description: "Play an Immortal attack.", check: (s) => s.stats.immortals >= 1 },
  { id: "first-mastery", name: "Mastery", description: "Buy your first Mastery node.", check: (s) => masteryLevelsOwned(s) >= 1 },
  { id: "season-2", name: "Back to the Bench", description: "Start a second season.", check: (s) => s.season.number >= 2 },
  {
    id: "title-defended",
    name: "Title Defence",
    description: "Reach the millionth checkmate in a second season.",
    check: (s) => s.season.records.length >= 2,
  },
];

export const ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENTS.map((a) => a.id);

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievementById(id: AchievementId): AchievementDef | undefined {
  return BY_ID.get(id);
}

export function isAchievementId(value: unknown): value is AchievementId {
  return typeof value === "string" && BY_ID.has(value as AchievementId);
}

/** Achievements whose condition holds but which are not earned yet, in table order. */
export function pendingAchievements(state: FactoryState): AchievementDef[] {
  const owned = new Set(state.achievements);
  return ACHIEVEMENTS.filter((a) => !owned.has(a.id) && a.check(state));
}

export interface AchievementRow {
  id: AchievementId;
  name: string;
  description: string;
  earned: boolean;
}

/** All achievements for the Records tab, earned or not, in table order. */
export function achievementRows(state: FactoryState): AchievementRow[] {
  const owned = new Set(state.achievements);
  return ACHIEVEMENTS.map((a) => ({ id: a.id, name: a.name, description: a.description, earned: owned.has(a.id) }));
}
