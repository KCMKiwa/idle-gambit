import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { atLeague, makeState } from "@/lib/factory/testing";
import { UpgradesTab } from "./UpgradesTab";

const card = (id: string) => document.querySelector(`[data-upgrade="${id}"]`) as HTMLElement;

describe("UpgradesTab", () => {
  it("lists the upgrades with their effect now → next", () => {
    render(<UpgradesTab state={atLeague(7, { gold: 1e12 })} onBuy={() => {}} />);
    expect(screen.getByRole("list", { name: "Upgrades" }).children.length).toBeGreaterThan(5);
    expect(within(card("clocks")).getByTestId("upgrade-effect")).toHaveTextContent("Attack time: 4 s → 3.2 s");
  });

  it("an affordable upgrade is bought by its id", () => {
    const onBuy = vi.fn();
    render(<UpgradesTab state={atLeague(7, { gold: 1e12 })} onBuy={onBuy} />);
    expect(card("clocks")).toHaveAttribute("data-affordable", "true");
    fireEvent.click(within(card("clocks")).getByRole("button", { name: /^Buy Faster Clocks/ }));
    expect(onBuy).toHaveBeenCalledWith("clocks");
  });

  it("locked upgrades name their requirement and cannot be bought", () => {
    // More Tables waits for the Chess Café (its parent, Faster Clocks, is owned).
    const s = makeState({ gold: 1e6 });
    render(<UpgradesTab state={{ ...s, upgrades: { ...s.upgrades, clocks: 1 } }} onBuy={() => {}} />);
    expect(card("tables")).toHaveTextContent("Needs Chess Café");
    expect(within(card("tables")).getByRole("button", { name: /^Buy More Tables/ })).toBeDisabled();
  });

  it("too little gold disables the button", () => {
    render(<UpgradesTab state={atLeague(7, { gold: 0 })} onBuy={() => {}} />);
    expect(card("clocks")).not.toHaveAttribute("data-affordable");
    expect(within(card("clocks")).getByRole("button", { name: /^Buy Faster Clocks/ })).toBeDisabled();
  });
});
