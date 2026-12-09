import { describe, expect, it } from "vitest";
import { HALL_OF_FAME, LEAGUES } from "./constants";
import { compactValue, ladderView, shownLeague, stageLeagueKey, upNextEffect, UP_NEXT_EFFECT_MAX } from "./runView";
import { atLeague, makeState, withLevels } from "./testing";
import { EFFECT_KINDS, EFFECTS, SHORT_LABEL_MAX, TREE, shortEffectLabel, type NodeId } from "./tree";
import { PIECES } from "./constants";
import type { FactoryState } from "./types";

describe("ladderView", () => {
  it("eight leagues and the crown: done, current, later", () => {
    const v = ladderView(atLeague(2));
    expect(v.rungs).toHaveLength(8);
    expect(v.rungs.map((r) => r.status)).toEqual(["done", "done", "current", "later", "later", "later", "later", "later"]);
    expect(v.rungs[2]).toMatchObject({ index: 2, name: LEAGUES[2].name, bossId: LEAGUES[2].boss });
    expect(v.rungs[0].bossName).toBe("Pete the Pawn-Pusher");
    expect(v.crown).toEqual({ name: "Hall of Fame", status: "later" });
    expect(v.line).toBe(`League 3 of 8 · ${LEAGUES[2].name}`);
  });

  it("names the first and the last league", () => {
    expect(ladderView(makeState()).line).toBe("League 1 of 8 · Park Bench");
    expect(ladderView(atLeague(7)).line).toBe("League 8 of 8 · World Championship");
  });

  it("in the Hall of Fame every league is done and the crown is reached", () => {
    const v = ladderView(atLeague(HALL_OF_FAME));
    expect(v.rungs.every((r) => r.status === "done")).toBe(true);
    expect(v.crown.status).toBe("current");
    expect(v.line).toBe("Hall of Fame · 8 of 8 won");
  });
});

describe("stageLeagueKey", () => {
  it("is the league number, or hall", () => {
    expect(stageLeagueKey(makeState())).toBe("0");
    expect(stageLeagueKey(atLeague(7))).toBe("7");
    expect(stageLeagueKey(atLeague(HALL_OF_FAME))).toBe("hall");
  });
});

describe("shownLeague", () => {
  it("is the state's league when no league change waits", () => {
    expect(shownLeague(atLeague(3))).toBe(3);
    expect(shownLeague({ ...atLeague(3), ceremonies: [{ id: 1, kind: "milestone", value: 1000 }] } as FactoryState)).toBe(3);
  });

  it("keeps the league before a change until its LEAGUE UP is done", () => {
    const s: FactoryState = { ...atLeague(3), ceremonies: [{ id: 1, kind: "leagueUp", league: 3 }] };
    expect(shownLeague(s)).toBe(2);
    expect(stageLeagueKey(s)).toBe("2");
    expect(ladderView(s).rungs[2].status).toBe("current");
    expect(ladderView(s).line).toBe(`League 3 of 8 · ${LEAGUES[2].name}`);
    expect(stageLeagueKey({ ...s, ceremonies: [] })).toBe("3");
  });

  it("the Hall of Fame waits for its LEAGUE UP too", () => {
    const s: FactoryState = { ...atLeague(HALL_OF_FAME), ceremonies: [{ id: 4, kind: "leagueUp", league: HALL_OF_FAME }] };
    expect(stageLeagueKey(s)).toBe("7");
    expect(ladderView(s).crown.status).toBe("later");
  });

  it("the ONE MILLION ceremony holds the World Championship until it is done", () => {
    const s: FactoryState = { ...atLeague(HALL_OF_FAME), ceremonies: [{ id: 4, kind: "million" }] };
    expect(stageLeagueKey(s)).toBe("7");
    expect(ladderView(s).rungs[7].status).toBe("current");
    expect(stageLeagueKey({ ...s, ceremonies: [] })).toBe("hall");
  });
});

describe("short effect labels", () => {
  it("every effect kind has a short label of at most 12 characters", () => {
    for (const kind of EFFECT_KINDS) {
      expect(EFFECTS[kind].short.length, kind).toBeGreaterThan(0);
      expect(EFFECTS[kind].short.length, kind).toBeLessThanOrEqual(SHORT_LABEL_MAX);
      for (const piece of PIECES) expect(shortEffectLabel(kind, piece).length, `${kind} ${piece}`).toBeLessThanOrEqual(SHORT_LABEL_MAX);
    }
    expect(shortEffectLabel("recruit", "pawn")).toBe("Pawns");
    expect(shortEffectLabel("recruit", "queen")).toBe("Queen");
    expect(shortEffectLabel("armySpeed", "bishop")).toBe("Bishop move");
    expect(shortEffectLabel("rematchTime")).toBe("Rematch");
  });
});

/** Every other node at its last level: the biggest numbers a line can show. */
function maxedBut(state: FactoryState, id: NodeId): FactoryState {
  const levels: Partial<Record<NodeId, number>> = {};
  for (const n of TREE) if (n.id !== id) levels[n.id] = n.levels.length;
  return withLevels(state, levels);
}

describe("upNextEffect", () => {
  it("is 'label now → next' with the short label", () => {
    const e = upNextEffect(makeState(), "chisel");
    expect(e.label).toBe("Hand");
    expect(e.text).toBe(`Hand ${e.now} → ${e.next}`);
  });

  it("drops the label when the line would pass 26 characters", () => {
    for (const n of TREE) {
      if (!n.effect) continue;
      const e = upNextEffect(atLeague(7), n.id);
      if (e.label === null) expect(`${shortEffectLabel(n.effect.kind, n.effect.piece)} ${e.text}`.length).toBeGreaterThan(UP_NEXT_EFFECT_MAX);
      else expect(e.text.startsWith(`${e.label} `)).toBe(true);
    }
  });

  it("no line of any node at any level passes the width budget", () => {
    const bases = [makeState(), atLeague(3), atLeague(7)];
    let lines = 0;
    for (const n of TREE) {
      if (!n.effect) continue;
      for (const base of [...bases, maxedBut(atLeague(7), n.id)]) {
        for (let level = 0; level <= n.levels.length; level++) {
          const e = upNextEffect(withLevels(base, { [n.id]: level }), n.id);
          expect(e.text.length, `${n.id} at ${level}: "${e.text}"`).toBeLessThanOrEqual(UP_NEXT_EFFECT_MAX);
          lines += 1;
        }
      }
    }
    expect(lines).toBeGreaterThan(700);
  });
});

describe("compactValue", () => {
  it("keeps small numbers and shortens big ones", () => {
    expect(compactValue(9_999)).toBe("9,999");
    expect(compactValue(113_406)).toBe("113.4K");
    expect(compactValue(1_234_567)).toBe("1.23M");
    expect(compactValue(4.5e9)).toBe("4.5B");
  });
});
