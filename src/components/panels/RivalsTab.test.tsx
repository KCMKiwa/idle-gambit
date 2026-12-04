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

  it("lists the open lines first, then one collapsed summary that expands to the met lines", () => {
    const state = ready((s) => (s.runInsight = 0));
    render(<RivalsTab state={state} now={TEST_NOW} onPlayMatch={vi.fn()} />);
    const list = screen.getByRole("list", { name: "Checklist" });
    let lines = within(list).getAllByRole("listitem");
    expect(lines.map((li) => li.getAttribute("data-met"))).toEqual(["false", null]);
    expect(lines[0]).toHaveTextContent(`Reach ${RIVALS[0].elo} Elo`);
    const summary = within(list).getByRole("button", { name: /2 of 3 done/ });
    expect(summary).toHaveAttribute("aria-expanded", "false");
    expect(within(list).queryByText("The Pawn: mastery 1")).toBeNull();
    fireEvent.click(summary);
    expect(summary).toHaveAttribute("aria-expanded", "true");
    lines = within(list).getAllByRole("listitem");
    expect(lines.map((li) => li.getAttribute("data-met"))).toEqual(["false", null, "true", "true"]);
    expect(lines[2]).toHaveTextContent("The Pawn: mastery 1 (done)");
    fireEvent.click(summary);
    expect(within(list).queryByText("The Pawn: mastery 1")).toBeNull();
    expect(screen.queryByRole("button", { name: "Play match" })).toBeNull();
  });

  it("with 13 of 16 met, the three open lines come first and the rest is one line", () => {
    const state = makeState((s) => {
      // Rival 6: Elo, lessons 1–12 and three chapter stars = 16 lines; open: Elo, a lesson, a star.
      s.titles = 5;
      s.bestTitle = 5;
      for (const l of Object.values(s.lessons)) {
        l.unlocked = true;
        l.mastery = 5;
      }
      s.lessons.values.mastery = 0;
      setChapters(s, 30);
      s.chapters.safety = { ...s.chapters.safety, progress: 0 };
      s.runInsight = 0;
    });
    render(<RivalsTab state={state} now={TEST_NOW} onPlayMatch={vi.fn()} />);
    const list = within(screen.getByRole("listitem", { name: RIVALS[5].name })).getByRole("list", { name: "Checklist" });
    const lines = within(list).getAllByRole("listitem");
    expect(lines).toHaveLength(4);
    expect(lines.slice(0, 3).map((li) => li.getAttribute("data-met"))).toEqual(["false", "false", "false"]);
    expect(lines[3]).toHaveTextContent("13 of 16 done");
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

  it("brings the next rival's card into view when the tab opens, and only then", () => {
    const state = makeState((s) => {
      s.titles = 5;
      s.bestTitle = 5;
    });
    const rect = (top: number, height: number) =>
      ({ top, bottom: top + height, left: 0, right: 300, width: 300, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
    const box = document.createElement("div");
    box.style.overflowY = "auto";
    document.body.appendChild(box);
    box.getBoundingClientRect = () => rect(160, 520);
    const spy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      // The Castellan's card sits below the visible part of the panel until the panel scrolls.
      return this.getAttribute("aria-label") === RIVALS[5].name ? rect(900 - box.scrollTop, 220) : rect(0, 0);
    });
    const { rerender } = render(<RivalsTab state={state} now={TEST_NOW} onPlayMatch={() => {}} />, { container: box });
    expect(box.scrollTop).toBe(900 - 160 - 12);
    box.scrollTop = 40;
    rerender(<RivalsTab state={{ ...state }} now={TEST_NOW + 100} onPlayMatch={() => {}} />);
    expect(box.scrollTop).toBe(40);
    spy.mockRestore();
    box.remove();
  });
});
