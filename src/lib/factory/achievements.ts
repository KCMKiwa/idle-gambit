// Achievements of version 4 (SPEC §15.10): 35 stable string ids (Steam-ready, the ids of version 3
// where the meaning carried over), checked by the reducer after every state change; new ones are
// appended to `state.achievements` and queued as toasts.
import { ARMY_MAX, BOSS_NAME, LEAGUES, PIECES } from "./constants";
import { armyCountOf, coachCountOf, simulOf } from "./rules";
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

const recruited = (s: FactoryState, kind: "knight" | "bishop" | "rook" | "queen") => armyCountOf(s, kind) >= 1;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: "captures-1000",
    name: "Material Advantage",
    description: "Take 1,000 black pieces.",
    check: (s) => s.stats.handCaptures + s.stats.armyCaptures >= 1_000,
  },
  { id: "mates-100", name: "Century", description: "Deliver 100 checkmates.", check: (s) => s.mates >= 100 },
  { id: "first-knight", name: "Horsepower", description: "Recruit your first knight.", check: (s) => recruited(s, "knight") },
  { id: "first-bishop", name: "Diagonal Thinking", description: "Recruit your first bishop.", check: (s) => recruited(s, "bishop") },
  { id: "first-rook", name: "Castle Builder", description: "Recruit your first rook.", check: (s) => recruited(s, "rook") },
  { id: "first-queen", name: "Long Live the Queen", description: "Recruit the queen.", check: (s) => recruited(s, "queen") },
  bossAchievement(0, "beat-pete", "Off the Park Bench"),
  bossAchievement(1, "beat-knightley", "Unhorsed"),
  bossAchievement(2, "beat-bianca", "Club Favourite"),
  bossAchievement(3, "beat-rosa", "City Slicker"),
  bossAchievement(4, "beat-queenie", "National Treasure"),
  bossAchievement(5, "beat-castellan", "Castle Stormed"),
  bossAchievement(6, "beat-zug", "No More Zugzwang"),
  { id: "boards-4", name: "Simultaneous", description: "Play a Simul on 4 boards.", check: (s) => simulOf(s) >= 4 },
  { id: "boards-8", name: "The Full Hall", description: "Play a Simul on 8 boards.", check: (s) => simulOf(s) >= 8 },
  { id: "first-coach", name: "Delegation", description: "Hire your first coach.", check: (s) => coachCountOf(s) >= 1 },
  {
    id: "full-army",
    name: "The Full Set",
    description: "Recruit all fifteen pieces of your army.",
    check: (s) => PIECES.every((p) => armyCountOf(s, p) >= ARMY_MAX[p]),
  },
  { id: "checks-blocked-25", name: "Iron Defence", description: "Parry 25 CHECK!s in boss fights.", check: (s) => s.stats.checksBlocked >= 25 },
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
  { id: "nodes-10", name: "Opening Theory", description: "Own 10 levels of the Opening Tree.", check: (s) => goldLevelsOwned(s) >= 10 },
  { id: "nodes-100", name: "Deep Preparation", description: "Own 100 levels of the Opening Tree.", check: (s) => goldLevelsOwned(s) >= 100 },
  { id: "tempo-full", name: "On Fire", description: "Fill the Tempo bar.", check: (s) => s.stats.tempoFull >= 1 },
  { id: "sweep-10", name: "Clean Sweep", description: "Take 10 pieces by hand within one second.", check: (s) => s.stats.bestSweep >= 10 },
  { id: "first-brilliant", name: "Brilliant Move", description: "Play a Brilliant hit.", check: (s) => s.stats.brilliants >= 1 },
  { id: "brilliants-100", name: "Brilliant Career", description: "Play 100 Brilliant hits.", check: (s) => s.stats.brilliants >= 100 },
  { id: "first-immortal", name: "The Immortal Game", description: "Play an Immortal checkmate.", check: (s) => s.stats.immortals >= 1 },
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
