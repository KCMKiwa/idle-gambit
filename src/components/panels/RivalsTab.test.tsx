import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MATCH_COOLDOWN_MS, RIVALS, elo, runInsightForElo } from "@/lib/game";
import { makeState, TEST_NOW } from "@/components/testing";
import { RivalsTab } from "./RivalsTab";

function ready(edit: Parameters<typeof makeState>[0] = () => {}) {
  return makeState((s) => {
    s.lessons.pawn.mastery = 5;
    s.lessons.rook.unlocked = true;
    s.lessons.rook.mastery = 5;
    s.runInsight = runInsightForElo(RIVALS[0].elo);
    edit(s);
  });
}

describe("RivalsTab", () => {
  it("lists the ladder with rival 1 at the top and its status", () => {
    const state = makeState();
    render(<RivalsTab state={state} now={TEST_NOW} onPlayMatch={vi.fn()} />);
    const items = screen.getAllByRole("listitem").filter((li) => li.parentElement?.tagName === "OL");
    expect(items[0]).toHaveAccessibleName("Pete the Pawn-Pusher");
    expect(items).toHaveLength(8);
    expect(within(items[0]).getByText("Next")).toBeInTheDocument();
    expect(within(items[1]).getByText("Locked")).toBeInTheDocument();
    const needed = within(within(items[0]).getByRole("list", { name: "Still needed" })).getAllByRole("listitem");
    expect(needed.map((li) => li.textContent)).toEqual([
      `Reach ${RIVALS[0].elo} Elo (${RIVALS[0].elo - elo(state)} to go)`,
      "Learn The Pawn by hand (5 solves each)",
      "Unlock The Rook in the Academy, then learn it by hand",
    ]);
  });

  it("starts the match when it can start", () => {
    const onPlay = vi.fn();
    render(<RivalsTab state={ready()} now={TEST_NOW} onPlayMatch={onPlay} />);
    fireEvent.click(screen.getByRole("button", { name: "Play match" }));
    expect(onPlay).toHaveBeenCalledWith("pete");
  });

  it("shows the cooldown instead of the button after a loss", () => {
    const state = ready((s) => (s.matchCooldownUntil = TEST_NOW + MATCH_COOLDOWN_MS));
    render(<RivalsTab state={state} now={TEST_NOW + 5000} onPlayMatch={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Play match" })).toBeNull();
    expect(screen.getByText("Rematch in 25s")).toBeInTheDocument();
  });
});
