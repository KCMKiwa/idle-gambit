import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { benchView, type BenchView } from "@/lib/factory";
import { atLeague, makeState } from "@/lib/factory/testing";
import { BenchPanel, HOLD_DELAY_MS, holdInterval, type BenchPanelProps } from "./BenchPanel";

function setup(bench: BenchView = benchView(makeState()), patch: Partial<BenchPanelProps> = {}) {
  const onCarve = vi.fn();
  const onSelect = vi.fn();
  const props: BenchPanelProps = { bench, hitKey: 0, finishedKey: 0, finishedText: "+1", onCarve, onSelect, ...patch };
  const r = render(<BenchPanel {...props} />);
  const rerender = (p: Partial<BenchPanelProps>) => r.rerender(<BenchPanel {...props} {...p} />);
  return { onCarve, onSelect, rerender };
}

const benchButton = () => screen.getByRole("button", { name: /Carve a pawn/ });

describe("BenchPanel", () => {
  afterEach(() => vi.useRealTimers());

  it("the workbench is the click target and anchors the coach", () => {
    const { onCarve } = setup();
    const bench = benchButton();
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

  it("holding does nothing more until Steady Hands is bought", () => {
    vi.useFakeTimers();
    const bench = benchView(makeState());
    expect(bench.holdRate).toBe(0);
    const { onCarve } = setup(bench);
    fireEvent.pointerDown(benchButton(), { button: 0 });
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS + 2000);
    });
    expect(onCarve).toHaveBeenCalledTimes(1);
  });

  it("with a hold rate, holding repeats at that rate until release, leave, blur or pause", () => {
    vi.useFakeTimers();
    const bench = { ...benchView(makeState()), holdRate: 4 };
    const every = holdInterval(4);
    expect(every).toBe(250);
    const { onCarve, rerender } = setup(bench);
    expect(benchButton()).toHaveAttribute("data-hold", "true");
    fireEvent.pointerDown(benchButton(), { button: 0 });
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS + every * 4);
    });
    expect(onCarve).toHaveBeenCalledTimes(5);
    fireEvent.pointerUp(benchButton());
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onCarve).toHaveBeenCalledTimes(5);

    fireEvent.pointerDown(benchButton(), { button: 0 });
    fireEvent.pointerLeave(benchButton());
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onCarve).toHaveBeenCalledTimes(6);

    fireEvent.pointerDown(benchButton(), { button: 0 });
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS + every);
    });
    expect(onCarve).toHaveBeenCalledTimes(8);
    act(() => {
      window.dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(1000);
    });
    expect(onCarve).toHaveBeenCalledTimes(8);

    fireEvent.pointerDown(benchButton(), { button: 0 });
    rerender({ paused: true });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onCarve).toHaveBeenCalledTimes(9);
  });

  it("shows the Apprentice with his strokes per second once he works", () => {
    setup(benchView(makeState()));
    expect(screen.queryByTestId("apprentice")).toBeNull();
    document.body.innerHTML = "";
    setup({ ...benchView(makeState()), apprenticeRate: 1.5 });
    expect(screen.getByTestId("apprentice")).toHaveTextContent("Apprentice +1.5/s");
  });

  it("sparks on a Perfect Cut and burns on fire", () => {
    const { rerender } = setup();
    expect(screen.queryByTestId("perfect-cut")).toBeNull();
    expect(screen.queryByTestId("on-fire")).toBeNull();
    rerender({ perfectCutKey: 1, perfectCutText: "+3", onFire: true });
    expect(screen.getByTestId("perfect-cut")).toHaveTextContent("+3");
    expect(screen.getByTestId("on-fire")).toHaveAttribute("data-variant", "bench");
  });

  it("shows fractional strokes (the Apprentice) and click power rounded", () => {
    const view = benchView(atLeague(1));
    setup({ ...view, strokes: 0.6930000000000001, strokesPerClick: 3.3000000000000003 });
    expect(screen.getByTestId("bench-strokes")).toHaveTextContent(`Strokes 0 / ${view.value}`);
    expect(screen.getByTestId("click-power")).toHaveTextContent("×3.3");
  });

  it("shows strokes and click power; locked pieces cannot be picked", () => {
    const { onSelect } = setup(benchView(atLeague(1)));
    expect(screen.getByTestId("bench-strokes")).toHaveTextContent(/Strokes/);
    expect(screen.getByTestId("click-power")).toHaveTextContent("×");
    const knight = screen.getByRole("button", { name: /Knight/, pressed: false });
    fireEvent.click(knight);
    expect(onSelect).toHaveBeenCalledWith("knight");
    expect(screen.getByRole("button", { name: /Bishop/ })).toBeDisabled();
  });
});
