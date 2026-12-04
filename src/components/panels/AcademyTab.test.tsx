import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { coachPlan, formatDuration, formatNumber, lessonDef, titleName, type GameState } from "@/lib/game";
import { makeState } from "@/components/testing";
import { AcademyTab, MAX_DRAWN_STUDENTS, workTier } from "./AcademyTab";

describe("AcademyTab", () => {
  it("asks for hand solves at mastery 0 and makes Train the primary action", () => {
    const onSelect = vi.fn();
    render(<AcademyTab state={makeState()} act={vi.fn()} activeLesson="pawn" onSelectLesson={onSelect} />);
    const pawn = screen.getByRole("listitem", { name: "The Pawn" });
    expect(within(pawn).getByText(/Solve 5 exercises by hand/)).toBeInTheDocument();
    expect(within(pawn).queryByRole("button", { name: /Hire 1/ })).toBeNull();
    fireEvent.click(within(pawn).getByRole("button", { name: "Training" }));
    expect(onSelect).toHaveBeenCalledWith("pawn");
  });

  it("hires students and selects the lesson to train", () => {
    const act = vi.fn();
    const onSelect = vi.fn();
    const state = makeState((s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.rook.unlocked = true;
      s.lessons.rook.mastery = 5;
      s.insight = 1000;
    });
    render(<AcademyTab state={state} act={act} activeLesson="pawn" onSelectLesson={onSelect} />);
    const pawn = screen.getByRole("listitem", { name: "The Pawn" });
    fireEvent.click(within(pawn).getByRole("button", { name: "Hire 1 · 15" }));
    expect(act).toHaveBeenCalledWith({ type: "hire", lessonId: "pawn", amount: 1 });
    fireEvent.click(within(pawn).getByRole("button", { name: /^Max/ }));
    expect(act).toHaveBeenCalledWith({ type: "hire", lessonId: "pawn", amount: "max" });
    const rook = screen.getByRole("listitem", { name: "The Rook" });
    fireEvent.click(within(rook).getByRole("button", { name: "Train" }));
    expect(onSelect).toHaveBeenCalledWith("rook");
  });

  it("unlocks lessons when affordable and shows the requirement otherwise", () => {
    const act = vi.fn();
    render(
      <AcademyTab
        state={makeState((s) => (s.insight = 100))}
        act={act}
        activeLesson="pawn"
        onSelectLesson={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Unlock · 60" }));
    expect(act).toHaveBeenCalledWith({ type: "unlockLesson", lessonId: "rook" });
    const bishop = screen.getByRole("listitem", { name: "The Bishop (locked)" });
    expect(within(bishop).getByText(`Requires ${titleName(lessonDef("bishop").requiresTitle)}`)).toBeInTheDocument();
  });

  it("offers a coach from title 2 and then a switch", () => {
    const act = vi.fn();
    const state = makeState((s) => {
      s.titles = 2;
      s.lessons.pawn.mastery = 5;
      s.insight = 1e6;
    });
    const { rerender } = render(
      <AcademyTab state={state} act={act} activeLesson="pawn" onSelectLesson={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Hire coach/ }));
    expect(act).toHaveBeenCalledWith({ type: "buyCoach", lessonId: "pawn" });
    const owned = makeState((s) => {
      s.titles = 2;
      s.lessons.pawn.mastery = 5;
      s.lessons.pawn.coach = true;
      s.lessons.pawn.coachEnabled = true;
    });
    rerender(<AcademyTab state={owned} act={act} activeLesson="pawn" onSelectLesson={vi.fn()} />);
    fireEvent.click(screen.getByRole("switch", { name: "Coach" }));
    expect(act).toHaveBeenCalledWith({ type: "toggleCoach", lessonId: "pawn", enabled: false });
  });

  it("draws at most five students at the desk, the coach and the manager when owned", () => {
    const state = makeState((s) => {
      s.titles = 2;
      s.lessons.pawn.mastery = 5;
      s.lessons.pawn.students = 12;
      s.lessons.pawn.coach = true;
      s.lessons.pawn.coachEnabled = true;
      s.upgrades.academyManager = 1;
    });
    const { container } = render(<AcademyTab state={state} act={vi.fn()} activeLesson="pawn" onSelectLesson={vi.fn()} />);
    const pawn = screen.getByRole("listitem", { name: "The Pawn" });
    expect(pawn.querySelectorAll('[data-character="Student"]')).toHaveLength(MAX_DRAWN_STUDENTS);
    expect(pawn.querySelector('[data-character="Coach"]')).not.toBeNull();
    expect(within(pawn).getByText("×12")).toBeInTheDocument();
    expect(pawn.querySelector("[data-work]")).toHaveAttribute("data-work", "2");
    expect(container.querySelector('[data-character="Manager"]')).not.toBeNull();
  });

  it("paces the desk by production and milestones", () => {
    expect(workTier({ production: 0, milestoneMultiplier: 1 })).toBe(0);
    expect(workTier({ production: 1, milestoneMultiplier: 1 })).toBe(1);
    expect(workTier({ production: 1, milestoneMultiplier: 2 })).toBe(2);
    expect(workTier({ production: 1, milestoneMultiplier: 8 })).toBe(3);
    expect(workTier({ production: 1, milestoneMultiplier: 64 })).toBe(4);
  });

  describe("Head Coach line", () => {
    const withCoach = (edit: (s: GameState) => void = () => {}) =>
      makeState((s) => {
        s.lessons.pawn.mastery = 5;
        s.lessons.pawn.students = 10;
        s.lessons.pawn.coach = true;
        s.lessons.pawn.coachEnabled = true;
        s.insight = 0;
        edit(s);
      });
    const line = () => screen.queryByTestId("head-coach");

    it("is absent without a working coach", () => {
      const { unmount } = render(<AcademyTab state={makeState()} act={vi.fn()} activeLesson="pawn" onSelectLesson={vi.fn()} />);
      expect(line()).toBeNull();
      unmount();
      const paused = withCoach((s) => (s.lessons.pawn.coachEnabled = false));
      render(<AcademyTab state={paused} act={vi.fn()} activeLesson="pawn" onSelectLesson={vi.fn()} />);
      expect(line()).toBeNull();
    });

    it("says what the coaches save for, with the time while something produces", () => {
      const state = withCoach((s) => (s.insight = 5));
      const plan = coachPlan(state)!;
      expect(plan.missing).toBeGreaterThan(0);
      render(<AcademyTab state={state} act={vi.fn()} activeLesson="pawn" onSelectLesson={vi.fn()} />);
      expect(line()).toHaveTextContent(
        `Head Coach: saving for The Pawn student (${formatNumber(5)} of ${formatNumber(plan.cost)} · ${formatDuration(Math.ceil(plan.etaSeconds!) * 1000)})`,
      );
    });

    it("leaves the time out while nothing produces, and says hiring when affordable", () => {
      const idle = withCoach((s) => (s.lessons.pawn.students = 0));
      const { unmount } = render(<AcademyTab state={idle} act={vi.fn()} activeLesson="pawn" onSelectLesson={vi.fn()} />);
      expect(coachPlan(idle)!.etaSeconds).toBeNull();
      expect(line()).toHaveTextContent(/^Head Coach: saving for The Pawn student \([\d,.]+ of [\d,.]+\)$/);
      unmount();
      render(
        <AcademyTab state={withCoach((s) => (s.insight = 1e6))} act={vi.fn()} activeLesson="pawn" onSelectLesson={vi.fn()} />,
      );
      expect(line()).toHaveTextContent("Head Coach: hiring The Pawn students");
    });
  });

  it("marks the tutorial anchors: the Pawn's hire button and The Rook's unlock", () => {
    const state = makeState((s) => {
      s.lessons.pawn.mastery = 5;
      s.insight = 1000;
    });
    const { container } = render(<AcademyTab state={state} act={vi.fn()} activeLesson="pawn" onSelectLesson={vi.fn()} />);
    expect(container.querySelector('[data-tutorial="hire-pawn"]')).toHaveAccessibleName("Hire 1 · 15");
    expect(container.querySelector('[data-tutorial="unlock-rook"]')).toHaveAccessibleName(/^Unlock/);
    expect(container.querySelectorAll("[data-tutorial]")).toHaveLength(2);
  });
});
