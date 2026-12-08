import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BOSS_NAME, HALL_OF_FAME, reduce, squareOf, type FactoryAction, type FactoryState } from "@/lib/factory";
import { atLeague, makeState, withBlack, withLevels } from "@/lib/factory/testing";
import { BoardPlaceholder, squareLabel } from "./BoardPlaceholder";

function setup(state: FactoryState, opts: { paused?: boolean; at?: number } = {}) {
  const dispatch = vi.fn<(a: FactoryAction) => void>();
  const onStartSeason = vi.fn();
  const ui = (s: FactoryState) => (
    <BoardPlaceholder state={s} now={s.lastSeen} clock={() => opts.at ?? 1234} dispatch={dispatch} paused={opts.paused ?? false} onStartSeason={onStartSeason} />
  );
  const r = render(ui(state));
  return { dispatch, onStartSeason, rerender: (s: FactoryState) => r.rerender(ui(s)) };
}

const square = (name: string) => screen.getAllByTestId("board-square").find((b) => b.getAttribute("data-square") === name)!;

const position = () =>
  withBlack(withLevels(makeState({ gold: 12.5, mates: 3 }), { "recruit-pawn": 1 }), [
    ["king", squareOf("e8")],
    ["pawn", squareOf("d7"), 3],
  ]);

afterEach(() => vi.useRealTimers());

describe("BoardPlaceholder", () => {
  it("draws 64 squares with the piece letters, guard points, the gold and the checkmates", () => {
    setup(position());
    expect(screen.getAllByTestId("board-square")).toHaveLength(64);
    expect(squareLabel(squareOf("e8"))).toBe("e8");
    expect(square("e8")).toHaveTextContent("K");
    expect(square("e8")).toHaveAttribute("data-factory-tutorial", "king");
    expect(square("e8")).toHaveAccessibleName(/^e8: black king, guard 1 of 1, guarded$/);
    expect(square("d7")).toHaveTextContent("P3");
    expect(screen.getAllByTestId("board-square").filter((b) => b.getAttribute("data-tone") === "white")).toHaveLength(1);
    expect(square("a1")).toHaveAccessibleName("a1: empty");
    expect(screen.getByTestId("board-gold")).toHaveTextContent("Gold 12");
    expect(screen.getByTestId("board-mates")).toHaveTextContent("Checkmates 3");
    expect(screen.getByRole("grid", { name: "Board" })).toHaveAttribute("data-factory-tutorial", "board");
  });

  it("a press hits the square; with the button held every square entered is hit; Enter hits too", () => {
    const { dispatch } = setup(position(), { at: 777 });
    fireEvent.pointerDown(square("d7"), { button: 0, buttons: 1 });
    expect(dispatch).toHaveBeenLastCalledWith({ type: "hit", square: squareOf("d7"), now: 777 });
    fireEvent.pointerEnter(square("e8"), { buttons: 1 });
    expect(dispatch).toHaveBeenLastCalledWith({ type: "hit", square: squareOf("e8"), now: 777 });
    expect(dispatch).toHaveBeenCalledTimes(2);
    fireEvent.pointerUp(window);
    fireEvent.pointerEnter(square("d7"), { buttons: 0 });
    expect(dispatch).toHaveBeenCalledTimes(2);
    // A pointer click (detail 1) was already counted on pointerdown; keyboard activation is detail 0.
    fireEvent.click(square("d7"), { detail: 1 });
    expect(dispatch).toHaveBeenCalledTimes(2);
    fireEvent.click(square("d7"), { detail: 0 });
    expect(dispatch).toHaveBeenCalledTimes(3);
  });

  it("holding the button on a piece repeats the hit at the hold rate", () => {
    vi.useFakeTimers();
    const s = withLevels(position(), { touchMove: 1 });
    const { dispatch } = setup(s);
    fireEvent.pointerDown(square("d7"), { button: 0, buttons: 1 });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(dispatch.mock.calls.filter(([a]) => a.type === "hit").length).toBe(3);
    fireEvent.pointerUp(window);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(dispatch.mock.calls.filter(([a]) => a.type === "hit").length).toBe(3);
  });

  it("takes no input while paused", () => {
    const { dispatch } = setup(position(), { paused: true });
    fireEvent.pointerDown(square("d7"), { button: 0, buttons: 1 });
    fireEvent.click(square("d7"), { detail: 0 });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("the boss card: progress before the gate, CHALLENGE at it, the clock in the fight", () => {
    setup(makeState({ mates: 8 }));
    expect(screen.getByTestId("boss-card")).toHaveTextContent(BOSS_NAME.pete);
    expect(screen.getByTestId("boss-progress")).toHaveTextContent("8 / 10 checkmates");
    expect(screen.queryByTestId("boss-challenge")).toBeNull();
    const gate = makeState({ mates: 10 });
    const { dispatch, rerender } = setup(gate, { at: 50 });
    fireEvent.click(screen.getAllByTestId("boss-challenge")[0]);
    expect(dispatch).toHaveBeenCalledWith({ type: "challengeBoss", now: 50 });
    rerender(reduce(gate, { type: "challengeBoss", now: 0 }));
    expect(screen.getAllByTestId("boss-clock")[0]).toHaveTextContent(/^\d+ s left$/);
    expect(screen.getAllByTestId("board-phase")[0]).toHaveTextContent("Space parries a CHECK!");
  });

  it("the coaches as text: a quiet line before league 3, progress after", () => {
    const { rerender } = setup(atLeague(2));
    expect(screen.getByTestId("coach-boards")).toHaveTextContent(`Coaches join after you beat ${BOSS_NAME.bianca}`);
    const s = withLevels(atLeague(3), { coaches: 1 });
    rerender({ ...s, coaches: [{ progress: 0.5, wins: 2 }] });
    expect(screen.getByTestId("coach-boards")).toHaveTextContent("Coach 1: 50 % · 2 wins");
  });

  it("after a checkmate: the next game counts down", () => {
    const s = withBlack(makeState(), [["king", squareOf("e8")]]);
    const won = reduce(s, { type: "hit", square: squareOf("e8"), now: 0 });
    setup(won);
    expect(screen.getByTestId("board-phase")).toHaveTextContent(/^Checkmate! Next game in \d\.\d s$/);
  });

  it("the Hall of Fame: no boss, a new season", () => {
    const { onStartSeason } = setup(atLeague(HALL_OF_FAME));
    expect(screen.queryByTestId("boss-card")).toBeNull();
    fireEvent.click(screen.getByTestId("start-season"));
    expect(onStartSeason).toHaveBeenCalledTimes(1);
  });
});
