import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettings, type Toast } from "@/lib/game";
import { MAX_VISIBLE_TOASTS, TOAST_MS, Toasts } from "./Toasts";

vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));
import { playSfx } from "@/lib/sfx";

const toasts: Toast[] = [
  { id: 1, kind: "achievement", refId: "first-solve", text: "First Move", detail: "Solve your first exercise." },
  { id: 2, kind: "title", refId: "pete", text: "Title won: Club Rookie" },
];

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("Toasts", () => {
  it("renders toasts, plays their sounds once and dismisses each after 4 s", () => {
    const dispatch = vi.fn();
    const { rerender } = render(
      <Toasts toasts={toasts} settings={defaultSettings()} dispatch={dispatch} onVictory={vi.fn()} />,
    );
    expect(screen.getByText("First Move")).toBeInTheDocument();
    expect(screen.getByText("Title won: Club Rookie").closest("[data-kind]")).toHaveAttribute("data-kind", "title");
    expect(playSfx).toHaveBeenCalledWith("achievement", expect.anything());
    expect(playSfx).toHaveBeenCalledWith("title", expect.anything());
    rerender(<Toasts toasts={[...toasts]} settings={defaultSettings()} dispatch={dispatch} onVictory={vi.fn()} />);
    expect(playSfx).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(TOAST_MS - 1));
    expect(dispatch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(dispatch).toHaveBeenCalledWith({ type: "dismissToasts", ids: [1] });
    expect(dispatch).toHaveBeenCalledWith({ type: "dismissToasts", ids: [2] });
  });

  it("opens the victory modal instead of showing a victory toast", () => {
    const onVictory = vi.fn();
    const dispatch = vi.fn();
    const victory: Toast = { id: 9, kind: "victory", refId: "champion", text: "You are the World Champion!" };
    render(<Toasts toasts={[victory]} settings={defaultSettings()} dispatch={dispatch} onVictory={onVictory} />);
    expect(onVictory).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("You are the World Champion!")).toBeNull();
    act(() => vi.advanceTimersByTime(0));
    expect(dispatch).toHaveBeenCalledWith({ type: "dismissToasts", ids: [9] });
  });

  it("shows at most three toasts, newest at the bottom, and queues the rest", () => {
    const dispatch = vi.fn();
    const many: Toast[] = Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      kind: "achievement" as const,
      refId: `a${i + 1}`,
      text: `Achievement ${i + 1}`,
    }));
    const props = { settings: defaultSettings(), dispatch, onVictory: vi.fn() };
    const { container, rerender } = render(<Toasts toasts={many} {...props} />);
    const shown = () => Array.from(container.querySelectorAll("[data-kind]")).map((el) => el.textContent ?? "");
    expect(MAX_VISIBLE_TOASTS).toBe(3);
    expect(shown()).toHaveLength(3);
    expect(shown()[0]).toContain("Achievement 1");
    expect(shown()[2]).toContain("Achievement 3");
    expect(playSfx).toHaveBeenCalledTimes(3);

    // The first three expire together; the queued ones have no timer yet.
    act(() => vi.advanceTimersByTime(TOAST_MS));
    expect(dispatch.mock.calls.map((c) => c[0].ids[0])).toEqual([1, 2, 3]);

    // The reducer drops them: the next three appear and each gets its own 4 s.
    rerender(<Toasts toasts={many.slice(3)} {...props} />);
    expect(shown()[0]).toContain("Achievement 4");
    expect(shown()).toHaveLength(3);
    expect(playSfx).toHaveBeenCalledTimes(6);
    act(() => vi.advanceTimersByTime(TOAST_MS - 1));
    expect(dispatch).toHaveBeenCalledTimes(3);
    act(() => vi.advanceTimersByTime(1));
    expect(dispatch.mock.calls.map((c) => c[0].ids[0])).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
