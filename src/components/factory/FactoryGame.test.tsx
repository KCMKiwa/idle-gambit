import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DramaProps } from "./drama/contracts";
import { FactoryGame } from "./FactoryGame";

// The drama layer is another worker's: stub it to see what the root passes down.
const dramaProps = vi.hoisted(() => ({ last: new Map<string, { paused: boolean; league: number }>() }));
vi.mock("@/components/factory/drama", () => {
  const stub = (name: string) =>
    function Stub(p: DramaProps) {
      dramaProps.last.set(name, { paused: p.paused, league: p.state.league });
      return <div data-testid={`drama-${name}`} />;
    };
  return { BossArena: stub("boss"), IncidentLayer: stub("incident"), FactoryCeremonies: stub("ceremonies") };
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

const pawnStock = () => document.querySelector('[data-piece="pawn"] [data-testid="stock"]')?.textContent;

describe("FactoryGame", () => {
  beforeEach(() => {
    localStorage.clear();
    dramaProps.last.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("boots to the title screen with the drama layer mounted", async () => {
    render(<FactoryGame />);
    expect(await screen.findByRole("button", { name: "New game" })).toBeInTheDocument();
    expect(screen.getByTestId("drama-boss")).toBeInTheDocument();
    expect(screen.getByTestId("drama-incident")).toBeInTheDocument();
    expect(screen.getByTestId("drama-ceremonies")).toBeInTheDocument();
    expect(dramaProps.last.get("boss")?.paused).toBe(true);
  });

  it("New game opens with the intro (the game waits), then the coach", async () => {
    await startNewGame({ skipIntro: false });
    expect(screen.getByTestId("factory-intro")).toHaveTextContent("park bench");
    expect(screen.queryByTestId("factory-coach-text")).toBeNull();
    expect(dramaProps.last.get("boss")?.paused).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(screen.queryByTestId("factory-intro")).toBeNull());
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click the workbench");
  });

  it("New game shows the factory and the first coach bubble", async () => {
    await startNewGame();
    expect(screen.getByRole("button", { name: /Carve a pawn/ })).toBeInTheDocument();
    expect(screen.getByTestId("goal-banner")).toHaveTextContent("10 checkmates until Pete the Pawn-Pusher");
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click the workbench");
    expect(dramaProps.last.get("boss")?.paused).toBe(false);
  });

  it("Space carves; Esc pauses and no key acts while the pause menu is open", async () => {
    await startNewGame();
    expect(pawnStock()).toBe("0");
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    await waitFor(() => expect(pawnStock()).toBe("1"));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(await screen.findByRole("dialog")).toHaveTextContent("Paused");
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    fireEvent.keyDown(window, { key: "1" });
    expect(pawnStock()).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("number keys attack their board", async () => {
    await startNewGame();
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    await waitFor(() => expect(pawnStock()).toBe("2"));
    fireEvent.keyDown(window, { key: "2" });
    expect(document.querySelector('[data-board="0"]')).not.toHaveAttribute("data-running");
    act(() => {
      fireEvent.keyDown(window, { key: "1" });
    });
    await waitFor(() => expect(document.querySelector('[data-board="0"]')).toHaveAttribute("data-running", "true"));
  });

  it("the pause menu stops the game clock: a running attack holds still until Resume", async () => {
    await startNewGame();
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    await waitFor(() => expect(pawnStock()).toBe("2"));
    fireEvent.keyDown(window, { key: "1" });
    const bar = () => Number(document.querySelector('[data-board="0"] [role="progressbar"]')?.getAttribute("aria-valuenow"));
    await waitFor(() => expect(bar()).toBeGreaterThan(0));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(await screen.findByRole("dialog")).toHaveTextContent("Paused");
    const held = bar();
    await new Promise((r) => setTimeout(r, 500));
    expect(bar()).toBe(held);
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(bar()).toBeGreaterThan(held));
    // No time was lost or gained across the pause: the attack is still under way (4 s long).
    expect(bar()).toBeLessThan(100);
  });

  it("T opens the Opening Tree over the running game; Esc closes it", async () => {
    await startNewGame();
    expect(screen.getByRole("button", { name: /^Opening Tree \(T\)/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "t" });
    const tree = await screen.findByRole("dialog", { name: /Opening Tree/ });
    expect(tree).toBeInTheDocument();
    expect(dramaProps.last.get("boss")?.paused).toBe(false);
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
