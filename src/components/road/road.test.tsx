import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RIVALS, missionStatus, runInsightForElo, type GameState } from "@/lib/game";
import { makeState, setChapters } from "@/components/testing";
import { formatCheckmates, formatMateRate, milestoneFraction } from "./format";
import { RoadModal } from "./RoadModal";

function open(state: GameState) {
  const props = { onClose: vi.fn(), onGo: vi.fn() };
  render(<RoadModal state={state} {...props} />);
  return props;
}

describe("road format helpers", () => {
  it("counts checkmates floored with separators and the rate with two significant digits", () => {
    expect(formatCheckmates(0)).toBe("0");
    expect(formatCheckmates(1.9)).toBe("1");
    expect(formatCheckmates(99_999.99)).toBe("99,999");
    expect(formatCheckmates(100_000)).toBe("100,000");
    expect(formatMateRate(0)).toBe("");
    expect(formatMateRate(0.4)).toBe("+0.4/s");
    expect(formatMateRate(12.34)).toBe("+12/s");
    expect(formatMateRate(0.01234)).toBe("+0.012/s");
    expect(formatMateRate(0.005)).toBe("+0.3/min");
    expect(formatMateRate(1234.5)).toBe("+1,234/s");
  });

  it("fills the bar from the last milestone to the next one", () => {
    expect(milestoneFraction({ checkmates: 0, previousMilestone: 0, nextMilestone: 1 })).toBe(0);
    expect(milestoneFraction({ checkmates: 550, previousMilestone: 100, nextMilestone: 1000 })).toBe(0.5);
    expect(milestoneFraction({ checkmates: 100_000, previousMilestone: 100_000, nextMilestone: null })).toBe(1);
  });
});

