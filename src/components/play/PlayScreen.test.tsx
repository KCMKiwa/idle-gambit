import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mulberry32 } from "@/lib/puzzles";
import { formatNumber, gameCheckmates, gameReward, type GameAction, type GameState } from "@/lib/game";
import type { Mistake } from "@/lib/bot";
import { BotGame } from "./BotGame";
import { PlayScreen } from "./PlayScreen";
import { MIN_REPLY_MS } from "./view";
import {
  actions,
  clickButton,
  pieceOn,
  sparringState,
  turn,
  uci,
  wait,
  type BotScript,
} from "./test-setup";

const script = vi.hoisted(() => ({ moves: [], hints: [], mistakes: [], botCalls: 0 }) as BotScript);
vi.mock("@/lib/bot", async (importOriginal) => {
  const { scriptedBot } = await import("./test-setup");
  return { ...(await importOriginal<typeof import("@/lib/bot")>()), ...scriptedBot(script) };
});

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

const NOW = 2_000_000;

function setup(state: GameState = sparringState(), paused = false) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const props = { state, dispatch, now: NOW, paused, seed: 11 };
  const utils = render(<PlayScreen {...props} />);
  return { ...utils, dispatch, props };
}

/** Picks a bot and a colour from the cards. */
function startGame(bot = "b400", colour: "White" | "Black" | "Random" = "White") {
  fireEvent.click(screen.getByTestId(`bot-card-${bot}`));
  clickButton(new RegExp(`^${colour}$`));
}

function orientation(container: HTMLElement): string {
  return container.querySelector("[data-board-field]")?.getAttribute("data-orientation") ?? "white";
}

const FOOLS_MATE_BOT = ["f7f6", "g7g5"];

