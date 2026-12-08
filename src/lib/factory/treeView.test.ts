import { describe, expect, it } from "vitest";
import { reduce } from "./reducer";
import { ROOT_ID, TREE, nodeById, type NodeId } from "./tree";
import {
  INTRO_PANELS,
  LOCKED_NEXT_MAX,
  UP_NEXT_MAX,
  effectLine,
  effectText,
  flashesSince,
  introView,
  lockedNext,
  seasonView,
  tempoView,
  treeBadge,
  treeNodeView,
  treeView,
  trophiesSpent,
  trophyView,
  upNext,
} from "./treeView";
import { atLeague, makeState } from "./testing";
import type { FactoryState } from "./types";

const withLevels = (s: FactoryState, levels: Partial<Record<NodeId, number>>): FactoryState => ({ ...s, upgrades: { ...s.upgrades, ...levels } });

describe("effect texts", () => {
  it("say what a node does now → next, in plain words", () => {
    const s = makeState();
    expect(effectText(s, "chisel")).toEqual({ label: "Hand power", now: "1", next: "1.5" });
    expect(effectLine(effectText(s, "chisel"))).toBe("Hand power: 1\u00a0→\u00a01.5");
    expect(effectText(s, "fork")).toEqual({ label: "Fork: extra pieces hit", now: "0", next: "1" });
    expect(effectText(s, "promotion")).toEqual({ label: "Pawns promote to queens", now: "off", next: "on" });
    expect(effectText(s, "fortress")).toMatchObject({ label: "Extra clock time", now: "+0 s", next: "+3 s" });
    expect(effectText(s, "royalTreasury")).toMatchObject({ label: "Gold at a season's start", now: "0 gold", next: "500 gold" });
    expect(effectText(s, "recruit-pawn")).toEqual({ label: "Pawns in your army", now: "0", next: "1" });
    expect(effectText(s, "touchMove")).toMatchObject({ label: "Hits per second while held", now: "off", next: "1 /s" });
    expect(effectText(s, "queue")).toMatchObject({ label: "Boards at once", now: "1" });
    const maxed = withLevels(s, { promotion: 1 });
    expect(effectText(maxed, "promotion").next).toBeNull();
    expect(effectLine(effectText(maxed, "promotion"))).toBe("Pawns promote to queens: on");
    expect(effectText(s, ROOT_ID)).toEqual({ label: "", now: "", next: null });
  });

  it("effect lines keep units with their numbers and now → next on one line", () => {
    const s = makeState();
    expect(effectLine(effectText(s, "doubledPawns"))).toBe("Neighbours take: 0\u00a0%\u00a0→\u00a00.8\u00a0%");
    expect(effectLine(effectText(s, "fortress"))).toBe("Extra clock time: +0\u00a0s\u00a0→\u00a0+3\u00a0s");
    expect(effectLine(effectText(s, "royalTreasury"))).toBe("Gold at a season's start: 0\u00a0gold\u00a0→\u00a0500\u00a0gold");
  });

  it("show two decimals below one second, so a small step does not read as no change", () => {
    expect(effectText(withLevels(makeState(), { clocks: 5 }), "clocks")).toMatchObject({ label: "Rematch wait", now: "0.38 s", next: "0.34 s" });
    expect(effectText(withLevels(makeState(), { clocks: 1 }), "clocks")).toMatchObject({ now: "0.59 s", next: "0.5 s" });
  });
});

