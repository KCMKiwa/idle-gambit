import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardHitLayer } from "./BoardHitLayer";
import { squareAtPoint } from "./layout";

// jsdom has no layout: the layer measures 0 × 0 at 0, 0 and falls back to the 576 px board.
const point = (square: number) => ({ clientX: (square % 8) * 72 + 36, clientY: (7 - Math.floor(square / 8)) * 72 + 36 });

function setup(patch: Partial<Parameters<typeof BoardHitLayer>[0]> = {}) {
  const onHit = vi.fn();
  const props = { paused: false, holdRate: 0, targets: new Set([12, 13, 20]), onHit, ...patch };
  const view = render(<BoardHitLayer {...props} />);
  return { onHit, layer: screen.getByTestId("board-hit"), view, props };
}

describe("BoardHitLayer", () => {
  afterEach(() => vi.useRealTimers());

  it("maps points to squares with a1 at the bottom left", () => {
    expect(squareAtPoint(10, 570)).toBe(0);
    expect(squareAtPoint(570, 10)).toBe(63);
    expect(squareAtPoint(-1, 10)).toBeNull();
    expect(squareAtPoint(10, 576)).toBeNull();
  });

  it("a press hits the square under the pointer, even an empty one", () => {
    const { onHit, layer } = setup();
    fireEvent.pointerDown(layer, { ...point(12), button: 0, buttons: 1 });
    fireEvent.pointerUp(layer, point(12));
    fireEvent.pointerDown(layer, { ...point(40), button: 0, buttons: 1 });
    expect(onHit.mock.calls).toEqual([[12], [40]]);
  });

  it("a held sweep hits each target square it enters, once per entry", () => {
    const { onHit, layer } = setup();
    fireEvent.pointerDown(layer, { ...point(4), button: 0, buttons: 1 });
    expect(layer).toHaveAttribute("data-held", "true");
    fireEvent.pointerMove(layer, point(12));
    fireEvent.pointerMove(layer, { clientX: point(12).clientX + 5, clientY: point(12).clientY });
    fireEvent.pointerMove(layer, point(13));
    fireEvent.pointerMove(layer, point(5)); // empty: no hit
    fireEvent.pointerMove(layer, point(13));
    expect(onHit.mock.calls).toEqual([[4], [12], [13], [13]]);
    // Released: moving no longer hits.
    fireEvent.pointerUp(layer, point(13));
    fireEvent.pointerMove(layer, point(20));
    expect(onHit).toHaveBeenCalledTimes(4);
    expect(layer).not.toHaveAttribute("data-held");
  });

  it("resting with the button held repeats at the hold rate; release stops it", () => {
    vi.useFakeTimers();
    const { onHit, layer } = setup({ holdRate: 4 });
    fireEvent.pointerDown(layer, { ...point(12), button: 0, buttons: 1 });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onHit).toHaveBeenCalledTimes(5); // the press and 4 repeats
    fireEvent.pointerUp(layer, point(12));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onHit).toHaveBeenCalledTimes(5);
  });

  it("no repeat over an empty square, and a window blur ends the hold", () => {
    vi.useFakeTimers();
    const { onHit, layer } = setup({ holdRate: 4 });
    fireEvent.pointerDown(layer, { ...point(40), button: 0, buttons: 1 });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onHit).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(layer, point(12));
    expect(onHit).toHaveBeenCalledTimes(2);
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onHit).toHaveBeenCalledTimes(2);
    expect(layer).not.toHaveAttribute("data-held");
  });

  it("takes no hits while paused, and pausing stops a held repeat", () => {
    vi.useFakeTimers();
    const { onHit, layer, view, props } = setup({ holdRate: 4 });
    fireEvent.pointerDown(layer, { ...point(12), button: 0, buttons: 1 });
    expect(onHit).toHaveBeenCalledTimes(1);
    view.rerender(<BoardHitLayer {...props} paused />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.pointerDown(layer, { ...point(13), button: 0, buttons: 1 });
    expect(onHit).toHaveBeenCalledTimes(1);
  });

  it("ignores the right mouse button", () => {
    const { onHit, layer } = setup();
    fireEvent.pointerDown(layer, { ...point(12), button: 2, buttons: 2, pointerType: "mouse" });
    expect(onHit).not.toHaveBeenCalled();
  });
});
