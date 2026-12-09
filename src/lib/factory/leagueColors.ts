// The league colours of version 4.1 (SPEC §16.3): one table for the felt behind the Stage, the
// board's dark squares and the drama (the chapter card's curtain). The stage root and the title
// screen set them as the CSS variables `--felt-a`, `--felt-b`, `--felt-accent` and `--board-dark`
// (`feltVars`); the registered properties in globals.css blend them over 1.2 s. Pure data.

export interface LeagueColors {
  /** The felt's two tones: the bright swirl and the ground. */
  felt: readonly [string, string];
  /** The league's accent (the current crest's glow, the checkmate flash). */
  accent: string;
  /** The board's dark squares: a tone of the league that the black pieces stand out from. */
  boardDark: string;
}

/** Leagues 0–7 and, at index 8, the Hall of Fame. */
export const LEAGUE_COLORS: readonly LeagueColors[] = [
  { felt: ["#2f9a66", "#145a50"], accent: "#7be07f", boardDark: "#5aa469" },
  { felt: ["#c0582a", "#6a2a1e"], accent: "#ffb04a", boardDark: "#b3743f" },
  { felt: ["#2f72d0", "#22348a"], accent: "#5db7ff", boardDark: "#6a9ad6" },
  { felt: ["#a63cbc", "#4e2290"], accent: "#e07bff", boardDark: "#c76bbf" },
  { felt: ["#d03a50", "#74203e"], accent: "#ff7a5a", boardDark: "#b8705a" },
  { felt: ["#c8921c", "#5e4410"], accent: "#ffd84a", boardDark: "#ad8a3e" },
  { felt: ["#18a6b8", "#24407e"], accent: "#5ef0e0", boardDark: "#3e9a9a" },
  { felt: ["#c01a30", "#4a1430"], accent: "#ffc531", boardDark: "#cc7a7e" },
  { felt: ["#dcaa2a", "#7a5e24"], accent: "#fff4dc", boardDark: "#a8925c" },
];

/** Index of the Hall of Fame's colours in `LEAGUE_COLORS`. */
export const HALL_COLORS_INDEX = 8;

/** A boss fight: the felt turns red (the board keeps its league tone). */
export const FIGHT_FELT: readonly [string, string] = ["#e0203c", "#5a0a1c"];

/** The title screen: crimson and indigo with a gold accent. */
export const TITLE_COLORS: LeagueColors = { felt: ["#8a1220", "#1a2560"], accent: "#ffc531", boardDark: "#a35866" };

/** The colours of a stage league key ("0".."7" | "hall", see `stageLeagueKey`); league 0 for anything else. */
export function leagueColors(key: string | number): LeagueColors {
  if (key === "hall") return LEAGUE_COLORS[HALL_COLORS_INDEX];
  const n = typeof key === "number" ? key : Number.parseInt(key, 10);
  if (!Number.isFinite(n)) return LEAGUE_COLORS[0];
  return LEAGUE_COLORS[Math.min(HALL_COLORS_INDEX, Math.max(0, Math.floor(n)))];
}

/** The CSS variables of a set of colours; in a fight the felt is red. */
export function feltVars(colors: LeagueColors, fight = false): Record<string, string> {
  const [a, b] = fight ? FIGHT_FELT : colors.felt;
  return { "--felt-a": a, "--felt-b": b, "--felt-accent": colors.accent, "--board-dark": colors.boardDark };
}
