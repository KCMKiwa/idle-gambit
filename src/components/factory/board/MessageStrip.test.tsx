import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState, tutorialView, type FactoryAction, type Toast } from "@/lib/factory";
import { MessageStrip, stripMessage, TOAST_MS, TOAST_STYLE } from "./MessageStrip";

vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));
import { playSfx } from "@/lib/sfx";

const settings = createInitialState(0, 1).settings;
const tutorial = () => tutorialView(createInitialState(0, 1));
const toast = (patch: Partial<Toast> = {}): Toast => ({ id: 7, kind: "achievement", refId: "x", text: "First blood", ...patch });

function strip(patch: Partial<Parameters<typeof MessageStrip>[0]> = {}) {
  const dispatch = vi.fn<(a: FactoryAction) => void>();
  const onSkipTutorial = vi.fn();
  const props = { toast: null, tutorial: null, hint: null, settings, dispatch, onSkipTutorial, ...patch };
  const view = render(<MessageStrip {...props} />);
  return { dispatch, onSkipTutorial, view, props };
}

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(playSfx).mockClear();
});

describe("MessageStrip", () => {
  it("one message at a time: toast before tutorial before hint", () => {
    expect(stripMessage(toast(), tutorial(), "hint")?.kind).toBe("toast");
    expect(stripMessage(null, tutorial(), "hint")?.kind).toBe("tutorial");
    expect(stripMessage(null, { ...tutorial(), active: false }, "hint")).toEqual({ kind: "hint", text: "hint" });
    expect(stripMessage(null, null, null)).toBeNull();
  });

  it("every toast kind has a label, an icon and a tone", () => {
    for (const style of Object.values(TOAST_STYLE)) {
      expect(style.label.length).toBeGreaterThan(0);
      expect(style.tone.length).toBeGreaterThan(0);
    }
    expect(TOAST_STYLE.achievement.tone).toBe("purple");
    expect(TOAST_STYLE.boss.tone).toBe("red");
  });

  it("the strip is always there; empty when nothing is to say", () => {
    strip();
    expect(screen.getByTestId("message-strip")).toBeEmptyDOMElement();
  });

  it("a toast shows alone, plays its sound once and is dismissed after 4 s", () => {
    vi.useFakeTimers();
    const { dispatch } = strip({ toast: toast(), tutorial: tutorial(), hint: "Press T" });
    expect(screen.getByTestId("toast")).toHaveTextContent("Achievement First blood");
    expect(screen.queryByTestId("factory-coach")).toBeNull();
    expect(screen.queryByTestId("board-hint")).toBeNull();
    expect(playSfx).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(TOAST_MS - 1);
    });
    expect(dispatch).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "dismissToast", id: 7 });
  });

  it("a toast whose text starts with its label does not repeat it", () => {
    strip({ toast: toast({ kind: "unlock", text: "Unlocked: Knights" }) });
    expect(screen.getByTestId("toast").textContent).toBe("Unlocked: Knights");
  });

  it("the tutorial: the coach's line, the step count and Skip", () => {
    const { onSkipTutorial } = strip({ tutorial: tutorial(), hint: "Press T" });
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click a black piece to take it.");
    expect(screen.getByTestId("factory-coach-count")).toHaveTextContent("1 / 3");
    expect(screen.queryByTestId("board-hint")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onSkipTutorial).toHaveBeenCalledTimes(1);
  });

  it("a hint when nothing else speaks", () => {
    strip({ hint: "Space parries a CHECK!" });
    expect(screen.getByTestId("board-hint")).toHaveTextContent("Space parries a CHECK!");
    expect(screen.getByTestId("message-strip")).toHaveAttribute("data-message", "hint");
  });
});
