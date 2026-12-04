import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type GameAction, type GameState, type RivalId } from "@/lib/game";
import { RivalGame } from "./RivalGame";
import { actions, clickButton, pieceOn, sparringState, turn, uci, wait, type BotScript } from "./test-setup";

const script = vi.hoisted(() => ({ moves: [], hints: [], mistakes: [], botCalls: 0 }) as BotScript);
vi.mock("@/lib/bot", async (importOriginal) => {
  const { scriptedBot } = await import("./test-setup");
  return { ...(await importOriginal<typeof import("@/lib/bot")>()), ...scriptedBot(script) };
});
vi.mock("@/components/fx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/fx")>()),
  prefersReducedMotion: () => false,
}));
vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

const NOW = 3_000_000;

function setup(rivalId: RivalId = "castellan", state: GameState = sparringState()) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const onClose = vi.fn();
  const utils = render(<RivalGame state={state} rivalId={rivalId} dispatch={dispatch} now={NOW} onClose={onClose} seed={5} />);
  return { ...utils, dispatch, onClose };
}

describe("RivalGame", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(script, { moves: [], hints: [], mistakes: [], botCalls: 0 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing for an exam rival", () => {
    const { container } = setup("pete");
    expect(container).toBeEmptyDOMElement();
  });

  it("the pre-game card names the colour and the opening; leaving it dispatches nothing", () => {
    const { dispatch, onClose } = setup("castellan");
    expect(screen.getByTestId("rival-terms").textContent).toBe("Full game · you play White · no hints, no take-backs");
    expect(screen.getByTestId("rival-advice").textContent).toBe("Remember your opening: The Italian Game");
    clickButton("Not yet");
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("Black's advice names both Black openings", () => {
    setup("zug");
    expect(screen.getByTestId("rival-terms").textContent).toContain("you play Black");
    expect(screen.getByTestId("rival-advice").textContent).toBe("Remember your opening: Meeting 1.e4 and Meeting 1.d4");
  });

  it("a win dispatches gameResult then matchResult, without hints or take-backs", () => {
    const { dispatch, onClose } = setup("castellan");
    clickButton("Start");
    expect(screen.getByTestId("rival-game")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Hint/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Take back" })).toBeNull();
    expect(screen.getByRole("button", { name: "Resign" })).toBeInTheDocument();
    script.moves = ["f7f6", "g7g5"];
    turn("e2e4");
    turn("d2d4");
    uci("d1h5");
    wait(3000);
    expect(actions(dispatch)).toEqual([
      { type: "gameResult", bot: "b800", mode: "rival", result: "win", now: NOW, byCheckmate: true },
      { type: "matchResult", rivalId: "castellan", won: true, result: "win", now: NOW },
    ]);
    expect(screen.getByTestId("match-line").textContent).toContain("Tournament Rookie");
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
    clickButton("Continue");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it("as Black the bot opens; being mated loses the match", () => {
    const { dispatch, container } = setup("zug", sparringState((s) => (s.titles = 6)));
    clickButton("Start");
    expect(container.ownerDocument.querySelector("[data-board-field]")?.getAttribute("data-orientation")).toBe("black");
    script.moves = ["e2e4", "g1f3", "f3e5"];
    wait(700);
    expect(pieceOn("e4")).toBe("white pawn");
    // A quick loss: resign.
    clickButton("Resign");
    fireEvent.click(within(screen.getByRole("group", { name: "Resign this game?" })).getByRole("button", { name: "Resign" }));
    expect(actions(dispatch)).toEqual([
      { type: "gameResult", bot: "b900", mode: "rival", result: "loss", now: NOW },
      { type: "matchResult", rivalId: "zug", won: false, result: "loss", now: NOW },
    ]);
    expect(screen.getByTestId("result-title").textContent).toBe("You resigned");
  });

  it("being checkmated is a lost match", () => {
    const { dispatch } = setup("champion", sparringState((s) => (s.titles = 7)));
    clickButton("Start");
    script.moves = ["e7e5", "d8h4"];
    turn("f2f3");
    turn("g2g4");
    wait(2000);
    expect(actions(dispatch)).toEqual([
      { type: "gameResult", bot: "b1000", mode: "rival", result: "loss", now: NOW },
      { type: "matchResult", rivalId: "champion", won: false, result: "loss", now: NOW },
    ]);
    expect(screen.getByTestId("result-title").textContent).toBe("You were checkmated");
  });

  it("stalemate is a draw and a lost match", () => {
    const { dispatch } = setup("castellan");
    clickButton("Start");
    script.moves = ["a7a5", "a8a6", "h7h5", "a6h6", "f7f6", "e8f7", "d8d3", "d3h7", "f7g6"];
    for (const m of ["e2e3", "d1h5", "h5a5", "h2h4", "a5c7", "c7d7", "d7b7", "b7b8", "b8c8"]) turn(m);
    uci("c8e6");
    wait(3000);
    expect(actions(dispatch)).toEqual([
      { type: "gameResult", bot: "b800", mode: "rival", result: "draw", now: NOW },
      { type: "matchResult", rivalId: "castellan", won: false, result: "draw", now: NOW },
    ]);
    expect(screen.getByTestId("result-title").textContent).toBe("Draw by stalemate");
    expect(screen.getByTestId("match-line").textContent).toContain("Match lost");
  });
});
