import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FactoryPauseMenu } from "./FactoryPauseMenu";

describe("FactoryPauseMenu", () => {
  it("is a dialog whose buttons call back; Quit only on the desktop", () => {
    const p = { onResume: vi.fn(), onSettings: vi.fn(), onCredits: vi.fn(), onBackToTitle: vi.fn(), onQuit: null };
    const { rerender } = render(<FactoryPauseMenu {...p} />);
    expect(screen.getByRole("dialog")).toHaveTextContent("The workshops keep working.");
    expect(screen.queryByRole("button", { name: /Quit/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Credits" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to title" }));
    expect(p.onResume).toHaveBeenCalled();
    expect(p.onSettings).toHaveBeenCalled();
    expect(p.onCredits).toHaveBeenCalled();
    expect(p.onBackToTitle).toHaveBeenCalled();
    const onQuit = vi.fn();
    rerender(<FactoryPauseMenu {...p} onQuit={onQuit} />);
    fireEvent.click(screen.getByRole("button", { name: /Quit/ }));
    expect(onQuit).toHaveBeenCalled();
  });
});
