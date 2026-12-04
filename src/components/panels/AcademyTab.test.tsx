import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeState } from "@/components/testing";
import { AcademyTab } from "./AcademyTab";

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
    expect(within(bishop).getByText("Requires Club Rookie")).toBeInTheDocument();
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
});
