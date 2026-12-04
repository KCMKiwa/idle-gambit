import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeDesktop, uninstallFakeDesktop } from "@/lib/desktop.fake";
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

afterEach(() => uninstallFakeDesktop());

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
    fireEvent.click(screen.getByRole("switch", { name: "CRT filter" }));
    expect(props.dispatch).toHaveBeenCalledWith({ type: "setSetting", key: "crt", value: false });
    fireEvent.change(screen.getByLabelText("Volume"), { target: { value: "30" } });
    expect(props.dispatch).toHaveBeenCalledWith({ type: "setSetting", key: "volume", value: 0.3 });
  });

  it("toggles the desktop window's fullscreen through the bridge and follows F11", async () => {
    const desktop = installFakeDesktop();
    const requestFullscreen = vi.fn(async () => {});
    document.documentElement.requestFullscreen = requestFullscreen;
    setup();
    const toggle = screen.getByRole("switch", { name: "Fullscreen" });
    expect(screen.getByRole("heading", { name: "Display" })).toBeInTheDocument();
    expect(screen.getByText("F11 or Alt+Enter")).toBeInTheDocument();
    await waitFor(() => expect(desktop.isFullscreen).toHaveBeenCalled());
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "false"));
    fireEvent.click(toggle);
    await waitFor(() => expect(desktop.setFullscreen).toHaveBeenCalledWith(true));
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(requestFullscreen).not.toHaveBeenCalled();
    // Changed from outside (F11 / Alt+Enter in the shell).
    act(() => desktop.emitFullscreen(false));
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("uses the Fullscreen API in a browser", async () => {
    const requestFullscreen = vi.fn(async () => {});
    document.documentElement.requestFullscreen = requestFullscreen;
    setup();
    expect(screen.queryByText("F11 or Alt+Enter")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Fullscreen" }));
    await waitFor(() => expect(requestFullscreen).toHaveBeenCalledTimes(1));
  });

  it("Replay tutorial restarts the tutorial and closes the settings", () => {
    const props = setup();
    fireEvent.click(screen.getByRole("button", { name: "Replay tutorial" }));
    expect(props.dispatch).toHaveBeenCalledWith({ type: "tutorialRestart" });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
