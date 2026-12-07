import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { tutorialView, type TutorialView } from "@/lib/factory";
import { createInitialState } from "@/lib/factory";
import { coachAnchors, FactoryCoach } from "./FactoryCoach";

const fresh = () => tutorialView(createInitialState(0, 1));

describe("FactoryCoach", () => {
  it("rings the attack button first on the attack step", () => {
    const v: TutorialView = { ...fresh(), step: "attack", anchor: "board-0" };
    expect(coachAnchors(v)).toEqual(["board-0-attack", "board-0"]);
    expect(coachAnchors({ ...v, step: "checkmate" })).toEqual(["board-0"]);
    expect(coachAnchors({ ...v, anchor: null })).toEqual([]);
  });

  it("shows the knight's line and the step count; Skip skips", () => {
    const onSkip = vi.fn();
    render(
      <>
        <button type="button" data-factory-tutorial="bench">
          bench
        </button>
        <FactoryCoach view={fresh()} hidden={false} onSkip={onSkip} />
      </>,
    );
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click the workbench to carve a pawn.");
    expect(screen.getByTestId("factory-coach-count")).toHaveTextContent("1 / 6");
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onSkip).toHaveBeenCalled();
  });

  it("stays away while hidden, finished or under a dialog", () => {
    const { rerender } = render(<FactoryCoach view={fresh()} hidden onSkip={() => {}} />);
    expect(screen.queryByTestId("factory-coach")).toBeNull();
    rerender(<FactoryCoach view={{ ...fresh(), active: false }} hidden={false} onSkip={() => {}} />);
    expect(screen.queryByTestId("factory-coach")).toBeNull();
    rerender(
      <>
        <div aria-modal="true" />
        <FactoryCoach view={fresh()} hidden={false} onSkip={() => {}} />
      </>,
    );
    expect(screen.queryByTestId("factory-coach")).toBeNull();
  });
});
