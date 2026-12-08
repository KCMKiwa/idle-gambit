import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { upgradeEffect, upgradeRows } from "@/lib/factory";
import { atLeague } from "@/lib/factory/testing";
import { UpgradeCard } from "./UpgradeCard";

function card(gold: number) {
  const s = atLeague(7, { gold });
  const row = upgradeRows(s).find((r) => r.id === "clocks")!;
  const onBuy = vi.fn();
  render(
    <ul>
      <UpgradeCard row={row} effect={upgradeEffect(s, "clocks")} onBuy={onBuy} />
    </ul>,
  );
  return { onBuy, effect: upgradeEffect(s, "clocks") };
}

describe("UpgradeCard", () => {
  it("shows the effect now → next and buys by id", () => {
    const { onBuy, effect } = card(1e15);
    expect(screen.getByTestId("upgrade-effect")).toHaveTextContent(`${effect.label}: ${effect.now} → ${effect.next}`);
    fireEvent.click(screen.getByRole("button", { name: /^Buy Faster Clocks/ }));
    expect(onBuy).toHaveBeenCalledWith("clocks");
  });

  it("is greyed out without the gold, and says why", () => {
    card(0);
    const button = screen.getByRole("button", { name: /^Buy Faster Clocks/ });
    expect(button).toBeDisabled();
    expect(button.getAttribute("title")).toMatch(/^Not enough gold/);
  });
});
