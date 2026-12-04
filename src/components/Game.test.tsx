import { act, fireEvent, render, screen, waitForElementToBeRemoved, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDesktop, uninstallFakeDesktop } from "@/lib/desktop.fake";
import {
  ACHIEVEMENT_IDS,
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
  TrainingPanel: ({ activeLesson, paused, background }: { activeLesson: string; paused: boolean; background?: boolean }) => (
    <section aria-label="Training" data-background={background ? "true" : "false"}>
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
  IntroOverlay: ({ onClose, dispatch }: { onClose: () => void; dispatch: (a: { type: "introCheckmate" }) => void }) => (
    <div role="dialog" aria-label="Intro">
      <button onClick={() => dispatch({ type: "introCheckmate" })}>Intro mate</button>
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

describe("Version 2: intro, tutorial, modes, Road, rival games, endings", () => {
  /** A save past the tutorial (no intro, no bubbles). */
  const seen = (edit: (s: GameState) => void = () => {}) =>
    makeState((s) => {
      skipTutorial(s);
      edit(s);
    });

  /** Title 5 with everything The Castellan (a full-game rival) asks for. */
  const castellanReady = () =>
    seen((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      for (const l of Object.values(s.lessons)) {
        l.unlocked = true;
        l.mastery = 5;
      }
      setChapters(s, 30);
      s.runInsight = runInsightForElo(RIVALS[5].elo);
    });

  it("shows the intro after the title screen on a fresh save; it pauses the game and hides the coach", async () => {
    render(<Game />);
    await booted();
    expect(intro()).toBeNull();
    expect(screen.getByRole("complementary", { name: "Coach" })).toHaveTextContent("Coach hidden");
    await leaveTitle();
    expect(intro()).not.toBeNull();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("paused");
    expect(screen.getByRole("complementary", { name: "Coach" })).toHaveTextContent("Coach hidden");
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    expect(intro()).toBeNull();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("running");
    expect(screen.getByRole("complementary", { name: "Coach" })).toHaveTextContent("Coach shown");
    expect(savedNow().tutorial.introSeen).toBe(true);
  });

  it("holds toasts and ceremonies while the intro is open and plays them when it closes", async () => {
    render(<Game />);
    await booted();
    await leaveTitle();
    fireEvent.click(screen.getByRole("button", { name: "Intro mate" }));
    await act(async () => {});
    expect(screen.queryByText("Your first checkmate!")).toBeNull();
    expect(screen.queryByTestId("ceremony")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    await act(async () => {});
    expect(document.querySelector('[data-kind="mission"]')).toHaveTextContent("Your first checkmate!");
    expect(screen.getByTestId("ceremony").querySelector('[data-ceremony="mission"]')).not.toBeNull();
    // The tutorial is running: toasts sit at the centre stage, off the side panel's buttons.
    expect(document.querySelector("[data-placement]")).toHaveAttribute("data-placement", "stage");
  });

  it("does not show the intro to a save that has seen it", async () => {
    storeSave(seen());
    render(<Game />);
    await booted();
    await leaveTitle();
    expect(intro()).toBeNull();
    expect(screen.getByRole("complementary", { name: "Coach" })).toHaveTextContent("Coach shown");
    expect(document.querySelector("[data-placement]")).toHaveAttribute("data-placement", "corner");
  });

  it("opens the intro again from How to play on the title screen and in the pause menu", async () => {
    storeSave(seen());
    render(<Game />);
    await booted();
    fireEvent.click(screen.getByRole("button", { name: "How to play" }));
    expect(intro()).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    expect(intro()).toBeNull();
    expect(titleScreen()).not.toBeNull();
    await leaveTitle();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Menu" })).getByRole("button", { name: "How to play" }));
    expect(screen.queryByRole("dialog", { name: "Menu" })).toBeNull();
    expect(intro()).not.toBeNull();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("paused");
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("running");
  });

  it("keeps Master Class and Play locked with a line saying what opens them", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fresh = seen();
    storeSave(fresh);
    render(<Game />);
    await play();
    const group = screen.getByRole("group", { name: "Centre stage" });
    expect(within(group).getByRole("button", { name: "Lessons" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: /Master Class/ }));
    expect(screen.getByTestId("mode-lock-line")).toHaveTextContent(chapterStatus(fresh, "safety").requirement);
    expect(screen.getByRole("region", { name: "Training" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "F3" });
    expect(screen.getByTestId("mode-lock-line")).toHaveTextContent(sparringStatus(fresh).missing.join(" · "));
    expect(screen.queryByRole("region", { name: "Play" })).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(4_100);
    });
    expect(screen.queryByTestId("mode-lock-line")).toBeNull();
  });

  it("switches the centre stage with the switch and F1–F3 once the modes are open", async () => {
    storeSave(
      seen((s) => {
        s.titles = 5;
        s.bestTitle = 5;
        s.lessons.special.unlocked = true;
        s.lessons.special.mastery = 5;
      }),
    );
    render(<Game />);
    await play();
    fireEvent.click(screen.getByRole("button", { name: /^Master Class/ }));
    expect(screen.getByRole("region", { name: "Master Class" })).toHaveTextContent("Master Class running");
    expect(screen.queryByRole("region", { name: "Training" })).toBeNull();
    // The lessons stay mounted behind the other modes, hidden and in the background (the
    // Analysis Engine keeps solving there).
    const training = () => screen.getByRole("region", { name: "Training", hidden: true });
    expect(training()).toHaveAttribute("data-background", "true");
    expect(training().closest("[data-stage='lessons']")).toHaveAttribute("hidden");
    fireEvent.keyDown(window, { key: "F3" });
    expect(screen.getByRole("region", { name: "Play" })).toHaveTextContent("Play running clock");
    expect(training()).toHaveAttribute("data-background", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("region", { name: "Play" })).toHaveTextContent("Play paused");
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "F1" });
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("running");
    expect(training()).toHaveAttribute("data-background", "false");
    expect(training().closest("[data-stage='lessons']")).not.toHaveAttribute("hidden");
    // The keys do nothing while an overlay is open.
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "F2" });
    expect(screen.queryByRole("region", { name: "Master Class" })).toBeNull();
  });

  it("opens the Road with R, the goal banner, the top bar and the coach", async () => {
    storeSave(seen());
    render(<Game />);
    await play();
    const road = () => screen.queryByRole("dialog", { name: "Road to 1000" });
    fireEvent.keyDown(window, { key: "r" });
    expect(road()).not.toBeNull();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("paused");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(road()).toBeNull();
    fireEvent.click(within(screen.getByRole("region", { name: "Next goal" })).getByRole("button", { name: /Road to 1000/ }));
    expect(road()).not.toBeNull();
    fireEvent.click(within(road() as HTMLElement).getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: /^Checkmates 0 of 100,000/ }));
    expect(road()).not.toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByTitle("Elo: open the Road to 1000 (R)"));
    expect(road()).not.toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Coach: Road" }));
    expect(road()).not.toBeNull();
  });

  it("Road Go buttons close it and jump: lesson → Lessons, locked lesson or Elo → Academy, chapter → Master Class", async () => {
    storeSave(
      seen((s) => {
        s.lessons.pawn.mastery = 5;
      }),
    );
    const first = render(<Game />);
    await play();
    fireEvent.keyDown(window, { key: "3" });
    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Go: The Rook: mastery 1" }));
    expect(screen.queryByRole("dialog", { name: "Road to 1000" })).toBeNull();
    // The Rook is still locked: the Academy tab, where it is unlocked.
    expect(screen.getByRole("tab", { name: "Academy" })).toHaveAttribute("aria-selected", "true");
    first.unmount();

    storeSave(
      seen((s) => {
        s.lessons.pawn.mastery = 5;
        s.lessons.rook.unlocked = true;
      }),
    );
    const second = render(<Game />);
    await play();
    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Go: The Rook: mastery 1" }));
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("Training rook running");
    fireEvent.keyDown(window, { key: "3" });
    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: `Go: Reach ${RIVALS[0].elo} Elo` }));
    expect(screen.getByRole("tab", { name: "Academy" })).toHaveAttribute("aria-selected", "true");
    second.unmount();

    storeSave(
      seen((s) => {
        s.titles = 5;
        s.bestTitle = 5;
      }),
    );
    render(<Game />);
    await play();
    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Go: Hanging Pieces: one star" }));
    expect(screen.getByRole("region", { name: "Master Class" })).toBeInTheDocument();
  });

  it("plays a full-game rival in RivalGame instead of the exam", async () => {
    storeSave(castellanReady());
    render(<Game />);
    await play();
    fireEvent.keyDown(window, { key: "3" });
    const castellan = screen.getByRole("listitem", { name: RIVALS[5].name });
    expect(castellan).toHaveTextContent("Full game · you play White · no take-backs");
    fireEvent.click(within(castellan).getByRole("button", { name: "Play match" }));
    expect(screen.getByRole("dialog", { name: "Rival game" })).toHaveTextContent(`Game ${RIVALS[5].id}`);
    expect(screen.queryByRole("dialog", { name: "Rival match" })).toBeNull();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("paused");
    expect(screen.getByRole("complementary", { name: "Coach" })).toHaveTextContent("Coach hidden");
    fireEvent.click(screen.getByRole("button", { name: "Close game" }));
    expect(screen.queryByRole("dialog", { name: "Rival game" })).toBeNull();
    expect(screen.getByRole("region", { name: "Training" })).toHaveTextContent("running");
  });

  it("Replay tutorial in the settings restarts the tutorial and closes the settings", async () => {
    storeSave(seen());
    render(<Game />);
    await play();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Replay tutorial" }));
    expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull();
    expect(savedNow().tutorial).toMatchObject({ done: false, step: 0, introSeen: true });
  });

  it("celebrates 100,000 checkmates and then shows Chess Legend when the Club Champion is beaten", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const champion = seen((s) => {
      s.titles = 8;
      s.bestTitle = 8;
      s.won = true;
      s.achievements = ACHIEVEMENT_IDS.filter((id) => id !== "checkmates-100000");
      s.lessons.mate1.unlocked = true;
      s.lessons.mate1.mastery = 5;
      s.lessons.mate1.students = 100_000;
      s.stats.gamesWon = 7;
    });
    champion.stats.checkmates = 100_000 - baseCheckmateRate(champion) * 2;
    storeSave(champion);
    render(<Game />);
    await play();
    expect(screen.queryByRole("dialog", { name: "Chess Legend" })).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(3_000);
    });
    const ceremony = screen.getByTestId("ceremony");
    expect(ceremony.querySelector('[data-ceremony="missionComplete"]')).not.toBeNull();
    expect(ceremony).toHaveTextContent("Mission complete");
    expect(ceremony).not.toHaveTextContent("One goal left");
    expect(screen.queryByRole("dialog", { name: "Chess Legend" })).toBeNull();
    fireEvent.click(ceremony);
    const legend = screen.getByRole("dialog", { name: "Chess Legend" });
    expect(legend).toHaveTextContent("Games won");
    expect(legend).toHaveTextContent("100,000");
    fireEvent.click(within(legend).getByRole("button", { name: "Keep playing" }));
    expect(screen.queryByRole("dialog", { name: "Chess Legend" })).toBeNull();
  });
});
