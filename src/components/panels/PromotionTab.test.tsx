import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CROWN_DIVISOR, PROMOTION_MIN_TITLE, titleName } from "@/lib/game";
import { makeState } from "@/components/testing";
import { PromotionTab } from "./PromotionTab";

describe("PromotionTab", () => {
  it("shows a teaser before Promotion is unlocked", () => {
    render(<PromotionTab state={makeState()} act={vi.fn()} onPromote={vi.fn()} />);
    expect(screen.getByText(new RegExp(`Reach ${titleName(PROMOTION_MIN_TITLE)} to unlock Promotion`))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Promote" })).toBeNull();
  });

  it("opens the confirmation and buys Crown upgrades", () => {
    const act = vi.fn();
    const onPromote = vi.fn();
    const state = makeState((s) => {
      s.titles = 5;
      s.bestTitle = 5;
      s.runInsight = CROWN_DIVISOR * 9;
      s.crowns = 2;
      s.crownsEarned = 2;
    });
    render(<PromotionTab state={state} act={act} onPromote={onPromote} />);
    expect(screen.getByText("+3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Promote" }));
    expect(onPromote).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Buy Opening Preparation for 1 Crowns" }));
    expect(act).toHaveBeenCalledWith({ type: "buyCrownUpgrade", id: "openingPreparation" });
    expect(screen.getByRole("button", { name: "Buy Coaching Tradition for 5 Crowns" })).toBeDisabled();
  });

  it("toggles Auto-Promotion when owned", () => {
    const act = vi.fn();
    const state = makeState((s) => {
      s.bestTitle = 5;
      s.crownUpgrades.autoPromotion = true;
      s.autoPromote = true;
    });
    render(<PromotionTab state={state} act={act} onPromote={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Promote" })).toBeDisabled();
    fireEvent.click(screen.getByRole("switch", { name: "Auto-Promotion" }));
    expect(act).toHaveBeenCalledWith({ type: "setAutoPromote", enabled: false });
  });
});
