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
  it("renders toasts without sounds (the ceremony layer plays them) and dismisses each after 4 s", () => {
    const dispatch = vi.fn();
    const { rerender } = render(
      <Toasts toasts={toasts} settings={defaultSettings()} dispatch={dispatch} onVictory={vi.fn()} />,
    );
    expect(screen.getByText("First Move")).toBeInTheDocument();
    expect(screen.getByText("Title won: Club Rookie").closest("[data-kind]")).toHaveAttribute("data-kind", "title");
    expect(screen.getByText("Title won: Club Rookie").closest("[data-kind]")).toHaveClass("ig-toast-in");
    rerender(<Toasts toasts={[...toasts]} settings={defaultSettings()} dispatch={dispatch} onVictory={vi.fn()} />);
    expect(playSfx).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(TOAST_MS - 1));
    expect(dispatch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(dispatch).toHaveBeenCalledWith({ type: "dismissToasts", ids: [1] });
    expect(dispatch).toHaveBeenCalledWith({ type: "dismissToasts", ids: [2] });
  });

  it("opens the victory modal instead of showing a victory toast", () => {
    const onVictory = vi.fn();
    const dispatch = vi.fn();
    const victory: Toast = { id: 9, kind: "victory", refId: "champion", text: "You are the Club Champion!" };
    render(<Toasts toasts={[victory]} settings={defaultSettings()} dispatch={dispatch} onVictory={onVictory} />);
    expect(onVictory).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("You are the Club Champion!")).toBeNull();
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

    // The first three expire together; the queued ones have no timer yet.
    act(() => vi.advanceTimersByTime(TOAST_MS));
    expect(dispatch.mock.calls.map((c) => c[0].ids[0])).toEqual([1, 2, 3]);

    // The reducer drops them: the next three appear and each gets its own 4 s.
    rerender(<Toasts toasts={many.slice(3)} {...props} />);
    expect(shown()[0]).toContain("Achievement 4");
    expect(shown()).toHaveLength(3);
    expect(playSfx).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(TOAST_MS - 1));
    expect(dispatch).toHaveBeenCalledTimes(3);
    act(() => vi.advanceTimersByTime(1));
    expect(dispatch.mock.calls.map((c) => c[0].ids[0])).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("shows checkmate milestones as mission toasts; the mission-complete one calls onMissionComplete instead", () => {
    const onMissionComplete = vi.fn();
    const dispatch = vi.fn();
    const mission: Toast[] = [
      { id: 5, kind: "mission", refId: "1000", text: "1,000 checkmates!", detail: "Student production +10 %." },
      { id: 6, kind: "mission", refId: "100000", text: "Mission complete: 100,000 checkmates!" },
    ];
    const { rerender } = render(
      <Toasts
        toasts={mission}
        settings={defaultSettings()}
        dispatch={dispatch}
        onVictory={vi.fn()}
        onMissionComplete={onMissionComplete}
      />,
    );
    expect(screen.getByText("1,000 checkmates!").closest("[data-kind]")).toHaveAttribute("data-kind", "mission");
    expect(screen.queryByText("Mission complete: 100,000 checkmates!")).toBeNull();
    expect(onMissionComplete).toHaveBeenCalledTimes(1);
    rerender(
      <Toasts
        toasts={[...mission]}
        settings={defaultSettings()}
        dispatch={dispatch}
        onVictory={vi.fn()}
        onMissionComplete={onMissionComplete}
      />,
    );
    expect(onMissionComplete).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(0));
    expect(dispatch).toHaveBeenCalledWith({ type: "dismissToasts", ids: [6] });
    expect(dispatch).not.toHaveBeenCalledWith({ type: "dismissToasts", ids: [5] });
  });

  it("sits in the window corner by default and at the centre stage's right edge with placement stage", () => {
    const { container, rerender } = render(
      <Toasts toasts={toasts} settings={defaultSettings()} dispatch={vi.fn()} onVictory={vi.fn()} />,
    );
    const stack = container.querySelector("[data-placement]");
    expect(stack).toHaveAttribute("data-placement", "corner");
    expect(stack).toHaveClass("lg:right-4");
    rerender(<Toasts toasts={toasts} settings={defaultSettings()} dispatch={vi.fn()} onVictory={vi.fn()} placement="stage" />);
    expect(stack).toHaveAttribute("data-placement", "stage");
    expect(stack).toHaveClass("lg:right-[492px]");
  });
});