describe("treeView", () => {
  it("a new game: the king maxed, his children shown, the rest hidden; edges only between shown nodes", () => {
    const s = makeState({ gold: 6 });
    const v = treeView(s);
    expect(v.nodes).toHaveLength(TREE.length);
    const byId = new Map(v.nodes.map((n) => [n.id, n]));
    expect(byId.get(ROOT_ID)!.state).toBe("maxed");
    expect(byId.get("sharpAttack")!.state).toBe("available"); // 8 gold, 6 on hand
    expect(byId.get("recruit-pawn")!.state).toBe("affordable");
    expect(byId.get("fork")!.state).toBe("affordable");
    expect(byId.get("touchMove")!.state).toBe("hidden");
    expect(byId.get("divineRight")!).toMatchObject({ state: "available", currency: "trophies", mastery: true });
    const shown = v.nodes.filter((n) => n.state !== "hidden");
    expect(v.edges.length).toBe(shown.length - 1);
    for (const e of v.edges) {
      expect(byId.get(e.from)!.state).not.toBe("hidden");
      expect(byId.get(e.to)!.state).not.toBe("hidden");
      expect(e.lit).toBe(false);
    }
    expect(v.bounds.minX).toBeLessThan(0);
    expect(v.bounds.maxX).toBeGreaterThan(0);
    expect(v.badge).toBe(treeBadge(s));
    expect(v.gold).toBe(6);
  });

  it("owned, locked (with the reason) and maxed nodes; lit edges", () => {
    const s = withLevels(makeState({ gold: 1e9 }), { clocks: 1, chisel: 2, "recruit-pawn": 1, promotion: 1 });
    const v = treeView(s);
    const byId = new Map(v.nodes.map((n) => [n.id, n]));
    expect(byId.get("chisel")).toMatchObject({ state: "owned", level: 2, lockReason: "Beat Pete the Pawn-Pusher", canBuy: false });
    expect(byId.get("tables")).toMatchObject({ state: "locked", lockReason: "Beat Pete the Pawn-Pusher" });
    // A league lock names the league and the boss as data too (the crest of a locked medallion).
    expect(byId.get("tables")).toMatchObject({ lockLeague: 1, lockBoss: "pete" });
    expect(byId.get("recruit-knight")).toMatchObject({ state: "locked", lockLeague: 1, lockBoss: "pete" });
    expect(byId.get("fork")).toMatchObject({ state: "affordable", lockLeague: null, lockBoss: null });
    expect(byId.get("promotion")).toMatchObject({ state: "maxed", cost: null });
    expect(v.edges.find((e) => e.from === ROOT_ID && e.to === "clocks")!.lit).toBe(true);
    const node = treeNodeView(s, "chisel");
    expect(node).toMatchObject({ branch: "pawn", branchName: "Pawn", name: nodeById("chisel").name, icon: "chisel" });
    expect(node.cx).toBeCloseTo(node.x / 2);
    expect(node.cy).toBeCloseTo((node.y * Math.sqrt(3)) / 2);
  });
});

describe("upNext and the badge", () => {
  it("at most seven levels: buyable now first, then cheapest; no locked or hidden ones", () => {
    const s = makeState({ gold: 8 });
    const rows = upNext(s);
    expect(rows.length).toBeLessThanOrEqual(UP_NEXT_MAX);
    expect(rows[0].canBuy).toBe(true);
    const firstShort = rows.findIndex((r) => !r.canBuy);
    if (firstShort >= 0) expect(rows.slice(firstShort).every((r) => !r.canBuy)).toBe(true);
    for (const r of rows) expect(["available", "affordable", "owned"]).toContain(r.state);
    // Mastery only when the Trophies are there.
    expect(rows.some((r) => r.mastery)).toBe(false);
    expect(upNext(makeState({ gold: 0, trophies: 5 })).some((r) => r.mastery && r.canBuy)).toBe(true);
    expect(upNext(atLeague(7, { gold: 1e15 }))).toHaveLength(6); // only the king's children are shown
    const rich = upNext(withLevels(atLeague(7, { gold: 1e15 }), { chisel: 1, bounty: 1, clocks: 1 }));
    expect(rich).toHaveLength(UP_NEXT_MAX);
    for (let i = 1; i < rich.length; i++) expect(rich[i].cost!).toBeGreaterThanOrEqual(rich[i - 1].cost!);
  });

  it("lockedNext: what waits for a boss, nearest first, at most four", () => {
    const s = withLevels(makeState({ gold: 1e9 }), { clocks: 1, chisel: 1, bounty: 1, fork: 1, "recruit-pawn": 1 });
    const rows = lockedNext(s);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(LOCKED_NEXT_MAX);
    for (const r of rows) {
      expect(r.lockReason).not.toBeNull();
      expect(r.currency).toBe("gold");
      expect(r.canBuy).toBe(false);
    }
    const rank = (r: (typeof rows)[number]) => r.lockLeague ?? s.league;
    for (let i = 1; i < rows.length; i++) expect(rank(rows[i])).toBeGreaterThanOrEqual(rank(rows[i - 1]));
    expect(lockedNext(s, 2)).toHaveLength(Math.min(2, rows.length));
    // The Hall of Fame has no league locks left.
    expect(lockedNext(atLeague(8, { gold: 0 })).every((r) => r.lockLeague === null)).toBe(true);
  });

  it("the badge counts nodes whose next level can be bought now", () => {
    expect(treeBadge(makeState({ gold: 0 }))).toBe(0);
    expect(treeBadge(makeState({ gold: 8 }))).toBe(treeView(makeState({ gold: 8 })).nodes.filter((n) => n.canBuy).length);
    expect(treeBadge(makeState({ gold: 1e9 }))).toBeGreaterThanOrEqual(6);
  });
});