describe("PlayScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(script, { moves: [], hints: [], mistakes: [], botCalls: 0 });
    for (const spy of Object.values(fx)) spy.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows five bot cards in order with locks and requirements", () => {
    setup();
    const cards = screen.getAllByTestId(/^bot-card-/);
    expect(cards.map((c) => c.getAttribute("data-testid"))).toEqual([
      "bot-card-b400",
      "bot-card-b600",
      "bot-card-b800",
      "bot-card-b900",
      "bot-card-b1000",
    ]);
    expect(within(cards[0]).getByText("The Freshman")).toBeInTheDocument();
    expect(within(cards[1]).getByText("The Regular")).toBeInTheDocument();
    expect(within(cards[2]).getByText("The Castellan")).toBeInTheDocument();
    expect(within(cards[0]).getByText("plays roughly like a 400-rated player")).toBeInTheDocument();
    // Title 5: the practice bots and the Castellan's bot are open, the later rivals' bots are locked.
    expect(cards[2]).not.toHaveAttribute("data-locked");
    expect(cards[3]).toHaveAttribute("data-locked");
    expect(cards[3]).toBeDisabled();
    expect(within(cards[3]).getByTestId("bot-requirement").textContent).toBe("Reach Professor Zugzwang first");
    expect(within(cards[4]).getByTestId("bot-requirement").textContent).toBe("Reach The Club Champion first");
    const reward = gameReward(sparringState(), { bot: "b400", mode: "sparring", result: "win", now: NOW }).amount;
    expect(within(cards[0]).getByTestId("bot-reward").textContent).toContain(`Win: +${formatNumber(reward)}`);
  });

  it("shows the reward cooldown and the wins", () => {
    setup(
      sparringState((s) => {
        s.play.sparringRewardAt.b400 = NOW - 60_000 * 5 - 48_000;
        s.play.botWins.b400 = 3;
      }),
    );
    const card = screen.getByTestId("bot-card-b400");
    expect(within(card).getByTestId("bot-reward").textContent).toBe("Full reward again in 4:12");
    expect(within(card).getByTestId("bot-wins").textContent).toBe("Wins: 3");
  });

  it("locks every card while sparring is locked", () => {
    setup(sparringState((s) => (s.lessons.special.mastery = 0)));
    const card = screen.getByTestId("bot-card-b400");
    expect(card).toBeDisabled();
    expect(within(card).getByTestId("bot-requirement").textContent).toContain("Special Moves");
  });

  it("orients the board by the chosen colour; the bot moves first for Black", () => {
    const { container } = setup();
    startGame("b400", "Black");
    expect(orientation(container)).toBe("black");
    expect(screen.getByTestId("game-status").textContent).toContain("is thinking");
    script.moves = ["e2e4"];
    wait(MIN_REPLY_MS - 50);
    expect(pieceOn("e4")).toBeNull();
    wait(100);
    expect(pieceOn("e4")).toBe("white pawn");
    expect(screen.getByTestId("game-status").textContent).toBe("Your move");
  });

  it("orients the board with White at the bottom for White", () => {
    const { container } = setup();
    startGame("b400", "White");
    expect(orientation(container)).toBe("white");
  });

  it("plays a legal move and the bot answers after the delay", () => {
    setup();
    startGame();
    script.moves = ["e7e5"];
    fireEvent.click(screen.getByRole("button", { name: /^white pawn on e2/ }));
    expect(screen.getAllByRole("button", { name: /legal move/ }).map((b) => b.getAttribute("aria-label")).sort()).toEqual([
      "empty e3, legal move",
      "empty e4, legal move",
    ]);
    fireEvent.click(screen.getByRole("button", { name: /^empty e4/ }));
    expect(pieceOn("e4")).toBe("white pawn");
    expect(screen.getByTestId("game-status").textContent).toContain("The Freshman is thinking");
    wait(MIN_REPLY_MS - 100);
    expect(pieceOn("e5")).toBeNull();
    wait(150);
    expect(pieceOn("e5")).toBe("black pawn");
    expect(screen.getByTestId("move-list").textContent).toContain("e4");
    expect(screen.getByTestId("move-list").textContent).toContain("e5");
  });

  it("ignores illegal targets and the bot's pieces", () => {
    setup();
    startGame();
    uci("e2e5");
    expect(pieceOn("e2")).toBe("white pawn");
    fireEvent.click(screen.getByRole("button", { name: /^black pawn on e7/ }));
    expect(screen.queryAllByRole("button", { name: /, selected/ })).toHaveLength(0);
  });

  it("gives three hints per game", () => {
    setup();
    startGame();
    script.hints = ["e2e4", "g1f3", "f1c4"];
    script.moves = ["e7e5", "b8c6", "g8f6"];
    for (const [left, move] of [
      [3, "e2e4"],
      [2, "g1f3"],
      [1, "f1c4"],
    ] as const) {
      const button = screen.getByRole("button", { name: `Hint (${left})` });
      fireEvent.click(button);
      wait(10);
      expect(screen.getAllByTestId("highlight")).toHaveLength(2);
      expect(screen.getByRole("button", { name: `Hint (${left - 1})` })).toBeDisabled();
      turn(move);
    }
    expect(screen.getByRole("button", { name: "Hint (0)" })).toBeDisabled();
    fireEvent.keyDown(window, { key: "h" });
    wait(10);
    expect(screen.queryAllByTestId("highlight")).toHaveLength(0);
  });

  it("H asks for a hint", () => {
    setup();
    startGame();
    script.hints = ["d2d4"];
    fireEvent.keyDown(window, { key: "h" });
    wait(10);
    expect(screen.getByRole("button", { name: "Hint (2)" })).toBeInTheDocument();
  });

  it("take back restores the position before the player's move", () => {
    setup();
    startGame();
    expect(screen.getByRole("button", { name: "Take back" })).toBeDisabled();
    script.moves = ["e7e5"];
    uci("e2e4");
    expect(screen.getByRole("button", { name: "Take back" })).toBeDisabled();
    wait(1000);
    clickButton("Take back");
    expect(pieceOn("e2")).toBe("white pawn");
    expect(pieceOn("e4")).toBeNull();
    expect(pieceOn("e7")).toBe("black pawn");
    expect(pieceOn("e5")).toBeNull();
    expect(screen.getByTestId("move-list").textContent).toBe("No moves yet");
    // Backspace too.
    script.moves = ["d7d5"];
    turn("d2d4");
    fireEvent.keyDown(window, { key: "Backspace" });
    expect(pieceOn("d2")).toBe("white pawn");
    expect(pieceOn("d5")).toBeNull();
  });

  it("a win by checkmate dispatches gameResult once and shows reward and checkmates", () => {
    const state = sparringState();
    const { dispatch } = setup(state);
    startGame();
    script.moves = [...FOOLS_MATE_BOT];
    turn("e2e4");
    turn("d2d4");
    uci("d1h5");
    wait(5000);
    const sent = actions(dispatch);
    expect(sent).toEqual([{ type: "gameResult", bot: "b400", mode: "sparring", result: "win", now: NOW, byCheckmate: true }]);
    expect(screen.getByTestId("result-title").textContent).toBe("CHECKMATE — you win");
    const reward = gameReward(state, { bot: "b400", mode: "sparring", result: "win", now: NOW });
    expect(screen.getByTestId("result-reward").textContent).toContain(`+${formatNumber(reward.amount)} Insight`);
    const mates = Math.floor(gameCheckmates(state, "sparring"));
    expect(mates).toBeGreaterThanOrEqual(10);
    expect(screen.getByTestId("result-checkmates").textContent).toContain(`+${formatNumber(mates)} checkmates`);
    expect(fx.coins).toHaveBeenCalled();
    expect(screen.getByTestId("bot-mood").getAttribute("data-mood")).toBe("sad");
    // Play again: a fresh game against the same bot, same colour.
    clickButton("Play again");
    expect(pieceOn("e2")).toBe("white pawn");
    expect(screen.getByRole("button", { name: "Hint (3)" })).toBeEnabled();
    expect(actions(dispatch)).toHaveLength(1);
  });

  it("being checkmated is a loss without byCheckmate", () => {
    const { dispatch } = setup();
    startGame();
    script.moves = ["e7e5", "d8h4"];
    turn("f2f3");
    turn("g2g4");
    wait(3000);
    expect(actions(dispatch)).toEqual([{ type: "gameResult", bot: "b400", mode: "sparring", result: "loss", now: NOW }]);
    expect(screen.getByTestId("result-title").textContent).toBe("You were checkmated");
    expect(screen.queryByTestId("result-checkmates")).toBeNull();
    expect(fx.shake).toHaveBeenCalledWith(1);
    expect(screen.getByTestId("bot-mood").getAttribute("data-mood")).toBe("happy");
  });

  it("resign asks once and dispatches a loss", () => {
    const { dispatch } = setup();
    startGame();
    clickButton("Resign");
    expect(screen.getByText("Resign this game?")).toBeInTheDocument();
    clickButton("Keep playing");
    expect(dispatch).not.toHaveBeenCalled();
    clickButton("Resign");
    const group = screen.getByRole("group", { name: "Resign this game?" });
    fireEvent.click(within(group).getByRole("button", { name: "Resign" }));
    expect(actions(dispatch)).toEqual([{ type: "gameResult", bot: "b400", mode: "sparring", result: "loss", now: NOW }]);
    expect(screen.getByTestId("result-title").textContent).toBe("You resigned");
    // Other opponent: back to the cards.
    clickButton("Other opponent");
    expect(screen.getByTestId("bot-picker")).toBeInTheDocument();
  });

  it("stalemate is a draw", () => {
    const { dispatch } = setup();
    startGame();
    script.moves = ["a7a5", "a8a6", "h7h5", "a6h6", "f7f6", "e8f7", "d8d3", "d3h7", "f7g6"];
    for (const m of ["e2e3", "d1h5", "h5a5", "h2h4", "a5c7", "c7d7", "d7b7", "b7b8", "b8c8"]) turn(m);
    uci("c8e6");
    wait(3000);
    expect(actions(dispatch)).toEqual([{ type: "gameResult", bot: "b400", mode: "sparring", result: "draw", now: NOW }]);
    expect(screen.getByTestId("result-title").textContent).toBe("Draw by stalemate");
  });

  it("the review lists the mistakes one at a time", () => {
    setup();
    startGame();
    script.moves = ["e7e5", "b8c6"];
    script.mistakes = [
      { ply: 0, san: "e4", bestSan: "d4", bestMove: { from: 11, to: 27 }, swing: 400, kind: "other" },
      { ply: 2, san: "Nf3", bestSan: "Nc3", bestMove: { from: 1, to: 18 }, swing: 350, kind: "hungPiece", square: 21 },
    ] satisfies Mistake[];
    turn("e2e4");
    turn("g1f3");
    clickButton("Resign");
    fireEvent.click(within(screen.getByRole("group", { name: "Resign this game?" })).getByRole("button", { name: "Resign" }));
    wait(50);
    clickButton("Review");
    expect(screen.getByTestId("review-count").textContent).toBe("Mistake 1 of 2");
    expect(screen.getByTestId("review-text").textContent).toBe("1. e4? This lost about 4 pawns of material. Better: 1. d4");
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
    clickButton("Next");
    expect(screen.getByTestId("review-text").textContent).toBe("2. Nf3? left your knight on f3 undefended. Better: 2. Nc3");
    expect(screen.getAllByTestId("highlight")).toHaveLength(2);
    clickButton("Back");
    expect(screen.getByTestId("review-count").textContent).toBe("Mistake 1 of 2");
    clickButton("Back to the result");
    expect(screen.getByTestId("result-card")).toBeInTheDocument();
  });

  it("the review says so when there are no big mistakes", () => {
    setup();
    startGame();
    clickButton("Resign");
    fireEvent.click(within(screen.getByRole("group", { name: "Resign this game?" })).getByRole("button", { name: "Resign" }));
    expect(screen.getByRole("button", { name: "Review (analysing…)" })).toBeInTheDocument();
    clickButton("Review (analysing…)");
    expect(screen.getByTestId("review-analysing")).toBeInTheDocument();
    wait(50);
    expect(screen.getByTestId("review-text").textContent).toBe("No big mistakes found. Well played!");
  });

  it("nothing happens while paused", () => {
    const { rerender, props, dispatch } = setup();
    startGame("b400", "Black");
    script.moves = ["e2e4"];
    rerender(<PlayScreen {...props} paused />);
    wait(3000);
    expect(pieceOn("e4")).toBeNull();
    expect(script.botCalls).toBe(0);
    expect(screen.getByTestId("game-status").textContent).toBe("Paused");
    expect(screen.getByRole("button", { name: "Resign" })).toBeDisabled();
    rerender(<PlayScreen {...props} paused={false} />);
    wait(700);
    expect(pieceOn("e4")).toBe("white pawn");
    rerender(<PlayScreen {...props} paused />);
    fireEvent.click(screen.getByRole("button", { name: /^black pawn on e7/ }));
    expect(screen.queryAllByRole("button", { name: /, selected/ })).toHaveLength(0);
    fireEvent.keyDown(window, { key: "h" });
    wait(50);
    expect(screen.queryAllByTestId("highlight")).toHaveLength(0);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("Esc deselects and is then left to the game", () => {
    setup();
    startGame();
    fireEvent.click(screen.getByRole("button", { name: /^white pawn on e2/ }));
    const first = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(first);
    });
    expect(first.defaultPrevented).toBe(true);
    expect(screen.queryAllByRole("button", { name: /, selected/ })).toHaveLength(0);
    const second = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    window.dispatchEvent(second);
    expect(second.defaultPrevented).toBe(false);
  });
});

describe("BotGame promotion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(script, { moves: [], hints: [], mistakes: [], botCalls: 0 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function promoGame() {
    const dispatch = vi.fn<(a: GameAction) => void>();
    render(
      <BotGame
        state={sparringState()}
        dispatch={dispatch}
        now={NOW}
        paused={false}
        bot="b400"
        playerColor="w"
        mode="sparring"
        rng={mulberry32(1)}
        startFen="8/4P3/8/8/8/8/k7/4K3 w - - 0 1"
      />,
    );
    return dispatch;
  }

  it("a pawn on the last rank opens the picker; the chosen piece is played", () => {
    promoGame();
    uci("e7e8");
    expect(screen.getByTestId("promotion-picker")).toBeInTheDocument();
    expect(pieceOn("e8")).toBeNull();
    clickButton("Knight");
    expect(screen.queryByTestId("promotion-picker")).toBeNull();
    expect(pieceOn("e8")).toBe("white knight");
    expect(screen.getByTestId("move-list").textContent).toContain("e8=N");
  });

  it("Esc closes the picker without a move", () => {
    promoGame();
    uci("e7e8");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("promotion-picker")).toBeNull();
    expect(pieceOn("e7")).toBe("white pawn");
  });
});
