import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reduce, toastView, type FactoryAction, type FactoryState, type Toast } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { FactoryToasts, TOAST_MS } from "./FactoryToasts";

const settings = { ...makeState().settings, muted: true };
const toast = (id: number, kind: Toast["kind"] = "achievement"): Toast => ({ id, kind, refId: "x", text: `Toast ${id}` });

describe("FactoryToasts", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows one toast at a time, oldest first, each for 4 s", () => {
    let state: FactoryState = makeState({ toasts: [toast(1, "unlock"), toast(2, "incident"), toast(3, "boss")] });
    const dispatch = vi.fn((a: FactoryAction) => {
      state = reduce(state, a);
    });
    const { rerender } = render(<FactoryToasts toast={toastView(state)} settings={settings} dispatch={dispatch} />);
    expect(screen.getByText("Toast 1")).toBeInTheDocument();
    expect(screen.queryByText("Toast 2")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(TOAST_MS - 1);
    });
    expect(dispatch).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "dismissToast", id: 1 });
    rerender(<FactoryToasts toast={toastView(state)} settings={settings} dispatch={dispatch} />);
    expect(screen.queryByText("Toast 1")).toBeNull();
    expect(screen.getByText("Toast 2")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(TOAST_MS);
    });
    expect(dispatch).toHaveBeenLastCalledWith({ type: "dismissToast", id: 2 });
  });

  it("shows nothing without a toast", () => {
    const { container } = render(<FactoryToasts toast={null} settings={settings} dispatch={() => {}} />);
    expect(container.textContent).toBe("");
  });

  it("sits in its own place over the top bar (not over the coach strip): label, text and detail in one paragraph", () => {
    render(<FactoryToasts toast={{ id: 5, kind: "tip", refId: "tempo", text: "Tempo", detail: "Keep hitting." }} settings={settings} dispatch={() => {}} />);
    expect(screen.getByTestId("toasts")).toHaveClass("ig-bs-toasts");
    expect(screen.getByTestId("toast")).toHaveTextContent("Tip Tempo · Keep hitting.");
  });
});
