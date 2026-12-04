import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MATCH_COOLDOWN_MS, RIVALS, eloUncapped, runInsightForElo } from "@/lib/game";
import { makeState, setChapters, TEST_NOW } from "@/components/testing";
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
    // The next rival shows its checklist: Elo first, then the lessons, each unmet line with its hint.
    const lines = within(within(items[0]).getByRole("list", { name: "Checklist" })).getAllByRole("listitem");
    expect(lines.map((li) => li.getAttribute("data-met"))).toEqual(["false", "false", "false"]);
    expect(lines[0]).toHaveTextContent(`Reach ${RIVALS[0].elo} Elo`);
    expect(lines[0]).toHaveTextContent(`${RIVALS[0].elo - eloUncapped(state)} Elo to go`);
    expect(lines[1]).toHaveTextContent("The Pawn: mastery 1");
    expect(lines[1]).toHaveTextContent("Solve The Pawn by hand (0/5)");
    expect(lines[2]).toHaveTextContent("The Rook: mastery 1");
    expect(lines[2]).toHaveTextContent("Unlock The Rook in the Academy");
    expect(within(items[0]).getByText(`${RIVALS[0].questions} exercises, 1 mistake allowed`, { exact: false })).toBeInTheDocument();
  });

  it("ticks met lines and keeps only the hints of the unmet ones", () => {
    const state = ready((s) => (s.runInsight = 0));
    render(<RivalsTab state={state} now={TEST_NOW} onPlayMatch={vi.fn()} />);
    const lines = within(screen.getByRole("list", { name: "Checklist" })).getAllByRole("listitem");
    expect(lines.map((li) => li.getAttribute("data-met"))).toEqual(["false", "true", "true"]);
    expect(lines[1]).toHaveTextContent("The Pawn: mastery 1 (done)");
    expect(screen.queryByRole("button", { name: "Play match" })).toBeNull();
  });

  it("game rivals: full game with the player's colour and chapter stars in the checklist", () => {
    const state = makeState((s) => {
      s.titles = 6;
      s.bestTitle = 6;
      for (const l of Object.values(s.lessons)) {
        l.unlocked = true;
        l.mastery = 5;
      }
      setChapters(s, 30);
      s.chapters.italian = { ...s.chapters.italian, progress: 0 };
      s.runInsight = runInsightForElo(RIVALS[6].elo);
    });
    render(<RivalsTab state={state} now={TEST_NOW} onPlayMatch={vi.fn()} />);
    const zug = screen.getByRole("listitem", { name: RIVALS[6].name });
    expect(zug).toHaveTextContent("Full game · you play Black · no take-backs");
    expect(screen.getByRole("listitem", { name: RIVALS[7].name })).toHaveTextContent("Full game · you play White · no take-backs");
    const unmet = within(within(zug).getByRole("list", { name: "Checklist" }))
      .getAllByRole("listitem")
      .filter((li) => li.getAttribute("data-met") === "false");
    expect(unmet).toHaveLength(1);
    expect(unmet[0]).toHaveTextContent("The Italian Game: one star");
    expect(unmet[0]).toHaveTextContent("Play every line of The Italian Game without a mistake in the Master Class");
  });

  it("starts the match when it can start", () => {
    const onPlay = vi.fn();
    render(<RivalsTab state={ready()} now={TEST_NOW} onPlayMatch={onPlay} />);
    const button = screen.getByRole("button", { name: "Play match" });
    expect(button).toHaveAttribute("data-tutorial", "challenge");
    fireEvent.click(button);
    expect(onPlay).toHaveBeenCalledWith("pete");
  });

  it("shows the cooldown instead of the button after a loss", () => {
    const state = ready((s) => (s.matchCooldownUntil = TEST_NOW + MATCH_COOLDOWN_MS));
    render(<RivalsTab state={state} now={TEST_NOW + 5000} onPlayMatch={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Play match" })).toBeNull();
    expect(screen.getByText("Rematch in 25s")).toBeInTheDocument();
  });
});
