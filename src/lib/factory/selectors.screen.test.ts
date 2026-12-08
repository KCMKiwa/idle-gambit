// Selectors added for the main screen (task 26): the top-bar counter, upgrade effects, tab dots
// and the ladder ranges.
import { describe, expect, it } from "vitest";
import { MILLION } from "./constants";
import { counterView, recordsView, sideTabAlerts, upgradeEffect } from "./selectors";
import { atLeague, makeState, stockOf } from "./testing";
import { defaultBoard } from "./state";

describe("counterView", () => {
  it("counts whole checkmates towards the million", () => {
    const v = counterView(makeState({ mates: 12_345.7 }));
    expect(v.mates).toBe(12_345);
    expect(v.target).toBe(MILLION);
    expect(v.fraction).toBeCloseTo(12_345 / MILLION);
  });

  it("caps the bar at 1 in the Hall of Fame and pays nothing at the gate", () => {
    expect(counterView(atLeague(8, { mates: 2 * MILLION })).fraction).toBe(1);
    const gate = makeState({ mates: 10, workshops: { pawn: 5, knight: 0, bishop: 0, rook: 0, queen: 0 } });
    expect(counterView(gate).rate).toBeGreaterThan(0);
    expect(counterView(gate).goldRate).toBe(0);
  });
});

describe("upgradeEffect", () => {
  it("explains Tables in plain words", () => {
    expect(upgradeEffect(makeState(), "tables")).toEqual({ label: "Checkmates per attack", now: "1", next: "2" });
    const s = makeState();
    expect(upgradeEffect({ ...s, upgrades: { ...s.upgrades, tables: 3 } }, "tables")).toEqual({
      label: "Checkmates per attack",
      now: "5",
      next: "8",
    });
  });

  it("formats times, percentages, prize money and tools", () => {
    const s = makeState();
    expect(upgradeEffect(s, "clocks")).toEqual({ label: "Attack time", now: "4 s", next: "3.2 s" });
    expect(upgradeEffect(s, "chisel")).toEqual({ label: "Strokes per click", now: "1", next: "2" });
    expect(upgradeEffect(s, "queue").next).toBe("3");
    expect(upgradeEffect(s, "coachTraining")).toEqual({ label: "Coached attack time", now: "100 %", next: "80 %" });
    expect(upgradeEffect(s, "nightShift")).toEqual({ label: "Production while away", now: "50 %", next: "60 %" });
    expect(upgradeEffect(atLeague(1), "prize")).toEqual({ label: "Prize per checkmate", now: "4 gold", next: "5.6 gold" });
    expect(upgradeEffect(s, "tools-pawn")).toEqual({ label: "Pawn Carver output", now: "×1", next: "×2" });
  });

  it("has no next value when maxed", () => {
    const s = makeState();
    const maxed = { ...s, upgrades: { ...s.upgrades, queue: 5 } };
    expect(upgradeEffect(maxed, "queue")).toEqual({ label: "Queued attacks per board", now: "8", next: null });
  });
});

describe("sideTabAlerts", () => {
  it("lights Upgrades when one is affordable", () => {
    expect(sideTabAlerts(atLeague(1)).upgrades).toBe(false);
    expect(sideTabAlerts(atLeague(1, { gold: 1e6 })).upgrades).toBe(true);
  });

  it("lights Coaches only once they are unlocked and one can be hired", () => {
    expect(sideTabAlerts(atLeague(2, { gold: 1e12 })).coaches).toBe(false);
    expect(sideTabAlerts(atLeague(3, { gold: 0 })).coaches).toBe(false);
    expect(sideTabAlerts(atLeague(3, { gold: 1e12 })).coaches).toBe(true);
    const allCoached = atLeague(3, { gold: 1_000, stock: stockOf({}) });
    allCoached.boards = allCoached.boards.map(() => ({ ...defaultBoard(), coach: true }));
    expect(sideTabAlerts(allCoached).coaches).toBe(false);
  });
});

describe("recordsView ladder", () => {
  it("gives each league its checkmate range", () => {
    const ladder = recordsView(makeState()).ladder;
    expect(ladder[0]).toMatchObject({ start: 0, gate: 10 });
    expect(ladder[1]).toMatchObject({ start: 10, gate: 100 });
    expect(ladder[7]).toMatchObject({ start: 400_000, gate: 1_000_000 });
  });
});
