import { describe, expect, it } from "vitest";
import { HALL_OF_FAME, LEAGUES } from "./constants";
import { chapterView } from "./chapterView";
import { FIGHT_FELT, HALL_COLORS_INDEX, LEAGUE_COLORS, TITLE_COLORS, feltVars, leagueColors } from "./leagueColors";

const HEX = /^#[0-9a-f]{6}$/;

describe("LEAGUE_COLORS", () => {
  it("has nine entries: the eight leagues and the Hall of Fame", () => {
    expect(LEAGUE_COLORS).toHaveLength(9);
    expect(LEAGUE_COLORS).toHaveLength(LEAGUES.length + 1);
    expect(HALL_COLORS_INDEX).toBe(HALL_OF_FAME);
  });

  it("every entry is two felt tones, an accent and a dark-square tone in hex", () => {
    for (const c of [...LEAGUE_COLORS, TITLE_COLORS]) {
      expect(c.felt).toHaveLength(2);
      for (const v of [...c.felt, c.accent, c.boardDark]) expect(v).toMatch(HEX);
    }
    for (const v of FIGHT_FELT) expect(v).toMatch(HEX);
  });

  it("the leagues tell apart: no two share a felt", () => {
    expect(new Set(LEAGUE_COLORS.map((c) => c.felt.join())).size).toBe(LEAGUE_COLORS.length);
  });

  it("is the one source of the chapter card's curtain", () => {
    for (let l = 0; l < LEAGUES.length; l++) {
      expect(chapterView(l)!.felt).toEqual(LEAGUE_COLORS[l].felt);
      expect(chapterView(l)!.accent).toBe(LEAGUE_COLORS[l].accent);
    }
  });
});

describe("leagueColors", () => {
  it("reads a stage league key", () => {
    expect(leagueColors("0")).toBe(LEAGUE_COLORS[0]);
    expect(leagueColors("7")).toBe(LEAGUE_COLORS[7]);
    expect(leagueColors(3)).toBe(LEAGUE_COLORS[3]);
    expect(leagueColors("hall")).toBe(LEAGUE_COLORS[HALL_COLORS_INDEX]);
    expect(leagueColors("x")).toBe(LEAGUE_COLORS[0]);
    expect(leagueColors(99)).toBe(LEAGUE_COLORS[HALL_COLORS_INDEX]);
  });
});

describe("feltVars", () => {
  it("sets the four CSS variables; a fight turns the felt red and keeps the board", () => {
    const c = LEAGUE_COLORS[2];
    expect(feltVars(c)).toEqual({ "--felt-a": c.felt[0], "--felt-b": c.felt[1], "--felt-accent": c.accent, "--board-dark": c.boardDark });
    const f = feltVars(c, true);
    expect([f["--felt-a"], f["--felt-b"]]).toEqual([...FIGHT_FELT]);
    expect(f["--board-dark"]).toBe(c.boardDark);
  });
});
