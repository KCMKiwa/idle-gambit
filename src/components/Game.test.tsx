import { act, fireEvent, render, screen, waitForElementToBeRemoved, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDesktop, uninstallFakeDesktop } from "@/lib/desktop.fake";
import {
  RIVALS,
  SAVE_KEY,
  SAVE_VERSION,
  baseCheckmateRate,
  chapterStatus,
  runInsightForElo,
  serialize,
  sparringStatus,
  type GameState,
} from "@/lib/game";
import { makeState, setChapters, skipTutorial } from "@/components/testing";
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
// The other version 2 screens are tested by their own tasks; here they are small doubles that
// show the props Game passes, so the tests check the wiring (what is mounted, when, with what).
vi.mock("@/components/school/MasterClass", () => ({
  MasterClass: ({ paused }: { paused: boolean }) => (
    <section aria-label="Master Class">Master Class {paused ? "paused" : "running"}</section>
  ),
}));
vi.mock("@/components/play/PlayScreen", () => ({
  PlayScreen: ({ paused, now }: { paused: boolean; now: number }) => (
    <section aria-label="Play">
      Play {paused ? "paused" : "running"} {now > 0 ? "clock" : "no clock"}
    </section>
  ),
}));
vi.mock("@/components/play/RivalGame", () => ({
  RivalGame: ({ rivalId, onClose }: { rivalId: string; onClose: () => void }) => (
    <div role="dialog" aria-modal="true" aria-label="Rival game">
      Game {rivalId}
      <button onClick={onClose}>Close game</button>
    </div>
  ),
}));
vi.mock("@/components/intro/IntroOverlay", () => ({
  IntroOverlay: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog" aria-label="Intro">
      <button onClick={onClose}>Skip intro</button>
    </div>
  ),
}));
vi.mock("@/components/intro/TutorialCoach", () => ({
  TutorialCoach: ({ hidden, onOpenRoad }: { hidden: boolean; onOpenRoad: () => void }) => (
    <aside aria-label="Coach">
      Coach {hidden ? "hidden" : "shown"}
      <button onClick={onOpenRoad}>Coach: Road</button>
    </aside>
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

const titleScreen = () => screen.queryByRole("region", { name: "Title screen" });

const intro = () => screen.queryByRole("dialog", { name: "Intro" });

/** Leaves the title screen through its primary button (after the fade). */
async function leaveTitle(): Promise<void> {
  const title = titleScreen();
  expect(title).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^(Start|Continue)$/ }));
  await waitForElementToBeRemoved(title);
  // The removal can be observed before React has run the effects of that commit (the one that
  // tells the keyboard handler no overlay is open any more): flush them before the test goes on.
  await act(async () => {});
}

/**
 * Boots and leaves the title screen; a save that has not seen the intro gets it next, and this
 * helper skips it (the intro wiring has its own tests below).
 */
async function play(): Promise<HTMLElement> {
  const insight = await booted();
  await leaveTitle();
  if (intro()) {
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    await act(async () => {});
  }
  expect(intro()).toBeNull();
  return insight;
}

/** Stores `state` as the save (its clock set to now). */
function storeSave(state: GameState): void {
  state.lastSeen = Date.now();
  localStorage.setItem(SAVE_KEY, serialize(state));
}

/** The save as written on `pagehide`. */
function savedNow(): GameState {
  window.dispatchEvent(new Event("pagehide"));
  return JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}") as GameState;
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
    expect(await play()).toHaveTextContent("4,321");
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("Training pawn running");
    expect(screen.getByRole("region", { name: "Next goal" })).toHaveTextContent("Unlock The Rook");
  });

  it("starts fresh without a save, switches tabs by keyboard and toggles mute", async () => {
    render(<Game />);
    expect(await play()).toHaveTextContent("0");
    expect(screen.getByRole("tab", { name: "Academy" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "3" });
    expect(screen.getByRole("tab", { name: "Rivals" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "m" });
    expect(screen.getByRole("button", { name: "Unmute sound" })).toBeInTheDocument();
  });

  it("opens settings, pauses training and blocks shortcuts while a modal is open", async () => {
    render(<Game />);
    await play();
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
    // Ticks first (state commits when act ends), then the 15 s autosave. The counter is read
    // after the second step: a jump makes it roll up for a moment first.
    await act(async () => {
      vi.advanceTimersByTime(14_000);
    });
    expect(localStorage.getItem(SAVE_KEY)).toBe(serialize(saved));
    await act(async () => {
      vi.advanceTimersByTime(2_000);
    });
    const stored = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}");
    expect(stored.insight).toBeGreaterThan(0);
    expect(screen.getByTestId("insight-value")).not.toHaveTextContent(/^0$/);
  });

  it("does not save before the game has loaded", () => {
    render(<Game />);
    window.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe("Scenes: CRT, Blitz and the Golden Knight", () => {
  it("mounts the CRT filter unless it is switched off", async () => {
    const first = render(<Game />);
    await booted();
    expect(screen.getByTestId("crt-overlay")).toBeInTheDocument();
    first.unmount();
    localStorage.setItem(SAVE_KEY, serialize(makeState((s) => {
      s.settings.crt = false;
      s.lastSeen = Date.now();
    })));
    render(<Game />);
    await booted();
    expect(screen.queryByTestId("crt-overlay")).not.toBeInTheDocument();
  });

  it("shows the Blitz chip and the boosted rate while Blitz runs", async () => {
    const saved = makeState((s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.pawn.students = 10;
      s.stats.studentsHired = 10;
      s.achievements = ["first-student"];
      s.lastSeen = Date.now();
      s.blitzUntil = Date.now() + 20_000;
    });
    localStorage.setItem(SAVE_KEY, serialize(saved));
    render(<Game />);
    await play();
    expect(screen.getByTestId("blitz-chip")).toHaveTextContent("BLITZ ×7");
    // 10 pawn students: 2 /s × 2 (milestone) × 1.25 (mastery 1) × 1.01 (one achievement) = 5.05 /s, × 7.
    expect(screen.getByRole("banner")).toHaveTextContent("+35 /s");
  });

  it("sends a Golden Knight after 90 s of play, never on the title screen", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<Game />);
    await booted();
    await act(async () => {
      vi.advanceTimersByTime(120_000);
    });
    expect(screen.queryByRole("button", { name: "Golden Knight: click for a bonus" })).not.toBeInTheDocument();
    await leaveTitle();
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    await act(async () => {
      vi.advanceTimersByTime(90_500);
    });
    const knight = screen.getByRole("button", { name: "Golden Knight: click for a bonus" });
    fireEvent.click(knight);
    expect(screen.queryByRole("button", { name: "Golden Knight: click for a bonus" })).not.toBeInTheDocument();
    // The catch went through the reducer (whichever reward the 50/50 picked).
    window.dispatchEvent(new Event("pagehide"));
    const stored = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}");
    expect(stored.stats.goldenKnights).toBe(1);
    expect(stored.blitzUntil > 0 || stored.insight >= 10).toBe(true);
  });
});

