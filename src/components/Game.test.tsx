import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDesktop, uninstallFakeDesktop } from "@/lib/desktop.fake";
import { SAVE_KEY, serialize } from "@/lib/game";
import { makeState } from "@/components/testing";
import { Game } from "./Game";

vi.mock("@/components/training/TrainingPanel", () => ({
  TrainingPanel: ({ activeLesson, paused }: { activeLesson: string; paused: boolean }) => (
    <section aria-label="Training">
      Training {activeLesson} {paused ? "paused" : "running"}
    </section>
  ),
}));
vi.mock("@/components/training/MatchModal", () => ({
  MatchModal: ({ rivalId, onClose }: { rivalId: string; onClose: () => void }) => (
    <div role="dialog" aria-modal="true" aria-label="Rival match">
      Match {rivalId}
      <button onClick={onClose}>Close match</button>
    </div>
  ),
}));
vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  uninstallFakeDesktop();
});

/**
 * Waits for the asynchronous boot (the save is read before the game shows), then flushes the
 * effects that start the tick, autosave and save-on-close listeners.
 */
async function booted(): Promise<HTMLElement> {
  const insight = await screen.findByTestId("insight-value");
  await act(async () => {});
  return insight;
}

describe("Game", () => {
  it("loads the save from localStorage and shows its Insight", async () => {
    const saved = makeState((s) => {
      s.insight = 4321;
      s.lessons.pawn.mastery = 5;
      s.stats.studentsHired = 1;
      s.lastSeen = Date.now();
    });
    localStorage.setItem(SAVE_KEY, serialize(saved));
    render(<Game />);
    expect(await booted()).toHaveTextContent("4,321");
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("Training pawn running");
    expect(screen.getByRole("region", { name: "Next goal" })).toHaveTextContent("Unlock The Rook");
  });

  it("starts fresh without a save, switches tabs by keyboard and toggles mute", async () => {
    render(<Game />);
    expect(await booted()).toHaveTextContent("0");
    expect(screen.getByRole("tab", { name: "Academy" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "3" });
    expect(screen.getByRole("tab", { name: "Rivals" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "m" });
    expect(screen.getByRole("button", { name: "Unmute sound" })).toBeInTheDocument();
  });

  it("opens settings, pauses training and blocks shortcuts while a modal is open", async () => {
    render(<Game />);
    await booted();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("paused");
    fireEvent.keyDown(window, { key: "2" });
    expect(screen.getByRole("tab", { name: "Academy" })).toHaveAttribute("aria-selected", "true");
  });

  it("ticks and autosaves", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const saved = makeState((s) => {
      s.insight = 0;
      s.lessons.pawn.mastery = 5;
      s.lessons.pawn.students = 10;
      s.lastSeen = Date.now();
    });
    localStorage.setItem(SAVE_KEY, serialize(saved));
    render(<Game />);
    await booted();
    // Ticks first (state commits when act ends), then the 15 s autosave.
    await act(async () => {
      vi.advanceTimersByTime(14_000);
    });
    expect(screen.getByTestId("insight-value")).not.toHaveTextContent(/^0$/);
    await act(async () => {
      vi.advanceTimersByTime(2_000);
    });
    const stored = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}");
    expect(stored.insight).toBeGreaterThan(0);
  });

  it("does not save before the game has loaded", () => {
    render(<Game />);
    window.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe("Game in the desktop shell", () => {
  it("loads the disk save, sends achievements and saves synchronously on close", async () => {
    const saved = makeState((s) => {
      s.insight = 777;
      s.achievements = ["first-solve"];
      s.lastSeen = Date.now();
    });
    const desktop = installFakeDesktop(serialize(saved));
    render(<Game />);
    expect(await booted()).toHaveTextContent("777");
    expect(desktop.loadSave).toHaveBeenCalledTimes(1);
    expect(desktop.unlockAchievements).toHaveBeenCalledWith(["first-solve"]);

    window.dispatchEvent(new Event("beforeunload"));
    expect(desktop.writeSaveSync).toHaveBeenCalledTimes(1);
    expect(JSON.parse(desktop.disk ?? "{}").insight).toBe(777);
    window.dispatchEvent(new Event("pagehide"));
    expect(desktop.writeSaveSync).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });

  it("autosaves to disk", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const desktop = installFakeDesktop(null);
    render(<Game />);
    await booted();
    await act(async () => {
      vi.advanceTimersByTime(15_500);
    });
    expect(desktop.writeSave).toHaveBeenCalled();
    expect(JSON.parse(desktop.disk ?? "{}").version).toBe(1);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });

  it("keeps a corrupt disk save and starts fresh", async () => {
    const desktop = installFakeDesktop("{corrupt");
    render(<Game />);
    expect(await booted()).toHaveTextContent("0");
    expect(desktop.backupSave).toHaveBeenCalledWith("{corrupt");
    expect(desktop.unlockAchievements).not.toHaveBeenCalled();
  });
});
