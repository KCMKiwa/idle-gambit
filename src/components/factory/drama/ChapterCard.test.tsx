import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chapterView, createInitialState, reduce, type FactoryAction, type FactoryState } from "@/lib/factory";
import { atLeague } from "@/lib/factory/testing";
import { CHAPTER_MS, ChapterCard, NewGameChapter, useIntroFinished } from "./ChapterCard";
import { FactoryCeremonies, PAPER_MS } from "./FactoryCeremonies";

afterEach(() => vi.useRealTimers());

/** A fresh game whose intro is still to come. */
const fresh = (): FactoryState => ({ ...createInitialState(0, 7), introDone: false });

function chapterHost(state: FactoryState, epoch = 1, paused = false) {
  const ui = (s: FactoryState, e: number, p: boolean) => <NewGameChapter state={s} epoch={e} paused={p} />;
  const r = render(ui(state, epoch, paused));
  return { rerender: (s: FactoryState, e = epoch, p = false) => r.rerender(ui(s, e, p)) };
}

describe("ChapterCard", () => {
  it("shows the league, its number of eight, the goal, the boss and what is new", () => {
    render(<ChapterCard view={chapterView(2)!} still={false} />);
    const card = screen.getByTestId("chapter-card");
    expect(card).toHaveTextContent("LEAGUE 3 OF 8");
    expect(card).toHaveTextContent("Local Club");
    expect(card).toHaveTextContent("Goal: 1,000 checkmates");
    expect(card).toHaveTextContent("Bianca Bishop");
    expect(card).toHaveTextContent("New: bishops · Simul · Brilliant moves");
    expect(screen.getByRole("img", { name: "Local Club crest" })).toBeInTheDocument();
  });
});

describe("NewGameChapter", () => {
  it("shows the Park Bench once after the intro of a new game and leaves after 2.2 s", () => {
    vi.useFakeTimers();
    const s0 = fresh();
    const { rerender } = chapterHost(s0, 1, true);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
    // The intro ends (it was paused while the intro was up).
    const s1 = reduce(s0, { type: "introDone" });
    rerender(s1, 1, false);
    const card = screen.getByTestId("chapter-card");
    expect(card).toHaveTextContent("LEAGUE 1 OF 8");
    expect(card).toHaveTextContent("Park Bench");
    expect(card).toHaveTextContent("New: your hand · pawns");
    act(() => {
      vi.advanceTimersByTime(CHAPTER_MS - 100);
    });
    expect(screen.getByTestId("chapter-card")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByTestId("chapter-card")).toBeNull();
    // Never again in this game.
    rerender({ ...s1, lastSeen: 5000 }, 1, false);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
  });

  it("leaves on a click", () => {
    const s0 = fresh();
    const { rerender } = chapterHost(s0);
    rerender(reduce(s0, { type: "introDone" }));
    fireEvent.click(screen.getByTestId("new-game-chapter"));
    expect(screen.queryByTestId("chapter-card")).toBeNull();
  });

  it("leaves on a key, and the key goes no further", () => {
    const s0 = fresh();
    const { rerender } = chapterHost(s0);
    rerender(reduce(s0, { type: "introDone" }));
    const behind = vi.fn();
    window.addEventListener("keydown", behind);
    fireEvent.keyDown(window, { key: "c" });
    window.removeEventListener("keydown", behind);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
    expect(behind).not.toHaveBeenCalled();
  });

  it("is not shown on loading a save mid-league (the intro was done before the boot)", () => {
    // The root's placeholder state (intro not done), then the boot with a loaded save: a new epoch.
    const { rerender } = chapterHost(fresh(), 0);
    const loaded = atLeague(3, { introDone: true });
    rerender(loaded, 1);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
    rerender({ ...loaded, lastSeen: 1000 }, 1);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
    // A Park Bench save loads the same way: nothing.
    rerender({ ...fresh(), introDone: true }, 2);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
  });

  it("waits while paused or while a ceremony plays", () => {
    const s0 = fresh();
    const { rerender } = chapterHost(s0);
    const s1 = reduce(s0, { type: "introDone" });
    rerender(s1, 1, true);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
    rerender({ ...s1, ceremonies: [{ id: 1, kind: "milestone", value: 100 }] }, 1, false);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
    rerender(s1, 1, false);
    expect(screen.getByTestId("chapter-card")).toBeInTheDocument();
  });

  it("useIntroFinished fires only on the intro ending within one epoch", () => {
    const { result, rerender } = renderHook(({ done, epoch }) => useIntroFinished(done, epoch), { initialProps: { done: false, epoch: 0 } });
    expect(result.current[0]).toBe(false);
    rerender({ done: true, epoch: 1 });
    expect(result.current[0]).toBe(false);
    rerender({ done: false, epoch: 2 });
    rerender({ done: true, epoch: 2 });
    expect(result.current[0]).toBe(true);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(false);
  });
});

describe("the chapter card after a league change", () => {
  it("follows the newspaper and ends the ceremony after 2.2 s", () => {
    vi.useFakeTimers();
    const dispatch = vi.fn<(a: FactoryAction) => void>();
    const s = atLeague(2, { ceremonies: [{ id: 1, kind: "leagueUp", league: 2 }], nextCeremonyId: 2, lastSeen: 1000 });
    render(<FactoryCeremonies state={s} dispatch={dispatch} now={1000} clock={() => 1000} paused={false} />);
    expect(screen.queryByTestId("chapter-card")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(PAPER_MS + 10);
    });
    expect(screen.getByTestId("chapter-card")).toHaveTextContent("LEAGUE 3 OF 8");
    act(() => {
      vi.advanceTimersByTime(CHAPTER_MS - 50);
    });
    expect(dispatch).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "ceremonyDone" });
  });
});
