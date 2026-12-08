import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PIECE_SPRITES, spriteKeys, type Palette, type SpriteData } from "@/components/art";
import {
  ARENA_PIECE_KINDS,
  ARENA_SQUARE,
  ArenaBoard,
  ArenaPiece,
  BRILLIANT_MOVE_TEXT,
  BlunderTag,
  BrilliantMoveStamp,
  CLOCK_LOW_MS,
  CaptureBurst,
  CheckRing,
  ChessClock,
  CoachBoard,
  CoinFly,
  DAMAGE_POP_MS,
  CAPTURE_BURST_MS,
  COIN_FLY_MS,
  KING_TOPPLE_MS,
  DamagePop,
  GUARD_BAR_WIDTH,
  GoldenKnightSprite,
  HAND_CURSOR_OPEN,
  HAND_CURSOR_STRIKE,
  KIND_LETTER,
  KingTopple,
  MATE_STAMP_MS,
  MAX_CAPTURE_CHIPS,
  MAX_STACKED_BOARDS,
  MAX_TRAIL_POINTS,
  MateStamp,
  SweepTrail,
  clockState,
  formatClock,
  frameWidth,
  guardTone,
  handCursor,
  lungeVector,
  pieceScale,
  squareCenter,
  squareFileRank,
  squareOrigin,
  usePlayCount,
  type ReplayKey,
} from "@/components/factory/art";
import {
  CLOCK_FLAG,
  CLOCK_FLAG_PALETTE,
  FLASH_PALETTE,
  GOLD_PIECE_PALETTE,
  HAND_OPEN,
  HAND_PALETTE,
  HAND_STRIKE,
  SHIELD,
  SHIELD_GREY_PALETTE,
  SHIELD_PALETTE,
} from "./boardArt";
import { BoardGallery } from "./BoardGallery";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.documentElement.classList.remove("reduced-motion");
});

function reduceMotion() {
  document.documentElement.classList.add("reduced-motion");
}

