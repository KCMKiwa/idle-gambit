import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { bossCardView, reduce, type BossCardView } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { BossCard, bossProgressText } from "./BossCard";

const card = (patch: Partial<BossCardView> = {}): BossCardView => ({ ...bossCardView(makeState({ mates: 8 }))!, ...patch });

describe("BossCard", () => {
  it("before the gate: name, progress to the gate and what beating him unlocks; no CHALLENGE", () => {
    render(<BossCard card={card()} paused={false} onChallenge={() => {}} />);
    expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "progress");
    expect(screen.getByRole("heading", { name: "Pete the Pawn-Pusher" })).toBeInTheDocument();
    expect(screen.getByTestId("boss-progress")).toHaveTextContent("8 / 10 checkmates");
    expect(screen.getByTestId("boss-unlock")).toHaveTextContent(/^Beat Pete: /);
    expect(screen.queryByTestId("boss-challenge")).toBeNull();
  });

  it("at the gate: CHALLENGE with its key, which calls back", () => {
    const onChallenge = vi.fn();
    const view = bossCardView(makeState({ mates: 10 }))!;
    expect(view.canChallenge).toBe(true);
    render(<BossCard card={view} paused={false} onChallenge={onChallenge} />);
    expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "ready");
    const button = screen.getByTestId("boss-challenge");
    expect(button).toHaveTextContent("CHALLENGE");
    expect(button).toHaveAttribute("aria-keyshortcuts", "C");
    fireEvent.click(button);
    expect(onChallenge).toHaveBeenCalledTimes(1);
  });

  it("after a lost fight at the gate: the cooldown instead of CHALLENGE", () => {
    render(<BossCard card={card({ atGate: true, canChallenge: false, cooldownMs: 4200 })} paused={false} onChallenge={() => {}} />);
    expect(screen.getByTestId("boss-cooldown")).toHaveTextContent("Again in 5 s");
    expect(screen.queryByTestId("boss-challenge")).toBeNull();
  });

  it("in a fight: the clock, the boss's line, the parried CHECK!s and the king's guard", () => {
    const s = reduce(makeState({ mates: 10 }), { type: "challengeBoss", now: 0 });
    const view = bossCardView(s, 0)!;
    expect(view.fight).not.toBeNull();
    render(<BossCard card={view} paused={false} onChallenge={() => {}} burnKey={1} burnText="−5 s" />);
    expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "fight");
    expect(screen.getByTestId("chess-clock")).toBeInTheDocument();
    expect(screen.getByTestId("boss-line").textContent).not.toBe("");
    expect(screen.getByTestId("boss-checks")).toHaveTextContent(`CHECK! 0 / ${view.fight!.checksTotal} parried`);
    expect(screen.getByRole("progressbar", { name: "Pete's king" })).toBeInTheDocument();
  });

  it("after a fight: the result and the boss's line", () => {
    const { rerender } = render(<BossCard card={card({ result: { won: true, clockLeftMs: 12_300, totalMs: 60_000 } })} paused={false} onChallenge={() => {}} />);
    expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "won");
    expect(screen.getByTestId("boss-result")).toHaveTextContent("Won with 0:12.3 left!");
    rerender(<BossCard card={card({ result: { won: false, clockLeftMs: 0, totalMs: 60_000 } })} paused={false} onChallenge={() => {}} />);
    expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "lost");
    expect(screen.getByTestId("boss-result")).toHaveTextContent("Flag fell.");
  });

  it("in the Hall of Fame: the next season", () => {
    const onStartSeason = vi.fn();
    render(<BossCard card={null} paused={false} onChallenge={() => {}} nextSeason={2} onStartSeason={onStartSeason} />);
    expect(screen.getByTestId("hall-of-fame")).toHaveTextContent("No gates: the counter runs on.");
    fireEvent.click(screen.getByTestId("start-season"));
    expect(onStartSeason).toHaveBeenCalledTimes(1);
  });

  it("late gates: compact counts, a bar of fixed width, the unlock line wraps instead of being cut", () => {
    expect(bossProgressText(182_449, 250_000)).toBe("182.4K / 250K checkmates");
    expect(bossProgressText(8, 10)).toBe("8 / 10 checkmates");
    const long = "Beat Professor Zugzwang: the World Championship and a lot more besides";
    render(<BossCard card={card({ mates: 182_449, gate: 250_000, progress: 0.73, unlockLine: long })} paused={false} onChallenge={() => {}} />);
    expect(screen.getByTestId("boss-progress")).toHaveTextContent("182.4K / 250K checkmates");
    expect(screen.getByTestId("boss-bar")).toHaveClass("ig-bs-boss-bar");
    const unlock = screen.getByTestId("boss-unlock");
    expect(unlock).toHaveTextContent(long);
    expect(unlock.className).not.toMatch(/truncate/);
  });
});
