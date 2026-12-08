import { describe, expect, it } from "vitest";
import { reduce } from "./reducer";
import { ROOT_ID, TREE, nodeById, type NodeId } from "./tree";
import {
  buyNodeLevel,
  canBuyNode,
  effectTotal,
  effectTotalAt,
  emptyLevels,
  goldLevelsOwned,
  isRevealed,
  levelOf,
  masteryLevelsOwned,
  maxLevelOf,
  nodeNext,
  wallet,
  workshopPiece,
} from "./treeRules";
import { atLeague, makeState } from "./testing";
import type { FactoryState } from "./types";

const withLevels = (s: FactoryState, levels: Partial<Record<NodeId, number>>): FactoryState => ({ ...s, upgrades: { ...s.upgrades, ...levels } });

describe("levels", () => {
  it("a new game owns only the king; levels are clamped to the node's levels", () => {
    const empty = emptyLevels();
    expect(Object.keys(empty)).toHaveLength(TREE.length);
    expect(empty[ROOT_ID]).toBe(1);
    const s = makeState();
    expect(levelOf(s, ROOT_ID)).toBe(1);
    expect(levelOf(s, "chisel")).toBe(0);
    expect(levelOf(withLevels(s, { chisel: 99 }), "chisel")).toBe(maxLevelOf("chisel"));
    expect(levelOf(withLevels(s, { chisel: -3 }), "chisel")).toBe(0);
    expect(levelOf(withLevels(s, { chisel: 2.7 }), "chisel")).toBe(2);
    expect(goldLevelsOwned(withLevels(s, { chisel: 2, fork: 1, divineRight: 3 }))).toBe(3);
    expect(masteryLevelsOwned(withLevels(s, { chisel: 2, divineRight: 3 }))).toBe(3);
  });
});

describe("effect totals", () => {
  it("adds or multiplies the owned levels onto the base", () => {
    const s = makeState();
    expect(effectTotal(s, "clickPower")).toBe(1);
    expect(effectTotal(s, "attackTime")).toBe(4000);
    const owned = withLevels(s, { chisel: 2, pawnMajority: 1, clocks: 1, openFile: 1 });
    expect(effectTotal(owned, "clickPower")).toBe(1 + nodeById("chisel").effect!.values[1] + nodeById("pawnMajority").effect!.values[0]);
    expect(effectTotal(owned, "attackTime")).toBeCloseTo(4000 * nodeById("clocks").effect!.values[0] * nodeById("openFile").effect!.values[0]);
  });

  it("per-piece kinds count per piece", () => {
    const s = withLevels(makeState(), { "tools-pawn": 2, "overtime-knight": 1 });
    expect(effectTotal(s, "tools", "pawn")).toBe(4);
    expect(effectTotal(s, "tools", "knight")).toBe(1);
    expect(effectTotal(s, "overtime", "knight")).toBe(nodeById("overtime-knight").effect!.values[0]);
    expect(effectTotal(s, "overtime", "pawn")).toBe(0);
  });

  it("effectTotalAt previews another level without touching the state's cache", () => {
    const s = withLevels(makeState(), { chisel: 1 });
    expect(effectTotalAt(s, "chisel", 2)).toBe(1 + nodeById("chisel").effect!.values[1]);
    expect(effectTotalAt(s, "chisel", 0)).toBe(1);
    expect(effectTotal(s, "clickPower")).toBe(1 + nodeById("chisel").effect!.values[0]);
  });

  it("a replaced upgrades object gets fresh totals", () => {
    const s = makeState();
    expect(effectTotal(s, "clickPower")).toBe(1);
    const t = withLevels(s, { chisel: 1 });
    expect(effectTotal(t, "clickPower")).toBe(2);
    expect(effectTotal(s, "clickPower")).toBe(1);
  });
});

