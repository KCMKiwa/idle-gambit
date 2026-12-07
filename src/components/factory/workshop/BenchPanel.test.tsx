import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { benchView } from "@/lib/factory";
import { atLeague, makeState } from "@/lib/factory/testing";
import { BenchPanel, HOLD_DELAY_MS, REPEAT_MS } from "./BenchPanel";

function setup(state = makeState()) {
  const onCarve = vi.fn();
  const onSelect = vi.fn();
  render(<BenchPanel bench={benchView(state)} hitKey={0} finishedKey={0} finishedText="+1" onCarve={onCarve} onSelect={onSelect} />);
  return { onCarve, onSelect };
}

describe("BenchPanel", () => {
  afterEach(() => vi.useRealTimers());

  it("the workbench is the click target and anchors the coach", () => {
    const { onCarve } = setup();
    const bench = screen.getByRole("button", { name: /Carve a pawn/ });
    expect(bench).toHaveAttribute("data-factory-tutorial", "bench");
    fireEvent.pointerDown(bench, { button: 0 });
    fireEvent.pointerUp(bench);
    expect(onCarve).toHaveBeenCalledTimes(1);
    // A pointer click does not carve twice; Enter (detail 0) does carve.
    fireEvent.click(bench, { detail: 1 });
    expect(onCarve).toHaveBeenCalledTimes(1);
    fireEvent.click(bench, { detail: 0 });
    expect(onCarve).toHaveBeenCalledTimes(2);
  });

  it("holding repeats at most 8 times a second", () => {
    vi.useFakeTimers();
    const { onCarve } = setup();
    const bench = screen.getByRole("button", { name: /Carve a pawn/ });
    fireEvent.pointerDown(bench, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS + REPEAT_MS * 8);
    });
    expect(onCarve).toHaveBeenCalledTimes(9);
    fireEvent.pointerUp(bench);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onCarve).toHaveBeenCalledTimes(9);
    expect(REPEAT_MS).toBeGreaterThanOrEqual(125);
  });

  it("shows strokes and click power; locked pieces cannot be picked", () => {
    const { onSelect } = setup(atLeague(1));
    expect(screen.getByTestId("bench-strokes")).toHaveTextContent(/Strokes/);
    expect(screen.getByTestId("click-power")).toHaveTextContent("×");
    const knight = screen.getByRole("button", { name: /Knight/ , pressed: false });
    fireEvent.click(knight);
    expect(onSelect).toHaveBeenCalledWith("knight");
    expect(screen.getByRole("button", { name: /Bishop/ })).toBeDisabled();
  });
});