describe("Title screen and pause menu", () => {
  const withProgress = () =>
    makeState((s) => {
      s.insight = 500;
      s.lessons.pawn.mastery = 5;
      s.lessons.pawn.students = 10;
      s.stats.studentsHired = 10;
      s.stats.timePlayedMs = 72 * 60_000;
      s.lastSeen = Date.now();
    });

  it("shows Start for a fresh save and Continue with the summary for a save with progress", async () => {
    const first = render(<Game />);
    await booted();
    expect(screen.getByRole("button", { name: "Start" })).toHaveFocus();
    expect(screen.queryByTestId("title-summary")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quit" })).not.toBeInTheDocument();
    first.unmount();

    localStorage.setItem(SAVE_KEY, serialize(withProgress()));
    render(<Game />);
    await booted();
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus();
    expect(screen.getByTestId("title-summary")).toHaveTextContent(/^Elo \d+ · .+ · 1h 12m played$/);
  });

  it("pauses training and keeps the shortcuts and Esc off while the title screen is up", async () => {
    render(<Game />);
    await booted();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("paused");
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "3" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Academy" })).toHaveAttribute("aria-selected", "true");
  });

  it("holds the offline report back until the title screen is gone", async () => {
    const saved = withProgress();
    saved.lastSeen = Date.now() - 2 * 3_600_000;
    localStorage.setItem(SAVE_KEY, serialize(saved));
    render(<Game />);
    await booted();
    expect(screen.queryByRole("dialog", { name: "While you were away" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("dialog", { name: "While you were away" })).toBeInTheDocument();
  });

  it("asks before New game erases the save, then stays on the title screen", async () => {
    localStorage.setItem(SAVE_KEY, serialize(withProgress()));
    render(<Game />);
    await booted();
    fireEvent.click(screen.getByRole("button", { name: "New game" }));
    expect(screen.getByRole("dialog", { name: "Start a new game?" })).toBeInTheDocument();
    expect(screen.getByTestId("insight-value")).toHaveTextContent("500");
    fireEvent.click(screen.getByRole("button", { name: "Erase and start over" }));
    expect(screen.getByTestId("insight-value")).toHaveTextContent(/^0$/);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    expect(titleScreen()).not.toBeNull();
    expect(screen.getByRole("button", { name: "Start" })).toHaveFocus();
  });

  it("opens settings and credits from the title screen and returns to it", async () => {
    render(<Game />);
    await booted();
    const credits = screen.getByRole("button", { name: "Credits" });
    credits.focus();
    fireEvent.click(credits);
    expect(screen.getByRole("dialog", { name: "Credits" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(titleScreen()).not.toBeNull();
    expect(screen.getByRole("button", { name: "Credits" })).toHaveFocus();
    fireEvent.click(within(titleScreen() as HTMLElement).getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
  });

  it("opens and closes the pause menu with Esc, pausing training meanwhile", async () => {
    render(<Game />);
    await play();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("running");
    fireEvent.keyDown(window, { key: "Escape" });
    const menu = screen.getByRole("dialog", { name: "Menu" });
    expect(screen.getByRole("button", { name: "Resume" })).toHaveFocus();
    expect(menu).not.toHaveTextContent("Quit to desktop");
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("paused");
    fireEvent.keyDown(window, { key: "2" });
    expect(screen.getByRole("tab", { name: "Academy" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Menu" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("running");

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("goes from the pause menu to credits and settings and back to the menu", async () => {
    render(<Game />);
    await play();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Credits" }));
    expect(screen.getByRole("dialog", { name: "Credits" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    const menu = screen.getByRole("dialog", { name: "Menu" });
    fireEvent.click(within(menu).getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
  });

  it("returns to the title screen from the pause menu", async () => {
    render(<Game />);
    await play();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Back to title" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(titleScreen()).not.toBeNull();
    expect(screen.getByRole("button", { name: "Start" })).toHaveFocus();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("paused");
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
    expect(JSON.parse(desktop.disk ?? "{}").version).toBe(SAVE_VERSION);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });

  it("keeps a corrupt disk save and starts fresh", async () => {
    const desktop = installFakeDesktop("{corrupt");
    render(<Game />);
    expect(await booted()).toHaveTextContent("0");
    expect(desktop.backupSave).toHaveBeenCalledWith("{corrupt");
    expect(desktop.unlockAchievements).not.toHaveBeenCalled();
  });

  it("offers Quit on the title screen and in the pause menu, saving first", async () => {
    const desktop = installFakeDesktop(null);
    render(<Game />);
    await booted();
    expect(screen.getByText(`v${desktop.version}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quit" }));
    expect(desktop.quit).toHaveBeenCalledTimes(1);
    expect(desktop.writeSaveSync).toHaveBeenCalled();

    await leaveTitle();
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    await act(async () => {});
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Quit to desktop" }));
    expect(desktop.quit).toHaveBeenCalledTimes(2);
  });
});