describe("RoadModal", () => {
  it("draws the eight stages from the Club Champion down to Pete, the player on the current one", () => {
    open(makeState((s) => (s.titles = 1)));
    const dialog = screen.getByRole("dialog", { name: "Road to 1000" });
    const stages = within(within(dialog).getByRole("list", { name: "The eight stages" })).getAllByRole("listitem");
    expect(stages).toHaveLength(8);
    expect(stages[0]).toHaveAccessibleName(`8. ${RIVALS[7].name}`);
    expect(stages[7]).toHaveAccessibleName(`1. ${RIVALS[0].name}`);
    expect(stages.map((li) => li.dataset.status)).toEqual([
      "locked", "locked", "locked", "locked", "locked", "locked", "current", "done",
    ]);
    expect(within(stages[6]).getByTestId("road-marker")).toHaveTextContent("You are here");
    expect(stages[6]).toHaveAttribute("aria-current", "step");
    expect(stages[6]).toHaveTextContent("Exam");
    expect(stages[6]).toHaveTextContent("Teaches: The Bishop, The Knight");
    // Stage 6 is a full game and adds three Master Class chapters (by name).
    expect(stages[2]).toHaveTextContent("Full game");
    expect(stages[2]).toHaveTextContent("Teaches: Special Moves, Hanging Pieces, Pins and Skewers, Mating Patterns");
  });

  it("lists the next rival's checklist: unmet lines first with hint and Go, met lines ticked", () => {
    const state = makeState((s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.rook.unlocked = true;
    });
    const { onGo } = open(state);
    const checklist = screen.getByRole("region", { name: "Checklist" });
    expect(checklist).toHaveTextContent(RIVALS[0].name);
    expect(checklist).toHaveTextContent("1 / 3 done");
    const lines = within(within(checklist).getByRole("list", { name: "Requirements" })).getAllByRole("listitem");
    expect(lines.map((li) => li.dataset.met)).toEqual(["false", "false", "true"]);
    expect(lines[0]).toHaveTextContent(`Reach ${RIVALS[0].elo} Elo`);
    expect(lines[1]).toHaveTextContent("Solve The Rook by hand (0/5)");
    expect(lines[2]).toHaveTextContent("The Pawn: mastery 1");
    expect(within(lines[2]).queryByRole("button")).toBeNull();
    fireEvent.click(within(lines[0]).getByRole("button", { name: `Go: Reach ${RIVALS[0].elo} Elo` }));
    expect(onGo).toHaveBeenLastCalledWith({ kind: "elo" });
    fireEvent.click(within(lines[1]).getByRole("button", { name: "Go: The Rook: mastery 1" }));
    expect(onGo).toHaveBeenLastCalledWith({ kind: "lesson", lessonId: "rook" });
  });

  it("chapters: Go to the Master Class while open, no Go while closed; Ready leads to the Rivals", () => {
    const state = makeState((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      for (const l of Object.values(s.lessons)) {
        l.unlocked = true;
        l.mastery = 5;
      }
      s.runInsight = runInsightForElo(RIVALS[5].elo);
    });
    const { onGo } = open(state);
    fireEvent.click(screen.getByRole("button", { name: "Go: Hanging Pieces: one star" }));
    expect(onGo).toHaveBeenLastCalledWith({ kind: "chapter", chapterId: "safety" });
    expect(screen.queryByText(/Ready: challenge/)).toBeNull();

    const ready = makeState((s) => {
      Object.assign(s, state);
      setChapters(s, 30);
    });
    const second = render(<RoadModal state={ready} onClose={vi.fn()} onGo={onGo} />);
    expect(within(second.container).getByText(`Ready: challenge ${RIVALS[5].name}`)).toBeInTheDocument();
    fireEvent.click(within(second.container).getAllByRole("button", { name: "Go" })[0]);
    expect(onGo).toHaveBeenLastCalledWith({ kind: "rivals" });
  });

  it("has no Go for a chapter that is still closed", () => {
    // Rival 6 is next, but the chapters open with the best title ever won (here below their title).
    open(makeState((s) => {
      s.titles = 5;
      s.bestTitle = 2;
    }));
    expect(screen.queryByRole("button", { name: /^Go: Hanging Pieces/ })).toBeNull();
    expect(screen.getByText("Hanging Pieces: one star")).toBeInTheDocument();
  });

  it("shows the mission: counter, next milestone and bonus, how to checkmate, the endings", () => {
    const state = makeState((s) => (s.stats.checkmates = 1234.5));
    open(state);
    const mission = screen.getByRole("region", { name: "Mission" });
    expect(screen.getByTestId("road-checkmates")).toHaveTextContent("1,234");
    expect(mission).toHaveTextContent("/ 100,000");
    expect(mission).toHaveTextContent("Next: 10,000 → student production +10 %");
    expect(mission).toHaveTextContent("Checkmate in One");
    // The first way to checkmate by hand: exam titles.
    expect(within(mission).getAllByRole("listitem")[0]).toHaveTextContent("Beat a rival in an exam");
    expect(mission).toHaveTextContent("Mating Patterns");
    expect(mission).toHaveTextContent("Winning Endgames");
    expect(mission).toHaveTextContent(missionStatus(state).requirement);
    expect(mission).toHaveTextContent("Both → Chess Legend");
    expect(mission.querySelectorAll('[data-done="false"]')).toHaveLength(2);
    expect(mission.querySelector('[data-legend="false"]')).not.toBeNull();
  });

  it("after the Club Champion and 100,000 checkmates: both endings done, the legend lit", () => {
    const state = makeState((s) => {
      s.titles = 8;
      s.bestTitle = 8;
      s.won = true;
      s.stats.checkmates = 100_000;
    });
    open(state);
    expect(screen.getByRole("region", { name: "Checklist" })).toHaveTextContent("Every rival is beaten");
    const mission = screen.getByRole("region", { name: "Mission" });
    expect(mission).toHaveTextContent("Mission complete");
    expect(mission.querySelectorAll('[data-done="true"]')).toHaveLength(2);
    expect(mission.querySelector('[data-legend="true"]')).not.toBeNull();
  });

  describe("opens scrolled to the player's stage", () => {
    // jsdom has no scrollIntoView: a spy on the prototype records the element it was called on.
    function spyScroll() {
      const calls: { el: Element; arg: unknown }[] = [];
      const spy = vi.fn(function (this: Element, arg?: unknown) {
        calls.push({ el: this, arg });
      });
      Element.prototype.scrollIntoView = spy as unknown as Element["scrollIntoView"];
      return calls;
    }
    afterEach(() => {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    });

    it("centres the current stage", () => {
      const calls = spyScroll();
      open(makeState((s) => (s.titles = 2)));
      const current = screen.getByRole("listitem", { current: "step" });
      expect(current).toHaveAccessibleName(`3. ${RIVALS[2].name}`);
      expect(calls).toEqual([{ el: current, arg: { block: "center", inline: "nearest" } }]);
    });

    it("stays at the top once every rival is beaten", () => {
      const calls = spyScroll();
      open(makeState((s) => ((s.titles = 8), (s.bestTitle = 8), (s.won = true))));
      expect(calls).toEqual([]);
    });
  });

  it("closes with Esc and the close button", () => {
    const { onClose } = open(makeState());
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
