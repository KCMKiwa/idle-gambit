// Unmocked: a few plies against the real b400 bot (time-sliced search on timers).
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameAction } from "@/lib/game";
import { PlayScreen } from "./PlayScreen";
import { sparringState, wait } from "./test-setup";

vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

/** Plays some legal move by clicks: the first own piece with a legal target. */
function anyMove(): boolean {
  const pieces = screen.getAllByRole("button", { name: /^white \w+ on/ });
  for (const piece of pieces) {
    fireEvent.click(piece);
    const targets = screen.queryAllByRole("button", { name: /legal move$/ });
    if (targets.length > 0) {
      fireEvent.click(targets[targets.length - 1]);
      return true;
    }
  }
  return false;
}

describe("PlayScreen with the real bot", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("plays a few plies against b400 without throwing", () => {
    const dispatch = vi.fn<(a: GameAction) => void>();
    render(<PlayScreen state={sparringState()} dispatch={dispatch} now={1} paused={false} seed={42} />);
    fireEvent.click(screen.getByTestId("bot-card-b400"));
    fireEvent.click(screen.getByRole("button", { name: /^White$/ }));
    for (let i = 0; i < 4; i++) {
      if (screen.queryByTestId("result-card")) break;
      expect(anyMove()).toBe(true);
      for (let t = 0; t < 50 && !/^Your move/.test(screen.getByTestId("game-status").textContent ?? ""); t++) {
        if (screen.queryByTestId("result-card")) break;
        wait(100);
      }
    }
    const rows = screen.getByTestId("move-list").querySelectorAll("li");
    expect(rows.length).toBeGreaterThanOrEqual(4);
  }, 20_000);
});
