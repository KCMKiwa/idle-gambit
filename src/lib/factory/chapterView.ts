// The chapter card of version 4.1 (SPEC §16.4 item 9): what the card that opens a league shows.
// "LEAGUE 3 OF 8", the league's name, its crest (by index), "Goal: 1,000 checkmates", the boss with
// his portrait, and what is new ("New: bishops · Simul · Brilliant moves"), taken from the unlock
// line of the boss beaten to get here (the same `unlockLine` the boss card shows); the Park Bench
// says "New: your hand · pawns". The league's felt colours and accent of §16.3 come with it, so the
// curtain wipes across in them. Pure: no state, no clock. The Hall of Fame has no chapter (null).
import { BOSS_NAME, BOSS_SHORT_NAME, HALL_OF_FAME, LEAGUES } from "./constants";
import type { BossId } from "./types";

/** Leagues on the road to the crown ("LEAGUE n OF 8"). */
export const CHAPTER_LEAGUES = LEAGUES.length;

/** The felt of §16.3 per league (two tones) and its accent. */
export const LEAGUE_COLORS: readonly { felt: readonly [string, string]; accent: string }[] = [
  { felt: ["#1f6b4a", "#0f3b3a"], accent: "#7be07f" },
  { felt: ["#8a3b1f", "#4a1c1a"], accent: "#ffb04a" },
  { felt: ["#1f4f9a", "#1a2560"], accent: "#5db7ff" },
  { felt: ["#7a2a8a", "#3a1560"], accent: "#e07bff" },
  { felt: ["#a02a3a", "#50142a"], accent: "#ff7a5a" },
  { felt: ["#9a6a12", "#3a2a0a"], accent: "#ffd84a" },
  { felt: ["#127a8a", "#1a2a5a"], accent: "#5ef0e0" },
  { felt: ["#8a1220", "#1a0a14"], accent: "#ffc531" },
];

/** What the Park Bench brings: there is no boss before it. */
export const FIRST_CHAPTER_NEW: readonly string[] = ["your hand", "pawns"];

export interface ChapterView {
  /** League index 0–7. */
  league: number;
  name: string;
  /** "LEAGUE 3 OF 8". */
  title: string;
  /** "Goal: 1,000 checkmates" (the league's gate). */
  goal: string;
  bossId: BossId;
  bossName: string;
  bossShortName: string;
  /** What is new, in order ("bishops", "Simul", "Brilliant moves"). */
  news: string[];
  /** "New: bishops · Simul · Brilliant moves". */
  newLine: string;
  felt: readonly [string, string];
  accent: string;
}

/** 1000 → "1,000" (whole, en-US grouping, without the locale API). */
function grouped(value: number): string {
  const whole = Math.max(0, Math.floor(value));
  return String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * The items of an unlock line: "bishops, Simul and Brilliant moves" → bishops · Simul · Brilliant
 * moves; "knights join your army" → knights; "rooks and your first coaches" → rooks · your first
 * coaches.
 */
export function newsOf(unlockLine: string): string[] {
  return unlockLine
    .replace(/\s+joins? your army$/i, "")
    .split(/,\s*|\s+and\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/** The chapter card of `league` (0–7); null for the Hall of Fame and anything out of range. */
export function chapterView(league: number): ChapterView | null {
  if (!Number.isFinite(league)) return null;
  const l = Math.floor(league);
  if (l < 0 || l >= HALL_OF_FAME || l >= LEAGUES.length) return null;
  const def = LEAGUES[l];
  const news = l === 0 ? [...FIRST_CHAPTER_NEW] : newsOf(LEAGUES[l - 1].unlockLine);
  const colors = LEAGUE_COLORS[l];
  return {
    league: l,
    name: def.name,
    title: `LEAGUE ${l + 1} OF ${CHAPTER_LEAGUES}`,
    goal: `Goal: ${grouped(def.gate)} checkmates`,
    bossId: def.boss,
    bossName: BOSS_NAME[def.boss],
    bossShortName: BOSS_SHORT_NAME[def.boss],
    news,
    newLine: news.length > 0 ? `New: ${news.join(" · ")}` : "",
    felt: colors.felt,
    accent: colors.accent,
  };
}
