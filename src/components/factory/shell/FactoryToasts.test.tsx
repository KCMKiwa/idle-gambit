import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FactoryAction, Toast } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { FactoryToasts, MAX_VISIBLE_TOASTS, TOAST_MS } from "./FactoryToasts";

const settings = { ...makeState().settings, muted: true };
const toast = (id: number, kind: Toast["kind"] = "achievement"): Toast => ({ id, kind, refId: "x", text: `Toast ${id}` });

describe("FactoryToasts", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows at most three, oldest first, and dismisses each after 4 s", () => {
    const dispatch = vi.fn<(a: FactoryAction) => void>();
    render(<FactoryToasts toasts={[toast(4), toast(1, "unlock"), toast(2, "incident"), toast(3, "boss")]} settings={settings} dispatch={dispatch} />);
    expect(MAX_VISIBLE_TOASTS).toBe(3);
    expect(screen.getByText("Toast 1")).toBeInTheDocument();
    expect(screen.getByText("Toast 3")).toBeInTheDocument();
    expect(screen.queryByText("Toast 4")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(TOAST_MS);
    });
    expect(dispatch.mock.calls.map((c) => c[0])).toEqual([
      { type: "dismissToast", id: 1 },
      { type: "dismissToast", id: 2 },
      { type: "dismissToast", id: 3 },
    ]);
  });
});
