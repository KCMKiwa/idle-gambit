import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAVE_KEY, serialize } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import type { DramaProps } from "./drama/contracts";
import { FactoryGame } from "./FactoryGame";

// Stub the drama layer to see what the root passes down.
const dramaProps = vi.hoisted(() => ({ last: new Map<string, { paused: boolean; league: number }>() }));
vi.mock("@/components/factory/drama", () => {
  const stub = (name: string) =>
    function Stub(p: DramaProps) {
      dramaProps.last.set(name, { paused: p.paused, league: p.state.league });
      return <div data-testid={`drama-${name}`} />;
    };
  return { IncidentLayer: stub("incident"), FactoryCeremonies: stub("ceremonies") };
});

async function startNewGame({ skipIntro = true } = {}) {
  render(<FactoryGame />);
  fireEvent.click(await screen.findByRole("button", { name: "New game" }));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Title screen" })).toBeNull());
  if (skipIntro) {
    fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
    await waitFor(() => expect(screen.queryByTestId("factory-intro")).toBeNull());
  }
}

/** Boots a saved game (the clock of the save is 0) and continues from the title screen. */
async function continueGame(save = makeState({ mates: 10 })) {
  localStorage.setItem(SAVE_KEY, serialize({ ...save, lastSeen: 0 }));
  render(<FactoryGame />);
  fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Title screen" })).toBeNull());
  // The offline report of the time since clock 0.
  const back = screen.queryByRole("button", { name: "Back to the board" });
  if (back) fireEvent.click(back);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

const blackSquares = () => screen.getAllByTestId("board-square").filter((b) => b.getAttribute("data-tone") === "black");

describe("FactoryGame", () => {
  beforeEach(() => {
    localStorage.clear();
    dramaProps.last.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("boots to the title screen with the drama layer mounted", async () => {
    render(<FactoryGame />);
    expect(await screen.findByRole("button", { name: "New game" })).toBeInTheDocument();
    expect(screen.getByTestId("drama-incident")).toBeInTheDocument();
    expect(screen.getByTestId("drama-ceremonies")).toBeInTheDocument();
    expect(dramaProps.last.get("incident")?.paused).toBe(true);
  });

  it("New game opens with the intro (the game waits), then the coach", async () => {
    await startNewGame({ skipIntro: false });
    expect(screen.getByTestId("factory-intro")).toHaveTextContent("park bench");
    expect(screen.queryByTestId("factory-coach-text")).toBeNull();
    expect(dramaProps.last.get("incident")?.paused).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(screen.queryByTestId("factory-intro")).toBeNull());
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click a black piece to take it.");
  });

  it("New game shows the board and the first coach bubble; a press on a black piece takes it", async () => {
    await startNewGame();
    expect(screen.getAllByTestId("board-square")).toHaveLength(64);
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click a black piece to take it.");
    expect(dramaProps.last.get("incident")?.paused).toBe(false);
    const before = blackSquares().length;
    const pawn = blackSquares().find((b) => !/king/.test(b.getAttribute("aria-label") ?? ""))!;
    fireEvent.pointerDown(pawn, { button: 0, buttons: 1 });
    fireEvent.pointerUp(window);
    await waitFor(() => expect(blackSquares().length).toBe(before - 1));
    expect(screen.getByTestId("board-gold")).not.toHaveTextContent("Gold 0");
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Take his guards, then hit the king");
  });

  it("Esc pauses and the board takes no hits while the pause menu is open", async () => {
    await startNewGame();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(await screen.findByRole("dialog")).toHaveTextContent("Paused");
    const before = blackSquares().length;
    const pawn = blackSquares().find((b) => !/king/.test(b.getAttribute("aria-label") ?? ""))!;
    fireEvent.pointerDown(pawn, { button: 0, buttons: 1 });
    expect(blackSquares().length).toBe(before);
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("CHALLENGE starts the fight on the board; the pause menu stops its clock; Space parries", async () => {
    await continueGame();
    fireEvent.click(screen.getByTestId("boss-challenge"));
    const clock = () => screen.getByTestId("boss-clock").textContent;
    await waitFor(() => expect(clock()).toMatch(/s left/));
    expect(screen.getByTestId("board-phase")).toHaveTextContent("Boss fight");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(await screen.findByRole("dialog")).toHaveTextContent("Paused");
    const held = clock();
    await new Promise((r) => setTimeout(r, 1200));
    expect(clock()).toBe(held);
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Space never clicks a focused button and does nothing without a CHECK!.
    const space = new KeyboardEvent("keydown", { key: " ", code: "Space", cancelable: true });
    window.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(true);
    expect(screen.getByTestId("board-phase")).toHaveTextContent("Boss fight");
  });

  it("the title screen says once that an older save was kept", async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 3, gold: 5 }));
    render(<FactoryGame />);
    expect(await screen.findByTestId("title-legacy")).toHaveTextContent("Version 4 is a new game. Your old save is kept as a backup.");
  });

  it("T opens the Opening Tree over the running game; Esc closes it", async () => {
    await startNewGame();
    expect(screen.getByRole("button", { name: /^Opening Tree \(T\)/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "t" });
    const tree = await screen.findByRole("dialog", { name: /Opening Tree/ });
    expect(tree).toBeInTheDocument();
    expect(dramaProps.last.get("incident")?.paused).toBe(false);
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Opening Tree/ })).toBeNull());
    expect(screen.queryByText("Paused")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Opening Tree \(T\)/ }));
    expect(await screen.findByRole("dialog", { name: /Opening Tree/ })).toBeInTheDocument();
  });

  it("the side tabs switch panels", async () => {
    await startNewGame();
    expect(screen.getByRole("tab", { name: /Tree/ })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: /Records/ }));
    expect(screen.getByRole("heading", { name: "League ladder" })).toBeInTheDocument();
  });
});
