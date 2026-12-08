import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LEAGUES, reduce, squareOf, type FactoryAction, type FactoryState } from "@/lib/factory";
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
  it("renders the board, the boss card, Up next, the army roster and the coach boards from a prepared state", () => {
    screenFor(late());
    expect(screen.getByTestId("board-column")).toBeInTheDocument();
    expect(screen.getByTestId("boss-card")).toHaveTextContent(/checkmates/);
    expect(screen.getAllByTestId("upnext-row")).toHaveLength(3);
    expect(screen.getByTestId("roster-count")).toHaveTextContent("15 / 15");
    expect(within(screen.getByTestId("coach-boards")).getAllByRole("listitem")).toHaveLength(2);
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

  it("the tutorial bubble takes the bottom of the column: no roster, no quiet coach line", () => {
    screenFor(makeState(), { tutorial: true });
    expect(screen.queryByTestId("army-roster")).toBeNull();
    expect(screen.queryByTestId("coach-quiet")).toBeNull();
  });

  it("the boss card counter and the top-bar counter come from the same checkmates", () => {
    const s = atLeague(1, { mates: LEAGUES[1].start + 7.6 });
    screenFor(s);
    expect(screen.getByTestId("boss-progress")).toHaveTextContent(`${Math.floor(s.mates)} / ${LEAGUES[1].gate} checkmates`);
  });
});
