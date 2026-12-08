import { describe, expect, it } from "vitest";
import { HINT_IDS, hintDue, hintsFromProgress, isHintId, pendingTips, tipToast } from "./hints";
import { reduce } from "./reducer";
import { createInitialState } from "./state";
import { atLeague, makeState, stockOf } from "./testing";
import type { FactoryState, NodeId } from "./types";

const withLevels = (s: FactoryState, levels: Partial<Record<NodeId, number>>): FactoryState => ({ ...s, upgrades: { ...s.upgrades, ...levels } });
const tips = (s: FactoryState) => s.toasts.filter((t) => t.kind === "tip").map((t) => t.refId);

describe("one-time hints", () => {
  it("knows its ids", () => {
    expect(HINT_IDS).toHaveLength(6);
    expect(isHintId("tempo")).toBe(true);
    expect(isHintId("nope")).toBe(false);
    expect(isHintId(3)).toBe(false);
  });

  it("a new game has seen none; a 3.0-style save counts what its progress passed", () => {
    expect(createInitialState(0, 1).hints).toEqual([]);
    expect(hintsFromProgress(makeState())).toEqual([]);
    const advanced = withLevels(atLeague(3, { achievements: ["first-pawn"] }), { tempo: 1, touchMove: 1, second: 1 });
    expect(hintsFromProgress(advanced)).toEqual(["tree", "trophies", "tempo", "apprentice", "hold"]);
  });

  it("each tip has one sentence of text, the tree hint is the coach's", () => {
    const s = withLevels(atLeague(2), { tempo: 1, second: 1 });
    for (const id of HINT_IDS) {
      const t = tipToast(s, id);
      if (id === "tree") expect(t).toBeNull();
      else expect(t).toMatchObject({ kind: "tip", refId: id, text: expect.any(String), detail: expect.any(String) });
    }
    expect(tipToast(s, "tempo")!.detail).toContain("×1.5");
  });

  it("buying Tempo shows its tip once, and never again in that game (a new season included)", () => {
    let s = atLeague(1, { gold: 1e6, hints: ["tree", "trophies"] });
    s = withLevels(s, { clocks: 1, tables: 1 });
    expect(hintDue(s, "tempo")).toBe(false);
    s = reduce(s, { type: "buyNode", id: "tempo", amount: 1 });
    expect(s.upgrades.tempo).toBe(1);
    expect(tips(s)).toEqual(["tempo"]);
    expect(s.hints).toContain("tempo");
    const again = reduce(s, { type: "tick", now: s.lastSeen + 100 });
    expect(tips(again)).toEqual(["tempo"]);
    expect(pendingTips(again)).toEqual([]);
  });

  it("the Trophy tip waits for the end of the first-minutes coach", () => {
    let s: FactoryState = { ...createInitialState(0, 1), introDone: true };
    s = reduce(s, { type: "carve", now: 10 });
    expect(s.achievements).toContain("first-pawn");
    expect(tips(s)).toEqual([]);
    s = reduce(s, { type: "tutorialSkip" });
    s = reduce(s, { type: "tick", now: 200 });
    expect(tips(s)).toEqual(["trophies"]);
  });

  it("hold-to-carve and the Apprentice explain themselves when bought", () => {
    let s = withLevels(makeState({ gold: 1e6, hints: ["tree", "trophies"], mates: 3 }), { chisel: 1 });
    s = reduce(s, { type: "buyNode", id: "touchMove", amount: 1 });
    expect(tips(s)).toEqual(["hold"]);
    expect(s.stock).toEqual(stockOf({}));
    s = withLevels(atLeague(1, { gold: 1e6, hints: ["tree", "trophies", "hold"] }), { chisel: 2, touchMove: 1 });
    s = reduce(s, { type: "buyNode", id: "second", amount: 1 });
    expect(s.upgrades.second).toBe(1);
    expect(tips(s)).toEqual(["apprentice"]);
    expect(s.toasts.at(-1)!.detail).toMatch(/strokes a second/);
  });

  it("hintSeen marks one hint; buying a gold node retires the tree hint", () => {
    let s = makeState({ gold: 100 });
    expect(s.hints).toEqual([]);
    const seen = reduce(s, { type: "hintSeen", id: "tree" });
    expect(seen.hints).toEqual(["tree"]);
    expect(reduce(seen, { type: "hintSeen", id: "tree" })).toBe(seen);
    expect(reduce(s, { type: "hintSeen", id: "nope" as never })).toBe(s);
    s = reduce(s, { type: "buyNode", id: "chisel", amount: 1 });
    expect(s.hints).toContain("tree");
  });

  it("a new season keeps the hints shown; a new game starts without", () => {
    const s = { ...atLeague(8, { hints: ["tree", "tempo"] as FactoryState["hints"] }) };
    const next = reduce(s, { type: "startSeason", now: s.lastSeen + 1 });
    expect(next.season.number).toBe(2);
    expect(next.hints).toEqual(expect.arrayContaining(["tree", "tempo"]));
    expect(reduce(s, { type: "reset", now: 5 }).hints).toEqual([]);
  });
});