describe("Tempo, Trophies, seasons, intro, flashes", () => {
  it("tempoView: on from the first game; the meter cools after 3 s", () => {
    expect(tempoView(makeState())).toMatchObject({ unlocked: true, value: 0, goldMult: 1 });
    const hot = { ...makeState(), tempo: { value: 1, lastHandAt: 10_000 } };
    expect(tempoView(hot, 12_000)).toMatchObject({ unlocked: true, value: 1, onFire: true, cooling: false, goldMult: 1.5, maxMult: 1.5 });
    const cool = tempoView(hot, 18_000);
    expect(cool.cooling).toBe(true);
    expect(cool.value).toBeCloseTo(1 - 5 * cool.coolPerS);
    expect(cool.onFire).toBe(false);
  });

  it("trophyView splits the sources", () => {
    const s = makeState({ trophies: 12, achievements: ["captures-1000", "mates-100"] });
    const t = trophyView({ ...withLevels(s, { divineRight: 2 }), season: { number: 2, startedAtMs: 0, records: [{ season: 1, timeMs: 1 }] } });
    expect(t).toMatchObject({ trophies: 12, fromAchievements: 2, fromSeasons: 5, masteryLevels: 2, earned: 7 });
    // Spent: the price of the Mastery levels owned (Divine Right 1 and 2).
    expect(t.spent).toBe(nodeById("divineRight").levels[0].cost + nodeById("divineRight").levels[1].cost);
    expect(trophiesSpent(s)).toBe(0);
  });

  it("seasonView: the next season's multiplier, what stays and goes, the records with the best marked", () => {
    const s = atLeague(8, { stats: { ...makeState().stats, timePlayedMs: 5_000 } });
    const v = seasonView({ ...s, season: { number: 2, startedAtMs: 1_000, records: [{ season: 1, timeMs: 9_000 }, { season: 2, timeMs: 4_000 }] } });
    expect(v).toMatchObject({ season: 2, seasonsFinished: 2, multiplier: 2, canStart: true, nextSeason: 3, nextMultiplier: 3, currentTimeMs: 4_000 });
    expect(v.records).toEqual([
      { season: 1, timeMs: 9_000, best: false },
      { season: 2, timeMs: 4_000, best: true },
    ]);
    expect(v.keeps.join(" ")).toContain("Mastery");
    expect(v.resets.join(" ")).toContain("Park Bench");
    expect(seasonView(makeState()).canStart).toBe(false);
  });

  it("introView shows the three panels until introDone", () => {
    const s = makeState({ introDone: false });
    expect(introView(s)).toEqual({ show: true, panels: INTRO_PANELS });
    expect(INTRO_PANELS).toHaveLength(3);
    expect(introView(reduce(s, { type: "introDone" })).show).toBe(false);
  });

  it("flashesSince returns the newer flashes", () => {
    const s = makeState({
      flashes: [
        { id: 3, kind: "flag" },
        { id: 4, kind: "wave" },
      ],
    });
    expect(flashesSince(s, 3).map((f) => f.id)).toEqual([4]);
    expect(flashesSince(s, 0)).toHaveLength(2);
  });
});
