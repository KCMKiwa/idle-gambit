import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { GameState } from "@/lib/game";
import { makeState } from "@/components/testing";
import { SettingsModal } from "./SettingsModal";

function setup(state = makeState()) {
  const props = {
    state,
    dispatch: vi.fn(),
    onClose: vi.fn(),
    onImport: vi.fn<(s: GameState) => void>(),
    onHardReset: vi.fn(),
  };
  render(<SettingsModal {...props} />);
  return props;
}

describe("SettingsModal", () => {
  it("exports a save that imports back to the same state", () => {
    const original = makeState((s) => {
      s.insight = 12345;
      s.titles = 2;
      s.lessons.rook.unlocked = true;
    });
    const props = setup(original);
    const exported = (screen.getByRole("textbox", { name: "Export string" }) as HTMLTextAreaElement).value;
    expect(exported.length).toBeGreaterThan(20);
    fireEvent.change(screen.getByRole("textbox", { name: "Save to import" }), { target: { value: exported } });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(props.onImport).toHaveBeenCalledTimes(1);
    const imported = props.onImport.mock.calls[0][0];
    expect(imported.insight).toBe(12345);
    expect(imported.titles).toBe(2);
    expect(imported.lessons.rook.unlocked).toBe(true);
  });

  it("shows a clear error for an invalid save", () => {
    const props = setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Save to import" }), { target: { value: "not a save" } });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByRole("alert")).toHaveTextContent("not a valid Idle Gambit save");
    expect(props.onImport).not.toHaveBeenCalled();
  });

  it("needs a second click for the hard reset", () => {
    const props = setup();
    fireEvent.click(screen.getByRole("button", { name: "Hard reset" }));
    expect(props.onHardReset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Click again to erase everything" }));
    expect(props.onHardReset).toHaveBeenCalledTimes(1);
  });

  it("changes settings through the reducer", () => {
    const props = setup();
    fireEvent.click(screen.getByRole("switch", { name: "Relaxed timers" }));
    expect(props.dispatch).toHaveBeenCalledWith({ type: "setSetting", key: "relaxedTimers", value: true });
    fireEvent.click(screen.getByRole("switch", { name: "Mute" }));
    expect(props.dispatch).toHaveBeenCalledWith({ type: "setSetting", key: "muted", value: true });
    fireEvent.change(screen.getByLabelText("Volume"), { target: { value: "30" } });
    expect(props.dispatch).toHaveBeenCalledWith({ type: "setSetting", key: "volume", value: 0.3 });
  });
});
