import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FactoryTitleScreen, type FactoryTitleScreenProps } from "./FactoryTitleScreen";

function props(patch: Partial<FactoryTitleScreenProps> = {}): FactoryTitleScreenProps {
  return {
    progress: null,
    legacy: false,
    version: null,
    covered: false,
    reducedMotion: true,
    onContinue: vi.fn(),
    onNewGame: vi.fn(),
    onSettings: vi.fn(),
    onCredits: vi.fn(),
    onQuit: null,
    ...patch,
  };
}

describe("FactoryTitleScreen", () => {
  it("a fresh game offers New game, Settings and Credits; New game starts it", () => {
    const p = props();
    render(<FactoryTitleScreen {...p} />);
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Quit" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "New game" }));
    expect(p.onContinue).toHaveBeenCalledTimes(1);
    expect(p.onNewGame).not.toHaveBeenCalled();
  });

  it("with progress shows the summary, Continue, and asks before a new game", () => {
    const p = props({ progress: { mates: "1,234", leagueName: "Local Club", played: "1h 2m" } });
    render(<FactoryTitleScreen {...p} />);
    expect(screen.getByTestId("title-summary")).toHaveTextContent("1,234 checkmates · Local Club · 1h 2m played");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(p.onContinue).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "New game" }));
    expect(p.onNewGame).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("says checkmate in the singular for one", () => {
    render(<FactoryTitleScreen {...props({ progress: { mates: "1", leagueName: "Park Bench", played: "6s" } })} />);
    expect(screen.getByTestId("title-summary")).toHaveTextContent("1 checkmate · Park Bench · 6s played");
  });

  it("names the kept backup of an old save", () => {
    render(<FactoryTitleScreen {...props({ legacy: true })} />);
    expect(screen.getByTestId("title-legacy")).toHaveTextContent("Version 4 is a new game. Your old save is kept as a backup.");
  });

  it("settings, credits and (on the desktop) quit call back", () => {
    const p = props({ onQuit: vi.fn() });
    render(<FactoryTitleScreen {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Credits" }));
    fireEvent.click(screen.getByRole("button", { name: "Quit" }));
    expect(p.onSettings).toHaveBeenCalled();
    expect(p.onCredits).toHaveBeenCalled();
    expect(p.onQuit).toHaveBeenCalled();
  });
});
