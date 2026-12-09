import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createInitialState, LEAGUES, reduce, squareOf, tutorialView, type FactoryAction, type FactoryState } from "@/lib/factory";
import { atLeague, makeState, withBlack, withLevels } from "@/lib/factory/testing";
import { emptyEvents } from "../root";
import { BoardScreen, type BoardScreenProps } from "./BoardScreen";

const sq = squareOf;

function screenFor(state: FactoryState, patch: Partial<BoardScreenProps> = {}) {
  const dispatch = vi.fn<(a: FactoryAction) => void>();
  const props: BoardScreenProps = {
    state,
    events: emptyEvents(),
    clock: () => 1234,
    dispatch,
    paused: false,
    onBuy: vi.fn(),
    onOpenTree: vi.fn(),
    treeBlocked: null,
    onStartSeason: vi.fn(),
    hint: null,
    ...patch,
  };
  const view = render(<BoardScreen {...props} />);
  return { dispatch, props, view };
}

function press(square: number) {
  const layer = screen.getByTestId("board-hit");
  const at = { clientX: (square % 8) * 72 + 36, clientY: (7 - Math.floor(square / 8)) * 72 + 36, button: 0, buttons: 1, pointerId: 1 };
  fireEvent.pointerDown(layer, at);
  fireEvent.pointerUp(layer, { ...at, buttons: 0 });
}

/** A late state: the full set, two coaches on the stage. */
function late(): FactoryState {
  const s = withLevels(atLeague(4), { "recruit-pawn": 8, "recruit-knight": 2, "recruit-bishop": 2, "recruit-rook": 2, "recruit-queen": 1, coaches: 2 });
  return { ...s, gold: 1e12, coaches: [{ progress: 0.3, wins: 2 }, { progress: 0.7, wins: 1 }] };
}

describe("BoardScreen", () => {
  it("three columns: the run (opponent, checkmates, power, gold, ladder), the board with its strip, the shop", () => {
    screenFor(late());
    const run = screen.getByTestId("run-column");
    expect(within(run).getByTestId("boss-card")).toHaveTextContent(/checkmates/);
    expect(within(run).getByTestId("mates-card")).toBeInTheDocument();
    expect(within(run).getByTestId("power-army")).toBeInTheDocument();
    expect(within(run).getByTestId("gold-card")).toBeInTheDocument();
    expect(within(run).getByTestId("league-ladder")).toBeInTheDocument();
    expect(screen.getByTestId("board-column")).toBeInTheDocument();
    expect(screen.getByTestId("message-strip")).toBeInTheDocument();
    const shop = screen.getByTestId("shop-column");
    expect(within(shop).getAllByTestId("upnext-row")).toHaveLength(4);
    expect(within(shop).getByTestId("roster-count")).toHaveTextContent("15 / 15");
    expect(within(within(shop).getByTestId("coach-boards")).getAllByRole("listitem")).toHaveLength(2);
  });

  it("each anchor sits on exactly one element", () => {
    screenFor(late());
    for (const sel of ["[data-gold-counter]", "[data-mates-counter]", "[data-boss-portrait]", "[data-ladder]", '[data-testid="board-hit"]']) {
      expect(document.querySelectorAll(sel), sel).toHaveLength(1);
    }
    expect([...document.querySelectorAll("[data-shop-row]")].map((e) => e.getAttribute("data-shop-row"))).toEqual(["0", "1", "2", "3"]);
    const slots = [...document.querySelectorAll("[data-set-slot]")].map((e) => e.getAttribute("data-set-slot"));
    expect(slots).toContain("pawn-1");
    expect(slots).toContain("queen-1");
    expect(new Set(slots).size).toBe(slots.length);
  });

  it("a hit on the board dispatches `hit` with the square and the game clock", () => {
    const s = withBlack(makeState(), [
      ["king", sq("e8")],
      ["pawn", sq("d7")],
    ]);
    const { dispatch } = screenFor(s);
    press(sq("d7"));
    expect(dispatch).toHaveBeenCalledWith({ type: "hit", square: sq("d7"), now: 1234 });
  });

  it("at the gate CHALLENGE dispatches `challengeBoss`; in the fight the card is the clock", () => {
    const gate = makeState({ mates: LEAGUES[0].gate });
    const { dispatch, view } = screenFor(gate);
    fireEvent.click(screen.getByTestId("boss-challenge"));
    expect(dispatch).toHaveBeenCalledWith({ type: "challengeBoss", now: 1234 });
    const fight = reduce(gate, { type: "challengeBoss", now: gate.lastSeen });
    expect(fight.boss.fight).not.toBeNull();
    view.rerender(<BoardScreen {...screenFor(fight).props} />);
    expect(screen.getAllByTestId("boss-card").some((c) => c.getAttribute("data-state") === "fight")).toBe(true);
    expect(screen.getAllByTestId("board-game").some((c) => c.textContent === "Boss fight")).toBe(true);
  });

  it("the tutorial speaks in the strip under the board, before any hint; the shop column stays whole", () => {
    const onSkipTutorial = vi.fn();
    screenFor(makeState(), { tutorial: tutorialView(createInitialState(0, 1)), hint: "Press T", onSkipTutorial });
    expect(within(screen.getByTestId("message-strip")).getByTestId("factory-coach-text")).toHaveTextContent("Click a black piece to take it.");
    expect(screen.queryByTestId("board-hint")).toBeNull();
    expect(screen.getByTestId("army-roster")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onSkipTutorial).toHaveBeenCalledTimes(1);
  });

  it("in a fight the boss speaks in a bubble over the board and the ladder steps aside", () => {
    const gate = makeState({ mates: LEAGUES[0].gate });
    const fight = reduce(gate, { type: "challengeBoss", now: gate.lastSeen });
    screenFor(fight);
    expect(screen.getByTestId("boss-line").textContent!.length).toBeGreaterThan(0);
    expect(screen.queryByTestId("league-ladder")).toBeNull();
    expect(document.querySelectorAll("[data-clock]")).toHaveLength(1);
  });

  it("the opponent card counts the checkmates of the league", () => {
    const s = atLeague(1, { mates: LEAGUES[1].start + 7.6 });
    screenFor(s);
    expect(screen.getByTestId("boss-progress")).toHaveTextContent(`${Math.floor(s.mates)} / ${LEAGUES[1].gate} checkmates`);
  });
});
