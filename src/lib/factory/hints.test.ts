import { describe, expect, it } from "vitest";
import { HINT_IDS, hintDue, hintsFromProgress, isHintId, pendingTips, tipToast } from "./hints";
import { reduce } from "./reducer";
import { createInitialState } from "./state";
import { atLeague, makeState, withBlack, withLevels } from "./testing";
import type { FactoryState } from "./types";

const tips = (s: FactoryState) => s.toasts.filter((t) => t.kind === "tip").map((t) => t.refId);
const target = (s: FactoryState) =>
  withBlack(s, [
    ["king", 60, 1e9],
    ["pawn", 52, 1e9],
  ]);

describe("one-time hints", () => {
  it("knows its ids", () => {
    expect(HINT_IDS).toEqual(["tree", "trophies", "tempo", "brilliant", "ghost", "hold"]);
    expect(isHintId("tempo")).toBe(true);
    expect(isHintId("apprentice")).toBe(false);
    expect(isHintId(3)).toBe(false);
  });

  it("a new game has seen none; a save without the field counts what its progress passed", () => {
    expect(createInitialState(0, 1).hints).toEqual([]);
    expect(hintsFromProgress(makeState())).toEqual([]);
    const advanced = withLevels(atLeague(3, { achievements: ["captures-1000"], stats: { ...makeState().stats, hits: 50 } }), { touchMove: 1, second: 1 });
    expect(hintsFromProgress(advanced)).toEqual(["tree", "trophies", "tempo", "ghost", "hold"]);
  });

  it("each tip has one sentence of text, the tree hint is the coach's", () => {
    const s = withLevels(atLeague(2), { second: 1 });
    for (const id of HINT_IDS) {
      const t = tipToast(s, id);
      if (id === "tree") expect(t).toBeNull();
      else expect(t).toMatchObject({ kind: "tip", refId: id, text: expect.any(String), detail: expect.any(String) });
    }
    expect(tipToast(s, "tempo")!.detail).toContain("×1.5");
    expect(tipToast(s, "ghost")!.detail).toContain("0.2");
  });

  it("each tip fits the message strip in two lines (at most 125 characters with its title)", () => {
    const s = withLevels(atLeague(7), { second: 1 });
    for (const id of HINT_IDS) {
      const t = tipToast(s, id);
      if (t) expect(`${t.text} · ${t.detail}`.length, id).toBeLessThanOrEqual(125);
    }
  });

  it("the Tempo tip comes after ten hand hits, once", () => {
    let s = target(makeState({ hints: ["tree", "trophies"] }));
    for (let i = 0; i < 9; i++) s = reduce(s, { type: "hit", square: 52, now: 0 });
    expect(hintDue(s, "tempo")).toBe(false);
    s = reduce(s, { type: "hit", square: 52, now: 0 });
    expect(tips(s)).toEqual(["tempo"]);
    s = reduce(s, { type: "hit", square: 52, now: 0 });
    expect(tips(s)).toEqual(["tempo"]);
    expect(pendingTips(s)).toEqual([]);
  });

  it("the first Brilliant hit explains itself", () => {
    let s = target(atLeague(2, { hints: ["tree", "trophies", "tempo"] }));
    for (let i = 0; i < 500 && s.stats.brilliants === 0; i++) s = reduce(s, { type: "hit", square: 52, now: 0 });
    expect(s.stats.brilliants).toBeGreaterThan(0);
    expect(tips(s)).toContain("brilliant");
  });

  it("the Trophy tip waits for the end of the first-minutes coach", () => {
    const fresh = createInitialState(0, 1);
    let s: FactoryState = target({ ...fresh, introDone: true, stats: { ...fresh.stats, handCaptures: 999 } });
    s = reduce(withBlack(s, [["king", 60, 9], ["pawn", 52, 1]]), { type: "hit", square: 52, now: 10 });
    expect(s.achievements).toContain("captures-1000");
    expect(tips(s)).toEqual([]);
    s = reduce(s, { type: "tutorialSkip" });
    s = reduce(s, { type: "tick", now: 200 });
    expect(tips(s)).toEqual(["trophies"]);
  });

  it("Touch-Move and the Ghost Hand explain themselves when bought", () => {
    let s = withLevels(atLeague(1, { gold: 1e6, hints: ["tree", "trophies"] }), { chisel: 1 });
    s = reduce(s, { type: "buyNode", id: "touchMove", amount: 1 });
    expect(tips(s)).toEqual(["hold"]);
    s = withLevels(atLeague(1, { gold: 1e6, hints: ["tree", "trophies", "hold"] }), { chisel: 2, touchMove: 1 });
    s = reduce(s, { type: "buyNode", id: "second", amount: 1 });
    expect(s.upgrades.second).toBe(1);
    expect(tips(s)).toEqual(["ghost"]);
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
    const s = atLeague(8, { hints: ["tree", "tempo"] as FactoryState["hints"] });
    const next = reduce(s, { type: "startSeason", now: s.lastSeen + 1 });
    expect(next.season.number).toBe(2);
    expect(next.hints).toEqual(expect.arrayContaining(["tree", "tempo"]));
    expect(reduce(s, { type: "reset", now: 5 }).hints).toEqual([]);
  });
});
