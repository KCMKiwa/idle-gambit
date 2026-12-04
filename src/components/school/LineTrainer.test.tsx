import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeState, skipTutorial } from "@/components/testing";
import { playMove } from "@/components/training/test-helpers";
import { uciToMove } from "@/lib/chess";
import { type GameAction, type GameState } from "@/lib/game";
import { OPENINGS, type OpeningId } from "@/lib/school";
import { LineTrainer, RESTART_MS, lineKey } from "./LineTrainer";
import { NEXT_LINE_MS, REPLY_MS, replyDelay } from "./view";

const fx = vi.hoisted(() => ({
  burst: vi.fn(),
  shatter: vi.fn(),
  coins: vi.fn(),
  floatText: vi.fn(),
  stamp: vi.fn(),
  clearStamps: vi.fn(),
  banner: vi.fn(),
  shake: vi.fn(),
  flash: vi.fn(),
}));
vi.mock("@/components/fx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/fx")>()),
  useFx: () => fx,
  prefersReducedMotion: () => false,
}));
vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

function stateWith(progress: number): GameState {
  return makeState((s) => {
    skipTutorial(s);
    s.bestTitle = 5;
    for (const id of ["italian", "e4e5", "qgd"] as const) s.chapters[id] = { ...s.chapters[id], progress };
  });
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const actions = (dispatch: ReturnType<typeof vi.fn>) => dispatch.mock.calls.map((c) => c[0] as GameAction);
const ticked = (i: number) => screen.getByTestId(`line-tick-${i}`).hasAttribute("data-ticked");

function setup(openingId: OpeningId, progress: number) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const learned = new Set<string>();
  const onLearned = vi.fn((key: string) => learned.add(key));
  const props = { openingId, state: stateWith(progress), dispatch, paused: false, learned, onLearned };
  const utils = render(<LineTrainer {...props} />);
  return { ...utils, dispatch, onLearned, props };
}

/** Plays line `i` to its end: the player's moves by clicking, the opponent's by waiting. */
function playLine(openingId: OpeningId, i: number) {
  const line = OPENINGS[openingId].lines[i];
  if (!line.plies[0].player) wait(REPLY_MS);
  line.plies.forEach((ply, k) => {
    if (!ply.player) return;
    const m = uciToMove(ply.move);
    playMove(m.from, m.to);
    // The opponent answers (or the line ends; the next line starts after NEXT_LINE_MS).
    if (k < line.plies.length - 1) wait(replyDelay(false));
  });
}

describe("LineTrainer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    for (const spy of Object.values(fx)) spy.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("learn mode shows the expected move with its idea; a learn pass gives no tick and no round", () => {
    const { dispatch, onLearned } = setup("italian", 0);
    const first = OPENINGS.italian.lines[0].plies[0];
    expect(screen.getByText("Learn")).toBeInTheDocument();
    expect(screen.getByTestId("prompt").textContent).toContain("play e4");
    expect(screen.getByTestId("prompt").textContent).toContain(first.idea!);
    expect(screen.getAllByTestId("highlight")).toHaveLength(2);
    expect(screen.getByTestId("hint-pulse")).toBeInTheDocument();
    expect(screen.getByTestId("move-current").textContent).toBe("e4");

    playLine("italian", 0);
    expect(onLearned).toHaveBeenCalledWith(lineKey("italian", 0));
    expect(ticked(0)).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();

    // The same line again, now from memory.
    wait(NEXT_LINE_MS);
    expect(screen.getByText("Recall")).toBeInTheDocument();
    expect(screen.queryByTestId("hint-pulse")).toBeNull();
    expect(screen.getByTestId("move-current").textContent).toBe("?");
  });

  it("the opponent's replies are played automatically with their note", () => {
    setup("italian", 1);
    playMove(uciToMove("e2e4").from, uciToMove("e2e4").to);
    wait(replyDelay(false));
    expect(screen.getByTestId("school-feedback").textContent).toContain(OPENINGS.italian.lines[0].plies[1].note!);
    expect(document.querySelector('[data-piece="bp"][data-square="e5"]')).not.toBeNull();
  });

  it("a clean recall of every line dispatches chapterRound exactly once and resets the ticks", () => {
    const { dispatch } = setup("italian", 1);
    playLine("italian", 0);
    expect(ticked(0)).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
    wait(NEXT_LINE_MS);
    playLine("italian", 1);
    expect(actions(dispatch)).toEqual([{ type: "chapterRound", chapterId: "italian" }]);
    expect(ticked(0)).toBe(false);
    expect(ticked(1)).toBe(false);
    wait(NEXT_LINE_MS * 3);
    expect(actions(dispatch)).toHaveLength(1);
  });

  it("a wrong recall move dispatches chapterMistake and restarts the line without a tick", () => {
    const { dispatch } = setup("italian", 1);
    playMove(uciToMove("e2e4").from, uciToMove("e2e4").to);
    wait(replyDelay(false));
    // Expected Nf3; play d2d4 instead.
    playMove(uciToMove("d2d4").from, uciToMove("d2d4").to);
    expect(actions(dispatch)).toEqual([{ type: "chapterMistake", chapterId: "italian" }]);
    expect(screen.getByTestId("school-feedback").textContent).toContain(OPENINGS.italian.lines[0].plies[2].idea!);
    wait(RESTART_MS);
    // Back at the start: the e-pawn is home again.
    expect(document.querySelector('[data-piece="wp"][data-square="e2"]')).not.toBeNull();
    expect(ticked(0)).toBe(false);
    playLine("italian", 0);
    expect(ticked(0)).toBe(true);
  });

  it("Black lines: White moves first by itself; Show me again switches back to learn", () => {
    setup("e4e5", 1);
    expect(screen.getByText("Recall")).toBeInTheDocument();
    wait(REPLY_MS);
    expect(document.querySelector('[data-piece="wp"][data-square="e4"]')).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show me again" }));
    expect(screen.getByText("Learn")).toBeInTheDocument();
    wait(REPLY_MS);
    expect(screen.getByTestId("prompt").textContent).toContain("play e5");
  });
});
