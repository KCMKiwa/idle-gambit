import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettings, type Toast } from "@/lib/game";
import { TOAST_MS, Toasts } from "./Toasts";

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
});
