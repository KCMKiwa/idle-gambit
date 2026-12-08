import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CoachBoardsView } from "@/lib/factory";
import { COACH_TILE } from "../art";
import { coachGap, CoachStrip } from "./CoachStrip";

const view = (patch: Partial<CoachBoardsView> = {}): CoachBoardsView => ({
  unlocked: true,
  quietLine: null,
  coaches: [],
  share: 0.2,
  winsPerMinute: 0,
  ...patch,
});

describe("CoachStrip", () => {
  it("gaps of 8 px, narrower when many tiles have to fit the column", () => {
    expect(coachGap(1)).toBe(8);
    expect(coachGap(4)).toBe(8);
    const seven = coachGap(7);
    expect(seven).toBeLessThanOrEqual(8);
    expect(7 * COACH_TILE + 6 * seven).toBeLessThanOrEqual(624);
  });

  it("before the coaches: only the quiet line (hidden while the tutorial bubble sits there)", () => {
    const quiet = view({ unlocked: false, quietLine: "Coaches join after you beat Bianca Bishop" });
    const { rerender } = render(<CoachStrip view={quiet} />);
    expect(screen.getByTestId("coach-quiet")).toHaveTextContent("Coaches join after you beat Bianca Bishop");
    rerender(<CoachStrip view={quiet} quiet={false} />);
    expect(screen.queryByTestId("coach-quiet")).toBeNull();
  });

  it("one tile per coach with the wins per minute and the share", () => {
    render(
      <CoachStrip
        view={view({
          winsPerMinute: 12,
          coaches: [
            { index: 0, progress: 0.5, wins: 3 },
            { index: 1, progress: 0.1, wins: 1 },
          ],
        })}
      />,
    );
    expect(screen.getByTestId("coach-rate")).toHaveTextContent("12 wins / min");
    expect(screen.getByTestId("coach-boards")).toHaveTextContent("20 % of your army");
    expect(screen.getByLabelText(/^Coach 1: 3 wins/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Coach 2: 1 win\b/)).toBeInTheDocument();
  });
});
