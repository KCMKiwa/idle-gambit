import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FACTORY_CEREMONY_MS } from "../art";
import { BOSS_NAME, leagueUpView, reduce, type Ceremony, type FactoryAction, type FactoryState } from "@/lib/factory";
import { atLeague, makeState, withBlack } from "@/lib/factory/testing";
import { FactoryCeremonies, PAPER_MS } from "./FactoryCeremonies";
import { DAILY_GAMBIT, SPECIAL_EDITION } from "./lines";
import { WIN_AFTERMATH_MS } from "./shared";
import { fightState } from "./testing";

function withCeremony(c: Ceremony, patch: Partial<FactoryState> = {}): FactoryState {
  return atLeague(c.kind === "million" ? 8 : 4, { ceremonies: [c], nextCeremonyId: c.id + 1, lastSeen: 1000, ...patch });
}

function setup(state: FactoryState, paused = false) {
  const dispatch = vi.fn<(a: FactoryAction) => void>();
  const ui = (s: FactoryState, p = paused) => <FactoryCeremonies state={s} dispatch={dispatch} now={s.lastSeen} clock={() => s.lastSeen} paused={p} />;
  const r = render(ui(state));
  return { dispatch, rerender: (s: FactoryState, p?: boolean) => r.rerender(ui(s, p)) };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("FactoryCeremonies", () => {
  it("LEAGUE UP opens with the newspaper, then the chapter card names the league and what is new; a click ends it", () => {
    const { dispatch } = setup(withCeremony({ id: 1, kind: "leagueUp", league: 4 }));
    const cer = screen.getByTestId("factory-ceremony");
    expect(cer).toHaveAttribute("data-kind", "leagueUp");
    const boss = leagueUpView(4).bossId!;
    expect(cer).toHaveAttribute("data-paper", "true");
    expect(cer).toHaveTextContent(DAILY_GAMBIT[boss].headline);
    expect(cer).toHaveTextContent("League edition No. 4");
    expect(cer).toHaveTextContent(BOSS_NAME[boss]);
    expect(cer).not.toHaveTextContent("National Open");
    fireEvent.click(cer);
    expect(dispatch).not.toHaveBeenCalled();
    expect(cer).not.toHaveAttribute("data-paper");
    expect(cer).toHaveTextContent("National Open");
    expect(cer).toHaveTextContent("New: the queen");
    expect(screen.getByTestId("chapter-card")).toHaveTextContent("LEAGUE 5 OF 8");
    fireEvent.click(cer);
    fireEvent.click(cer);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({ type: "ceremonyDone" });
  });

  it("the newspaper turns by itself after a moment, then the card runs its own timer", () => {
    vi.useFakeTimers();
    const { dispatch } = setup(withCeremony({ id: 1, kind: "leagueUp", league: 2 }));
    expect(screen.getByTestId("factory-ceremony")).toHaveAttribute("data-paper", "true");
    act(() => {
      vi.advanceTimersByTime(PAPER_MS + 10);
    });
    expect(screen.getByTestId("factory-ceremony")).not.toHaveAttribute("data-paper");
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Enter" });
    expect(dispatch).toHaveBeenCalledWith({ type: "ceremonyDone" });
  });

  it("a milestone has no newspaper and ends with a key or by its timer", () => {
    vi.useFakeTimers();
    const s = withCeremony({ id: 3, kind: "milestone", value: 1000 });
    const { dispatch, rerender } = setup(s);
    expect(screen.getByTestId("factory-ceremony")).toHaveTextContent("1,000");
    expect(screen.getByTestId("factory-ceremony")).not.toHaveAttribute("data-paper");
    fireEvent.keyDown(window, { key: "Enter" });
    expect(dispatch).toHaveBeenCalledTimes(1);
    const next = { ...s, ceremonies: [{ id: 4, kind: "milestone" as const, value: 10_000 }] };
    rerender(next);
    expect(screen.getByTestId("factory-ceremony")).toHaveTextContent("10,000");
    act(() => {
      vi.advanceTimersByTime(FACTORY_CEREMONY_MS.milestone + 10);
    });
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it("ONE MILLION opens with the special edition, then the victory card; Keep playing ends it", () => {
    const stats = { ...makeState().stats, hits: 4321, handCaptures: 900, armyCaptures: 100, bossesLost: 2, checksBlocked: 17, brilliancySolved: 6 };
    const s = withCeremony({ id: 1, kind: "million" }, { wonAtMs: 3_600_000 + 5 * 60_000, stats });
    const { dispatch } = setup(s);
    expect(screen.getByTestId("factory-ceremony")).toHaveAttribute("data-kind", "million");
    expect(screen.getByTestId("factory-ceremony")).toHaveTextContent(SPECIAL_EDITION.headline);
    expect(screen.getByText("Special edition")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("factory-ceremony"));
    expect(screen.getByTestId("factory-ceremony")).not.toHaveTextContent(SPECIAL_EDITION.headline);
    fireEvent.click(screen.getByTestId("factory-ceremony"));
    expect(dispatch).not.toHaveBeenCalled();
    const card = screen.getByTestId("victory-card");
    expect(card).toHaveTextContent("checkmate number 1,000,000");
    expect(screen.getByText("Time played").nextSibling).toHaveTextContent("1h 5m");
    expect(screen.getByText("Hits").nextSibling).toHaveTextContent("4,321");
    expect(screen.getByText("Captures").nextSibling).toHaveTextContent("1,000");
    expect(screen.getByText("Boss fights lost").nextSibling).toHaveTextContent("2");
    expect(screen.getByText("Checks blocked").nextSibling).toHaveTextContent("17");
    expect(screen.getByText("Brilliancies solved").nextSibling).toHaveTextContent("6");
    fireEvent.keyDown(window, { key: "Enter" });
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep playing" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "ceremonyDone" });
  });

  it("waits while paused, during a fight and while a Brilliancy puzzle is open", () => {
    const c: Ceremony = { id: 1, kind: "milestone", value: 100 };
    const { rerender } = setup(withCeremony(c), true);
    expect(screen.queryByTestId("factory-ceremony")).toBeNull();
    const f = fightState(4);
    rerender({ ...f, ceremonies: [c] }, false);
    expect(screen.queryByTestId("factory-ceremony")).toBeNull();
    rerender(
      withCeremony(c, {
        incidents: { nextAt: 0, blitzUntil: 0, active: { kind: "brilliancy", square: 44, phase: "open", startedAt: 900, endsAt: 30_900, puzzleSeed: 1 } },
      }),
      false,
    );
    expect(screen.queryByTestId("factory-ceremony")).toBeNull();
  });

  it("after a won fight, LEAGUE UP waits while the board shows the fight's end", () => {
    let s = withBlack(fightState(0), [["king", 60, 1]]);
    const { rerender } = setup(s);
    s = reduce(s, { type: "hit", square: 60, now: 1300 });
    expect(s.boss.fight).toBeNull();
    expect(s.ceremonies[0]?.kind).toBe("leagueUp");
    rerender(s);
    expect(screen.queryByTestId("factory-ceremony")).toBeNull();
    rerender({ ...s, lastSeen: 1300 + WIN_AFTERMATH_MS });
    fireEvent.click(screen.getByTestId("factory-ceremony"));
    expect(screen.getByTestId("factory-ceremony")).toHaveTextContent("Chess Café");
  });
});