describe("reveal, locks and prices", () => {
  it("the king's children are shown from the start, the rest once a parent has a level", () => {
    const s = makeState();
    for (const n of TREE) {
      const shown = n.id === ROOT_ID || n.parents.includes(ROOT_ID);
      expect(isRevealed(s, n.id)).toBe(shown);
    }
    expect(isRevealed(withLevels(s, { chisel: 1 }), "touchMove")).toBe(true);
  });

  it("a version 3.0 save that owns a node without its parent shows the path to it", () => {
    const s = withLevels(makeState(), { coachTraining: 2 });
    for (const id of ["coachTraining", "nightShift", "tools-pawn", "overtime-pawn"] as NodeId[]) expect(isRevealed(s, id)).toBe(true);
    expect(nodeNext(s, "nightShift")!.block).not.toBe("hidden");
  });

  it("nodeNext names the block: hidden, league, workshops; null when maxed", () => {
    const s = makeState({ gold: 1e12 });
    expect(nodeNext(s, "tables")).toMatchObject({ level: 1, block: "hidden", league: 1, currency: "gold" });
    expect(nodeNext(withLevels(s, { clocks: 1 }), "tables")!.block).toBe("league");
    expect(nodeNext(atLeague(1, { upgrades: withLevels(s, { clocks: 1 }).upgrades }), "tables")!.block).toBeNull();
    const tools = withLevels(s, { "overtime-pawn": 1 });
    expect(nodeNext(tools, "tools-pawn")).toMatchObject({ block: "workshops", workshops: 10 });
    expect(nodeNext({ ...tools, workshops: { ...tools.workshops, pawn: 10 } }, "tools-pawn")!.block).toBeNull();
    expect(nodeNext(withLevels(s, { tempo: 1 }), "tempo")).toBeNull();
    expect(workshopPiece(nodeById("tools-rook"))).toBe("rook");
    expect(workshopPiece(nodeById("overtime-rook"))).toBeNull();
  });

  it("canBuyNode checks the wallet of the level's currency", () => {
    const poor = makeState({ gold: 0, trophies: 0 });
    expect(canBuyNode(poor, "chisel")).toBe(false);
    const rich = makeState({ gold: 1e9, trophies: 0 });
    expect(canBuyNode(rich, "chisel")).toBe(true);
    expect(canBuyNode(rich, "divineRight")).toBe(false);
    const trophies = makeState({ gold: 0, trophies: 5 });
    expect(wallet(trophies, "trophies")).toBe(5);
    expect(canBuyNode(trophies, "divineRight")).toBe(true);
    expect(canBuyNode(rich, "nope" as NodeId)).toBe(false);
  });

  it("buyNodeLevel pays gold or Trophies and replaces the upgrades object", () => {
    const d = makeState({ gold: 100, trophies: 10 });
    const before = d.upgrades;
    buyNodeLevel(d, "chisel");
    expect(d.upgrades).not.toBe(before);
    expect(levelOf(d, "chisel")).toBe(1);
    expect(d.gold).toBe(100 - nodeById("chisel").levels[0].cost);
    buyNodeLevel(d, "divineRight");
    expect(d.trophies).toBe(10 - nodeById("divineRight").levels[0].cost);
    expect(d.gold).toBe(100 - nodeById("chisel").levels[0].cost);
  });
});

describe("buyNode action", () => {
  it("buys one level or as many as the wallet allows; buyUpgrade is an alias", () => {
    const s = makeState({ gold: 1e12 });
    const one = reduce(s, { type: "buyNode", id: "chisel", amount: 1 });
    expect(levelOf(one, "chisel")).toBe(1);
    // In the Park Bench only the first level is unlocked.
    expect(levelOf(reduce(s, { type: "buyNode", id: "chisel", amount: "max" }), "chisel")).toBe(1);
    const late = atLeague(7, { gold: 1e15 });
    expect(levelOf(reduce(late, { type: "buyNode", id: "chisel", amount: "max" }), "chisel")).toBe(maxLevelOf("chisel"));
    expect(levelOf(reduce(s, { type: "buyUpgrade", id: "chisel" }), "chisel")).toBe(1);
    expect(reduce(s, { type: "buyNode", id: "tables", amount: 1 })).toBe(s);
    expect(reduce(makeState(), { type: "buyNode", id: "chisel", amount: 1 })).toEqual(makeState());
  });
});
