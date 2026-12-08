import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LEAGUES } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { BoardCard, type BoardCardProps } from "./BoardCard";

function props(patch: Partial<BoardCardProps> = {}): BoardCardProps {
  return {
    index: 0,
    variant: "large",
    league: 0,
    recipe: LEAGUES[0].recipe,
    missing: "",
    running: false,
    progress: 0,
    attackKey: 0,
    tables: 1,
    queue: 0,
    queueCap: 2,
    canAttack: true,
    coach: false,
    benched: false,
    brilliancy: false,
    gate: false,
    mateKey: 0,
    lastMates: 0,
    quiet: false,
    settings: makeState().settings,
    onAttack: vi.fn(),
    onBrilliancy: vi.fn(),
    onBench: vi.fn(),
    ...patch,
  };
}

describe("BoardCard", () => {
  it("Attack and a click on the board attack this board", () => {
    const p = props({ index: 2 });
    render(<BoardCard {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /^Attack/ }));
    fireEvent.click(screen.getByRole("button", { name: "Board 3: idle" }));
    expect(p.onAttack).toHaveBeenCalledTimes(2);
    expect(p.onAttack).toHaveBeenCalledWith(2);
  });

  it("the first board carries the coach anchors", () => {
    render(<BoardCard {...props()} />);
    expect(document.querySelector('[data-factory-tutorial="board-0"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: /^Attack/ })).toHaveAttribute("data-factory-tutorial", "board-0-attack");
  });

  it("missing pieces disable the attack; a running board queues", () => {
    const { rerender } = render(<BoardCard {...props({ canAttack: false, missing: "pawn" })} />);
    expect(screen.getByRole("button", { name: /^Attack/ })).toBeDisabled();
    rerender(<BoardCard {...props({ running: true, progress: 0.5, attackKey: 4000, queue: 1 })} />);
    expect(screen.getByRole("button", { name: /^Queue/ })).toBeEnabled();
    expect(screen.getByRole("progressbar", { name: "Attack" })).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByRole("img", { name: "Queue 1 of 2" })).toBeInTheDocument();
  });

  it("an offered Brilliancy opens the puzzle instead of attacking", () => {
    const p = props({ brilliancy: true });
    render(<BoardCard {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /Solve/ }));
    fireEvent.click(screen.getByRole("button", { name: /a Brilliancy/ }));
    expect(p.onBrilliancy).toHaveBeenCalledTimes(2);
    expect(p.onAttack).not.toHaveBeenCalled();
  });

  it("a coached board has a bench switch and no Attack button until benched", () => {
    const p = props({ coach: true });
    const { rerender } = render(<BoardCard {...p} />);
    expect(screen.queryByRole("button", { name: /^Attack/ })).toBeNull();
    const sw = screen.getByRole("switch", { name: "Coach on board 1" });
    expect(sw).toHaveAttribute("aria-checked", "true");
    fireEvent.click(sw);
    expect(p.onBench).toHaveBeenCalledWith(0, true);
    rerender(<BoardCard {...p} benched />);
    expect(screen.getByRole("button", { name: /^Attack/ })).toBeInTheDocument();
    rerender(<BoardCard {...p} benched variant="wide" />);
    expect(screen.queryByRole("button", { name: /^Attack/ })).toBeNull();
  });

  it("at the gate the board says it is stopped", () => {
    render(<BoardCard {...props({ gate: true, canAttack: false })} />);
    expect(screen.getByRole("button", { name: "Board 1: stopped at the gate" })).toBeInTheDocument();
  });

  it("a Brilliant checkmate stamps the card and shakes it; an Immortal only shakes it", () => {
    const p = props();
    const { rerender, container } = render(<BoardCard {...p} />);
    expect(screen.queryByTestId("brilliant-stamp")).toBeNull();
    rerender(<BoardCard {...p} mateKey={1} lastMates={2} brilliantKey={1} />);
    expect(screen.getByTestId("brilliant-stamp")).toHaveTextContent("BRILLIANT!!");
    expect(container.querySelector("[data-shakes]")).toHaveAttribute("data-shakes", "1");
    rerender(<BoardCard {...p} mateKey={2} lastMates={2} brilliantKey={1} immortalKey={1} />);
    expect(container.querySelector("[data-shakes]")).toHaveAttribute("data-shakes", "2");
  });

  it("no stamp while something covers the hall; flames while Tempo is on fire", () => {
    const p = props({ quiet: true });
    const { rerender } = render(<BoardCard {...p} />);
    rerender(<BoardCard {...p} brilliantKey={1} onFire />);
    expect(screen.queryByTestId("brilliant-stamp")).toBeNull();
    expect(screen.getByTestId("on-fire")).toHaveAttribute("data-variant", "card");
  });
});