function expectWellFormed(name: string, data: SpriteData, palette: Palette, w: number, h: number) {
  expect(data.w, `${name} width`).toBe(w);
  expect(data.h, `${name} height`).toBe(h);
  expect(data.rows, `${name} rows`).toHaveLength(h);
  for (const row of data.rows) expect(row, `${name} row`).toHaveLength(w);
  for (const key of spriteKeys(data)) expect(palette[key], `${name} key "${key}"`).toMatch(/^#[0-9a-f]{6}$/);
}

describe("board geometry", () => {
  it("puts a1 bottom-left and h8 top-right, White at the bottom", () => {
    expect(squareFileRank(0)).toEqual({ file: 0, rank: 0 });
    expect(squareFileRank(63)).toEqual({ file: 7, rank: 7 });
    expect(squareFileRank(12)).toEqual({ file: 4, rank: 1 });
    expect(squareFileRank(99)).toEqual({ file: 7, rank: 7 });
    expect(squareOrigin(0, 72)).toEqual({ x: 0, y: 504 });
    expect(squareOrigin(63, 72)).toEqual({ x: 504, y: 0 });
    expect(squareCenter(60, 72)).toEqual({ x: 324, y: 36 });
  });

  it("scales pieces to whole pixels and frames by a quarter square", () => {
    expect(pieceScale(ARENA_SQUARE)).toBe(3);
    expect(pieceScale(64)).toBe(2);
    expect(pieceScale(8)).toBe(1);
    expect(frameWidth(72)).toBe(18);
    expect(frameWidth(8)).toBe(10);
  });

  it("colours the guard bar by the share left", () => {
    expect(guardTone(10, 10)).toBe("high");
    expect(guardTone(6, 10)).toBe("high");
    expect(guardTone(5, 10)).toBe("mid");
    expect(guardTone(3, 10)).toBe("mid");
    expect(guardTone(2, 10)).toBe("low");
    expect(guardTone(1, 0)).toBe("low");
  });

  it("formats the clock as m:ss.t and never negative", () => {
    expect(formatClock(47_300)).toBe("0:47.3");
    expect(formatClock(63_490)).toBe("1:03.4");
    expect(formatClock(8_400)).toBe("0:08.4");
    expect(formatClock(-5)).toBe("0:00.0");
    expect(formatClock(Number.NaN)).toBe("0:00.0");
  });

  it("lunges a short step towards the target", () => {
    expect(lungeVector(12, 12, 72)).toEqual({ x: 0, y: 0 });
    const up = lungeVector(12, 20, 72);
    expect(up).toEqual({ x: 0, y: -27 });
    const right = lungeVector(0, 1, 72);
    expect(right.x).toBe(27);
    const far = lungeVector(0, 63, 72);
    expect(Math.hypot(far.x, far.y)).toBeLessThanOrEqual(72 * 0.38 + 1);
  });

  it("maps every kind to a piece sprite", () => {
    for (const kind of ARENA_PIECE_KINDS) expect(PIECE_SPRITES[KIND_LETTER[kind]], kind).toBeDefined();
  });

  it("draws well-formed sprites", () => {
    expectWellFormed("shield", SHIELD, SHIELD_PALETTE, 10, 12);
    expectWellFormed("grey shield", SHIELD, SHIELD_GREY_PALETTE, 10, 12);
    expectWellFormed("open hand", HAND_OPEN, HAND_PALETTE, 16, 16);
    expectWellFormed("strike hand", HAND_STRIKE, HAND_PALETTE, 16, 16);
    expectWellFormed("clock flag", CLOCK_FLAG, CLOCK_FLAG_PALETTE, 8, 9);
    for (const kind of ARENA_PIECE_KINDS) {
      const s = PIECE_SPRITES[KIND_LETTER[kind]];
      expectWellFormed(`gold ${kind}`, s, GOLD_PIECE_PALETTE, 16, 16);
      expectWellFormed(`flash ${kind}`, s, FLASH_PALETTE, 16, 16);
    }
  });

  it("keeps every effect short", () => {
    for (const ms of [DAMAGE_POP_MS, CAPTURE_BURST_MS, COIN_FLY_MS, KING_TOPPLE_MS]) expect(ms).toBeLessThanOrEqual(600);
    expect(MATE_STAMP_MS).toBeLessThanOrEqual(1200);
  });
});

describe("usePlayCount", () => {
  function Probe({ k }: { k: ReplayKey }) {
    return <span data-testid="count">{usePlayCount(k)}</span>;
  }

  it("counts key changes from mount", () => {
    const { rerender } = render(<Probe k={5} />);
    expect(screen.getByTestId("count")).toHaveTextContent("0");
    rerender(<Probe k={5} />);
    expect(screen.getByTestId("count")).toHaveTextContent("0");
    rerender(<Probe k={6} />);
    expect(screen.getByTestId("count")).toHaveTextContent("1");
    rerender(<Probe k={7} />);
    expect(screen.getByTestId("count")).toHaveTextContent("2");
  });
});

describe("ArenaBoard", () => {
  it("draws a 576 px board with coordinates and its children", () => {
    const { container } = render(
      <ArenaBoard label="Your board">
        <span data-testid="child" />
      </ArenaBoard>,
    );
    const squares = screen.getByRole("group", { name: "Your board" });
    expect(squares).toHaveStyle({ width: "576px", height: "576px" });
    expect(screen.getByTestId("child")).toBeInTheDocument();
    expect(container.querySelector(".ig-bd4-files")).toHaveTextContent("abcdefgh");
    expect(container.querySelector(".ig-bd4-ranks")).toHaveTextContent("87654321");
    expect(screen.queryByTestId("arena-stack")).toBeNull();
    expect(screen.queryByTestId("arena-simul")).toBeNull();
    expect(screen.getByTestId("arena-board")).not.toHaveAttribute("data-danger");
  });

  it("drops the coordinates on a thin frame", () => {
    const { container } = render(<ArenaBoard squareSize={8} />);
    expect(container.querySelector(".ig-bd4-coords")).toBeNull();
  });

  it("stacks boards behind a simul, capped, with a ×N plate", () => {
    const { rerender } = render(<ArenaBoard simul={2} />);
    expect(screen.getAllByTestId("arena-stack")).toHaveLength(1);
    expect(screen.getByTestId("arena-simul")).toHaveTextContent("×2");
    rerender(<ArenaBoard simul={9} />);
    expect(screen.getAllByTestId("arena-stack")).toHaveLength(MAX_STACKED_BOARDS);
    expect(screen.getByTestId("arena-simul")).toHaveTextContent("×9");
  });

  it("marks a boss fight", () => {
    render(<ArenaBoard danger />);
    expect(screen.getByTestId("arena-board")).toHaveClass("ig-bd4-danger");
    expect(screen.getByTestId("arena-board")).toHaveAttribute("data-danger", "true");
  });

  it("flashes on a new flashKey, not at mount and not under reduced motion", () => {
    const { rerender } = render(<ArenaBoard flashKey={1} />);
    expect(screen.queryByTestId("arena-flash")).toBeNull();
    rerender(<ArenaBoard flashKey={2} />);
    expect(screen.getByTestId("arena-flash")).toBeInTheDocument();
    act(() => reduceMotion());
    rerender(<ArenaBoard flashKey={3} />);
    expect(screen.queryByTestId("arena-flash")).toBeNull();
  });
});

describe("ArenaPiece", () => {
  it("places the piece on its square and names it", () => {
    render(<ArenaPiece kind="knight" color="white" square={1} />);
    const piece = screen.getByRole("img", { name: "white knight" });
    expect(piece).toHaveAttribute("data-square", "1");
    expect(piece.style.transform).toBe("translate(72px, 504px)");
    expect(piece.style.getPropertyValue("--ps")).toBe("48px");
  });

  it("shows the guard bar of a damaged black piece with its tone", () => {
    const { rerender } = render(<ArenaPiece kind="pawn" color="black" square={52} hp={10} maxHp={10} />);
    expect(screen.queryByTestId("guard-bar")).toBeNull();
    rerender(<ArenaPiece kind="pawn" color="black" square={52} hp={5} maxHp={10} />);
    const bar = screen.getByTestId("guard-bar");
    expect(bar).toHaveAttribute("data-tone", "mid");
    expect(bar).toHaveStyle({ width: `${GUARD_BAR_WIDTH}px` });
    expect((bar.firstElementChild as HTMLElement).style.transform).toBe("scaleX(0.5)");
    rerender(<ArenaPiece kind="pawn" color="white" square={12} hp={5} maxHp={10} />);
    expect(screen.queryByTestId("guard-bar")).toBeNull();
  });

  it("shows golden, guarded, exposed and promoted states", () => {
    const { rerender } = render(<ArenaPiece kind="pawn" color="black" square={33} golden promoted />);
    expect(screen.getByRole("img", { name: "golden black pawn" })).toHaveClass("ig-bd4-golden");
    expect(screen.getByTestId("piece-shimmer")).toBeInTheDocument();
    expect(screen.getByTestId("piece-crown")).toBeInTheDocument();
    rerender(<ArenaPiece kind="king" color="black" square={60} guarded promoted />);
    expect(screen.getByTestId("piece-shield")).toBeInTheDocument();
    expect(screen.queryByTestId("piece-crown")).toBeNull();
    expect(screen.queryByTestId("piece-mate")).toBeNull();
    rerender(<ArenaPiece kind="king" color="black" square={60} exposed />);
    expect(screen.getByTestId("piece-mate")).toHaveTextContent("MATE!");
    expect(screen.getByTestId("arena-piece")).toHaveClass("ig-bd4-exposed");
  });

  it("replays the hit on every hitKey by switching classes", () => {
    const { container, rerender } = render(<ArenaPiece kind="rook" color="black" square={63} hitKey={0} />);
    const body = () => container.querySelector(".ig-bd4-body") as HTMLElement;
    expect(body().className).not.toMatch(/ig-bd4-hit-/);
    expect(container.querySelector(".ig-bd4-flashsprite")).toBeNull();
    rerender(<ArenaPiece kind="rook" color="black" square={63} hitKey={1} />);
    expect(body()).toHaveClass("ig-bd4-hit-a");
    expect(container.querySelector(".ig-bd4-flashsprite")).not.toBeNull();
    rerender(<ArenaPiece kind="rook" color="black" square={63} hitKey={2} />);
    expect(body()).toHaveClass("ig-bd4-hit-b");
  });

  it("lunges towards a target and replays it with bumpKey", () => {
    const { container, rerender } = render(<ArenaPiece kind="pawn" color="white" square={12} />);
    const lunge = () => container.querySelector(".ig-bd4-lunge") as HTMLElement;
    expect(lunge().className).not.toMatch(/ig-bd4-bump-/);
    rerender(<ArenaPiece kind="pawn" color="white" square={12} bumpToward={20} bumpKey={1} />);
    expect(lunge()).toHaveClass("ig-bd4-bump-a");
    expect(screen.getByTestId("arena-piece").style.getPropertyValue("--by")).toBe("-27px");
    rerender(<ArenaPiece kind="pawn" color="white" square={12} bumpToward={20} bumpKey={2} />);
    expect(lunge()).toHaveClass("ig-bd4-bump-b");
  });

  it("glides by moving its transform", () => {
    const { rerender } = render(<ArenaPiece kind="pawn" color="white" square={12} />);
    rerender(<ArenaPiece kind="pawn" color="white" square={20} />);
    expect(screen.getByTestId("arena-piece").style.transform).toBe("translate(288px, 360px)");
  });

  it("drops hit, lunge and shimmer under reduced motion", () => {
    reduceMotion();
    const { container, rerender } = render(<ArenaPiece kind="pawn" color="black" square={33} golden hitKey={0} />);
    rerender(<ArenaPiece kind="pawn" color="black" square={33} golden hitKey={1} bumpToward={25} bumpKey={1} />);
    expect(container.querySelector(".ig-bd4-hit-a")).toBeNull();
    expect(container.querySelector(".ig-bd4-bump-a")).toBeNull();
    expect(container.querySelector(".ig-bd4-flashsprite")).toBeNull();
    expect(screen.queryByTestId("piece-shimmer")).toBeNull();
  });
});

describe("board effects", () => {
  it("starts the check ring as far along as the time already gone", () => {
    const { rerender } = render(<CheckRing square={63} totalMs={2500} msLeft={2000} />);
    const ring = screen.getByTestId("check-ring");
    expect(ring).toHaveTextContent("CHECK!");
    expect(ring.style.getPropertyValue("--check-ms")).toBe("2500ms");
    expect(ring.style.getPropertyValue("--check-delay")).toBe("-500ms");
    rerender(<CheckRing square={63} totalMs={2500} msLeft={1000} />);
    expect(screen.getByTestId("check-ring").style.getPropertyValue("--check-delay")).toBe("-500ms");
    rerender(<CheckRing square={63} totalMs={2500} msLeft={2500} checkKey={2} />);
    expect(screen.getByTestId("check-ring").style.getPropertyValue("--check-delay")).toBe("-0ms");
    expect(screen.queryByTestId("check-bar")).toBeNull();
  });

  it("shows a still ring and a time bar under reduced motion", () => {
    reduceMotion();
    const { rerender } = render(<CheckRing square={63} totalMs={2000} msLeft={2000} />);
    expect(screen.getByTestId("check-ring")).toHaveClass("ig-bd4-still");
    rerender(<CheckRing square={63} totalMs={2000} msLeft={500} />);
    expect((screen.getByTestId("check-bar").firstElementChild as HTMLElement).style.transform).toBe("scaleX(0.25)");
  });

  it("pops numbers in every variant", () => {
    const { rerender, container } = render(<DamagePop square={36} amount="12" />);
    expect(screen.getByTestId("damage-pop")).toHaveTextContent("12");
    expect(screen.getByTestId("damage-pop")).toHaveAttribute("data-variant", "normal");
    rerender(<DamagePop square={36} amount="40" variant="brilliant" />);
    expect(screen.getByTestId("damage-pop")).toHaveTextContent("40!!");
    rerender(<DamagePop square={36} amount="1.2K" variant="gold" />);
    expect(screen.getByTestId("damage-pop")).toHaveTextContent("+1.2K");
    rerender(<DamagePop square={36} amount="9" variant="blocked" />);
    expect(screen.getByTestId("damage-pop")).not.toHaveTextContent("9");
    expect(container.querySelector("svg, canvas, img, span span")).not.toBeNull();
  });

  it("caps the chips of a capture burst and skips it under reduced motion", () => {
    const { container, unmount } = render(<CaptureBurst square={36} kind="queen" count={40} seed="a" />);
    expect(screen.getByTestId("capture-burst")).toBeInTheDocument();
    expect(container.querySelectorAll(".ig-fa-chip")).toHaveLength(MAX_CAPTURE_CHIPS);
    unmount();
    reduceMotion();
    render(<CaptureBurst square={36} kind="queen" seed="a" />);
    expect(screen.queryByTestId("capture-burst")).toBeNull();
  });

  it("keeps a capture burst's pattern for its seed", () => {
    const first = render(<CaptureBurst square={36} kind="rook" seed="x" golden />).container.innerHTML;
    const again = render(<CaptureBurst square={36} kind="rook" seed="x" golden />).container.innerHTML;
    expect(again).toBe(first);
  });

  it("flies a coin along its arc, not under reduced motion", () => {
    const { unmount } = render(<CoinFly from={{ x: 10, y: 20 }} to={{ x: 110, y: -30 }} arc={40} />);
    const coin = screen.getByTestId("coin-fly");
    expect(coin.style.getPropertyValue("--cx")).toBe("100px");
    expect(coin.style.getPropertyValue("--cy")).toBe("-50px");
    expect(coin.style.getPropertyValue("--arc")).toBe("-40px");
    expect(coin.style.getPropertyValue("--coin-ms")).toBe(`${COIN_FLY_MS}ms`);
    unmount();
    reduceMotion();
    render(<CoinFly from={{ x: 0, y: 0 }} to={{ x: 1, y: 1 }} />);
    expect(screen.queryByTestId("coin-fly")).toBeNull();
  });

  it("topples the king, at once under reduced motion", () => {
    const { unmount } = render(<KingTopple square={60} />);
    expect(screen.getByRole("img", { name: "black king, mated" })).not.toHaveClass("ig-bd4-still");
    unmount();
    reduceMotion();
    render(<KingTopple square={60} color="white" />);
    expect(screen.getByRole("img", { name: "white king, mated" })).toHaveClass("ig-bd4-still");
  });

  it("stamps CHECKMATE! with the gain on a new playKey", () => {
    const { container, rerender } = render(<MateStamp playKey={0} gain="+4" />);
    expect(screen.queryByTestId("mate-stamp")).toBeNull();
    rerender(<MateStamp playKey={1} gain="+4" />);
    expect(screen.getByRole("img", { name: "CHECKMATE!" })).toBeInTheDocument();
    expect(screen.getByTestId("mate-gain")).toHaveTextContent("+4");
    expect(container.querySelector(".ig-bd4-mate-rays")).not.toBeNull();
    rerender(<MateStamp playKey={2} gain="+25" immortal />);
    expect(screen.getByRole("img", { name: "IMMORTAL!!!" })).toBeInTheDocument();
    expect(container.querySelectorAll(".ig-bd4-mate-letter")).toHaveLength("IMMORTAL!!!".length);
    expect(screen.getByTestId("mate-stamp")).toHaveAttribute("data-immortal", "true");
  });

  it("holds the stamp still without rays under reduced motion", () => {
    reduceMotion();
    const { container, rerender } = render(<MateStamp playKey={0} />);
    rerender(<MateStamp playKey={1} />);
    expect(screen.getByTestId("mate-stamp")).toHaveClass("ig-bd4-still");
    expect(container.querySelector(".ig-bd4-mate-rays")).toBeNull();
  });

  it("says BRILLIANT MOVE!! for a Brilliant hit", () => {
    const { rerender } = render(<BrilliantMoveStamp playKey={0} />);
    rerender(<BrilliantMoveStamp playKey={1} />);
    expect(screen.getByTestId("brilliant-stamp")).toHaveTextContent(BRILLIANT_MOVE_TEXT);
  });
});

describe("ChessClock", () => {
  it("reads normal, low and fallen", () => {
    expect(clockState(CLOCK_LOW_MS)).toBe("normal");
    expect(clockState(CLOCK_LOW_MS - 1)).toBe("low");
    expect(clockState(0)).toBe("fallen");
    expect(clockState(30_000, true)).toBe("fallen");
    const { rerender } = render(<ChessClock msLeft={47_300} />);
    expect(screen.getByRole("timer", { name: "Clock 0:47.3" })).toBeInTheDocument();
    expect(screen.getByTestId("chess-clock")).toHaveAttribute("data-state", "normal");
    expect(screen.queryByTestId("clock-flag")).toBeNull();
    rerender(<ChessClock msLeft={8_400} />);
    expect(screen.getByTestId("chess-clock")).toHaveAttribute("data-state", "low");
    rerender(<ChessClock msLeft={3_000} fallen />);
    expect(screen.getByRole("timer", { name: "Flag fell" })).toBeInTheDocument();
    expect(screen.getByTestId("clock-digits")).toHaveTextContent("0:00.0");
    expect(screen.getByTestId("clock-flag")).toBeInTheDocument();
  });

  it("burns and shakes on every burnKey", () => {
    const { rerender } = render(<ChessClock msLeft={20_000} burnKey={0} />);
    expect(screen.queryByTestId("clock-burn")).toBeNull();
    rerender(<ChessClock msLeft={15_000} burnKey={1} />);
    expect(screen.getByTestId("clock-burn")).toHaveTextContent("−5 s");
    expect(screen.getByTestId("chess-clock")).toHaveClass("ig-bd4-shake-a");
    rerender(<ChessClock msLeft={10_000} burnKey={2} burnText="−3 s" />);
    expect(screen.getByTestId("clock-burn")).toHaveTextContent("−3 s");
    expect(screen.getByTestId("chess-clock")).toHaveClass("ig-bd4-shake-b");
  });

  it("does not shake under reduced motion", () => {
    reduceMotion();
    const { rerender } = render(<ChessClock msLeft={20_000} burnKey={0} />);
    rerender(<ChessClock msLeft={0} burnKey={1} />);
    expect(screen.getByTestId("chess-clock").className).not.toMatch(/shake/);
    expect(screen.getByTestId("clock-burn")).toHaveClass("ig-bd4-still");
    expect(screen.getByTestId("clock-flag")).toHaveClass("ig-bd4-still");
  });
});

describe("CoachBoard", () => {
  it("shows a coach with pieces and progress, and stamps a win", () => {
    const { container, rerender } = render(<CoachBoard progress={0.5} winKey={0} />);
    expect(screen.getByRole("img", { name: "Coach board, 50 %" })).toHaveAttribute("data-state", "active");
    expect(container.querySelectorAll(".ig-bd4-coach-piece")).toHaveLength(3);
    expect(screen.getByTestId("coach-progress").style.transform).toBe("scaleX(0.5)");
    expect(screen.queryByTestId("coach-win")).toBeNull();
    rerender(<CoachBoard progress={2} winKey={1} />);
    expect(screen.getByTestId("coach-win")).toHaveTextContent("#");
    expect(screen.getByTestId("coach-progress").style.transform).toBe("scaleX(1)");
  });

  it("shows a free seat and a locked tile", () => {
    const { rerender } = render(<CoachBoard state="empty" />);
    expect(screen.getByRole("img", { name: "Free coach seat" })).toHaveTextContent("+");
    rerender(<CoachBoard state="locked" />);
    expect(screen.getByRole("img", { name: "Locked" })).toHaveAttribute("data-state", "locked");
    expect(screen.queryByTestId("coach-progress")).toBeNull();
  });

  it("holds the win stamp still under reduced motion", () => {
    reduceMotion();
    const { rerender } = render(<CoachBoard winKey={0} />);
    rerender(<CoachBoard winKey={1} />);
    expect(screen.getByTestId("coach-win")).toHaveClass("ig-bd4-still");
  });
});

describe("hand cursor and trail", () => {
  it("builds pixel cursors with a pointer fallback", () => {
    expect(HAND_CURSOR_OPEN).toMatch(/^url\("data:image\/svg\+xml,.+"\) 16 4, pointer$/);
    expect(HAND_CURSOR_STRIKE).toMatch(/^url\("data:image\/svg\+xml,.+"\) 18 6, pointer$/);
    expect(handCursor(false)).toBe(HAND_CURSOR_OPEN);
    expect(handCursor(true)).toBe(HAND_CURSOR_STRIKE);
  });

  it("draws at most the last trail points, newest biggest", () => {
    const points = Array.from({ length: 12 }, (_, i) => ({ x: i * 10, y: 5, id: i }));
    const { container } = render(<SweepTrail points={points} />);
    const dots = container.querySelectorAll<HTMLElement>(".ig-bd4-trail-dot");
    expect(dots).toHaveLength(MAX_TRAIL_POINTS);
    expect(dots[dots.length - 1].style.width).toBe("14px");
    expect(parseFloat(dots[0].style.width)).toBeLessThan(14);
  });

  it("draws no trail when empty or under reduced motion", () => {
    const { unmount } = render(<SweepTrail points={[]} />);
    expect(screen.queryByTestId("sweep-trail")).toBeNull();
    unmount();
    reduceMotion();
    render(<SweepTrail points={[{ x: 1, y: 1, id: 1 }]} />);
    expect(screen.queryByTestId("sweep-trail")).toBeNull();
  });
});

describe("board incidents", () => {
  it("hops the Golden Knight to a new square", () => {
    const { container, rerender } = render(<GoldenKnightSprite square={18} label="Golden Knight: hit it" />);
    expect(screen.getByRole("img", { name: "Golden Knight: hit it" })).toHaveAttribute("data-square", "18");
    expect(container.querySelectorAll(".ig-bd4-spark")).toHaveLength(3);
    expect(container.querySelector(".ig-bd4-hop-a")).toBeNull();
    rerender(<GoldenKnightSprite square={35} />);
    expect(container.querySelector(".ig-bd4-hop-a")).not.toBeNull();
    rerender(<GoldenKnightSprite square={18} />);
    expect(container.querySelector(".ig-bd4-hop-b")).not.toBeNull();
  });

  it("keeps the Golden Knight still under reduced motion", () => {
    reduceMotion();
    const { container, rerender } = render(<GoldenKnightSprite square={18} />);
    rerender(<GoldenKnightSprite square={35} />);
    expect(container.querySelector(".ig-bd4-hop-a")).toBeNull();
    expect(container.querySelector(".ig-bd4-spark")).toBeNull();
  });

  it("drains the blunder bar from the time left at mount", () => {
    const { rerender } = render(<BlunderTag square={27} totalMs={4000} msLeft={3000} />);
    const tag = screen.getByTestId("blunder-tag");
    expect(tag).toHaveTextContent("?!");
    expect(tag.style.getPropertyValue("--blunder-ms")).toBe("4000ms");
    expect(tag.style.getPropertyValue("--blunder-delay")).toBe("-1000ms");
    rerender(<BlunderTag square={27} totalMs={4000} msLeft={4000} blunderKey={2} />);
    expect(screen.getByTestId("blunder-tag").style.getPropertyValue("--blunder-delay")).toBe("-0ms");
  });

  it("shows the blunder time left as a still bar under reduced motion", () => {
    reduceMotion();
    render(<BlunderTag square={27} totalMs={4000} msLeft={1000} />);
    const tag = screen.getByTestId("blunder-tag");
    expect(tag).toHaveClass("ig-bd4-still");
    expect((tag.querySelector(".ig-bd4-blunder-bar > span") as HTMLElement).style.transform).toBe("scaleX(0.25)");
  });
});

describe("BoardGallery", () => {
  it("renders every section and plays its demos", () => {
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { container } = render(<BoardGallery />);
    for (const id of ["early", "mid", "boss", "pieces", "effects", "clock", "coaches", "incidents"]) {
      expect(container.querySelector(`[data-gallery="${id}"]`), id).not.toBeNull();
    }
    for (const id of ["g-hit", "g-bump", "g-move", "g-pop", "g-capture", "g-mate", "g-immortal", "g-check", "g-blunder", "g-burn", "g-coach-win"]) {
      act(() => {
        fireEvent.click(screen.getByTestId(id));
      });
    }
    expect(screen.getAllByTestId("mate-stamp").length).toBeGreaterThan(0);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId("board-gallery")).toBeInTheDocument();
  });
});
