import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FactoryAction } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { FactorySettings } from "./FactorySettings";

function setup() {
  const dispatch = vi.fn<(a: FactoryAction) => void>();
  const onClose = vi.fn();
  const onReset = vi.fn();
  const onImport = vi.fn();
  const onReplayIntro = vi.fn();
  render(
    <FactorySettings state={makeState()} dispatch={dispatch} onClose={onClose} onImport={onImport} onReset={onReset} onReplayIntro={onReplayIntro} />,
  );
  return { dispatch, onClose, onReset, onImport, onReplayIntro };
}

describe("FactorySettings", () => {
  it("switches dispatch settings", () => {
    const { dispatch } = setup();
    fireEvent.click(screen.getByRole("switch", { name: "Mute" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "setSetting", key: "muted", value: true });
    fireEvent.click(screen.getByRole("switch", { name: "Reduced motion" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "setSetting", key: "reducedMotion", value: true });
    fireEvent.click(screen.getByRole("switch", { name: "CRT filter" }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "setSetting", key: "crt" }));
  });

  it("Replay tutorial restarts the coach and closes", () => {
    const { dispatch, onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Replay tutorial" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "tutorialRestart" });
    expect(onClose).toHaveBeenCalled();
  });

  it("Replay the intro asks the root to show it", () => {
    const { dispatch, onReplayIntro } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Replay the intro" }));
    expect(onReplayIntro).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("reset needs a second click", () => {
    const { onReset } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Reset game" }));
    expect(onReset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Reset game" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset game" }));
    fireEvent.click(screen.getByRole("button", { name: "Click again to erase everything" }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("a broken import string shows an error and imports nothing", () => {
    const { onImport } = setup();
    fireEvent.change(screen.getByLabelText("Save to import"), { target: { value: "not a save" } });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(onImport).not.toHaveBeenCalled();
  });
});
