import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEAGUE_COLORS, SAVE_KEY, serialize } from "@/lib/factory";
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
  return { IncidentLayer: stub("incident"), FactoryCeremonies: stub("ceremonies"), NewGameChapter: () => null, StageDrama: () => null };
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

const blackPieces = () => screen.queryAllByTestId("arena-piece").filter((p) => p.getAttribute("data-color") === "black");

/** A press on a square of the board's hit layer (jsdom has no layout: the layer is 576 px from 0, 0). */
function pressSquare(square: number) {
  const layer = screen.getByTestId("board-hit");
  const at = { clientX: (square % 8) * 72 + 36, clientY: (7 - Math.floor(square / 8)) * 72 + 36, button: 0, buttons: 1, pointerId: 1 };
  fireEvent.pointerDown(layer, at);
  fireEvent.pointerUp(layer, { ...at, buttons: 0 });
}

const firstPawn = () => blackPieces().find((p) => p.getAttribute("data-kind") !== "king")!;

describe("FactoryGame", () => {
  beforeEach(() => {
    localStorage.clear();
    dramaProps.last.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("the stage root carries the league's felt colours from the one table", async () => {
    await continueGame(makeState({ league: 3, mates: 10 }));
    const stage = screen.getByTestId("factory-stage");
    expect(stage).toHaveAttribute("data-league", "3");
    expect(stage.style.getPropertyValue("--felt-a")).toBe(LEAGUE_COLORS[3].felt[0]);
    expect(stage.style.getPropertyValue("--board-dark")).toBe(LEAGUE_COLORS[3].boardDark);
  });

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
    expect(screen.getByTestId("board-hit")).toBeInTheDocument();
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click a black piece to take it.");
    expect(dramaProps.last.get("incident")?.paused).toBe(false);
    const before = blackPieces().length;
    pressSquare(Number(firstPawn().getAttribute("data-square")));
    await waitFor(() => expect(blackPieces().length).toBe(before - 1));
    await waitFor(() => expect(screen.getByTestId("gold-value").textContent).not.toBe("0"));
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Take his guards, then hit the king");
  });

  it("Esc pauses and the board takes no hits while the pause menu is open", async () => {
    await startNewGame();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(await screen.findByRole("dialog")).toHaveTextContent("Paused");
    const before = blackPieces().length;
    pressSquare(Number(firstPawn().getAttribute("data-square")));
    expect(blackPieces().length).toBe(before);
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("CHALLENGE starts the fight on the board; the pause menu stops its clock; Space parries", async () => {
    await continueGame();
    fireEvent.click(screen.getByTestId("boss-challenge"));
    const clock = () => screen.getByTestId("clock-digits").textContent;
    await waitFor(() => expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "fight"));
    expect(screen.getByTestId("board-game")).toHaveTextContent("Boss fight");
    expect(screen.getByTestId("board-hint")).toHaveTextContent("Space parries a CHECK!");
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
    expect(screen.getByTestId("board-game")).toHaveTextContent("Boss fight");
  });

  it("C challenges the boss at the gate", async () => {
    await continueGame();
    expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "ready");
    fireEvent.keyDown(window, { key: "c" });
    await waitFor(() => expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "fight"));
  });

  it("keys 1–4 buy the Up next rows", async () => {
    await continueGame(makeState({ gold: 1e6, mates: 3 }));
    const rows = screen.getAllByTestId("upnext-row");
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveAttribute("data-kind", "buy");
    const node = rows[1].getAttribute("data-node");
    const level = () => screen.getAllByTestId("upnext-row").find((r) => r.getAttribute("data-node") === node)?.textContent;
    const before = level();
    fireEvent.keyDown(window, { key: "2" });
    await waitFor(() => expect(level()).not.toBe(before));
  });

  it("the Trophies chip opens Records in a dialog", async () => {
    await startNewGame();
    fireEvent.click(screen.getByTestId("trophy-chip"));
    const dialog = await screen.findByRole("dialog", { name: /Records/ });
    expect(dialog).toContainElement(screen.getByRole("heading", { name: "League ladder" }));
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Records/ })).toBeNull());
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
});
