import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { parseFen, parseSquare, type Position } from "@/lib/chess";
import { Board, boardEdgePoint, boardSpriteScale, squarePoint } from "./Board";
import { describeMove, type BoardMotion } from "./motion";

const pos = parseFen("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1");
const sq = parseSquare;

/** The board after `from`→`to` in `fen`, with the motion that animates the move. */
function played(fen: string, from: string, to: string, markers: number[] = []): { position: Position; motion: BoardMotion } {
  const event = describeMove(parseFen(fen), { from: sq(from), to: sq(to) }, markers);
  if (!event) throw new Error("no piece on " + from);
  return { position: event.after, motion: { id: 1, event } };
}

const piece = (container: HTMLElement, id: string, square: string) =>
  container.querySelector(`[data-piece="${id}"][data-square="${square}"]`);

describe("Board", () => {
  it("draws every piece as a pixel sprite on its square and a ★ sprite per marker", () => {
    const { container } = render(<Board position={pos} markers={[sq("e4"), sq("c1")]} onSquareClick={() => {}} />);
    expect(container.querySelectorAll("[data-piece]")).toHaveLength(3);
    const bishop = piece(container, "wb", "c1") as HTMLElement;
    expect(bishop).toBeInTheDocument();
    // c1: third file, bottom row of the grid.
    expect(bishop.style.getPropertyValue("--f")).toBe("2");
    expect(bishop.style.getPropertyValue("--r")).toBe("7");
    // A sprite on a ground shadow, no text glyph.
    expect(bishop.querySelector("svg")).toBeInTheDocument();
    expect(bishop.querySelector(".ig-bd-piece-shadow")).toBeInTheDocument();
    expect(bishop.textContent).toBe("");
    expect(piece(container, "bk", "e8")).toBeInTheDocument();
    const stars = screen.getAllByTestId("marker");
    expect(stars).toHaveLength(2);
    for (const star of stars) expect(star).toHaveClass("ig-bd-star-twinkle");
  });

  it("shows the coordinates on the frame, hidden from screen readers", () => {
    const { container } = render(<Board position={pos} onSquareClick={() => {}} />);
    const ranks = [...container.querySelectorAll(".ig-board-rank")].map((n) => n.textContent);
    const files = [...container.querySelectorAll(".ig-board-file")].map((n) => n.textContent);
    expect(ranks).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
    expect(files).toEqual(["a", "b", "c", "d", "e", "f", "g", "h"]);
    expect(container.querySelector(".ig-board-rank")?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("labels every square for screen readers", () => {
    render(<Board position={pos} markers={[sq("e4")]} selected={sq("c1")} dots={[sq("d2")]} onSquareClick={() => {}} />);
    expect(screen.getAllByRole("button")).toHaveLength(64);
    expect(screen.getByRole("button", { name: "white bishop on c1, selected" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "empty e4, target" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "empty d2, legal move" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "black king on e8" })).toBeInTheDocument();
  });

  it("reports clicks with the square index", () => {
    const onClick = vi.fn();
    render(<Board position={pos} onSquareClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "white bishop on c1" }));
    fireEvent.click(screen.getByRole("button", { name: "empty h8" }));
    expect(onClick.mock.calls).toEqual([[2], [63]]);
  });

  it("moves focus with the arrow keys", () => {
    render(<Board position={pos} onSquareClick={() => {}} />);
    const e1 = screen.getByRole("button", { name: "white king on e1" });
    expect(e1).toHaveAttribute("tabindex", "0");
    e1.focus();
    fireEvent.keyDown(e1, { key: "ArrowUp" });
    expect(screen.getByRole("button", { name: "empty e2" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(screen.getByRole("button", { name: "empty d2" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: "End" });
    expect(screen.getByRole("button", { name: "empty h2" })).toHaveFocus();
  });

  it("draws dots, rings and the hint pulse", () => {
    render(
      <Board
        position={pos}
        dots={[sq("d2"), sq("e8")]}
        ring={{ square: sq("d2"), tone: "good" }}
        pulse={sq("c1")}
      />,
    );
    const dots = screen.getAllByTestId("dot");
    expect(dots).toHaveLength(2);
    // An empty target gets a dot, an occupied one corner marks.
    expect(dots[0]).toHaveClass("ig-bd-dot-empty");
    expect(dots[1]).toHaveClass("ig-bd-dot-piece");
    expect(screen.getByTestId("ring-good")).toHaveClass("ig-ring-in");
    expect(screen.getByTestId("hint-pulse")).toHaveClass("ig-hint-pulse");
  });

  it("is a read-only image without buttons when no click handler is given", () => {
    render(<Board position={pos} highlights={[2]} label="Diagram" />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByRole("img", { name: "Diagram" })).toBeInTheDocument();
    expect(screen.getAllByTestId("highlight")).toHaveLength(1);
  });

  it("bobs the selected piece and shakes the head of the wobbling one", () => {
    const { container, rerender } = render(<Board position={pos} selected={sq("c1")} onSquareClick={() => {}} />);
    const body = () => piece(container, "wb", "c1")?.querySelector(".ig-bd-piece-body");
    expect(body()).toHaveClass("ig-bd-bob");
    expect(piece(container, "wk", "e1")?.querySelector(".ig-bd-piece-body")).not.toHaveClass("ig-bd-bob");

    rerender(<Board position={pos} selected={sq("c1")} wobble={{ square: sq("c1"), n: 1 }} onSquareClick={() => {}} />);
    expect(body()).toHaveClass("ig-bd-no-a");
    rerender(<Board position={pos} selected={sq("c1")} wobble={{ square: sq("c1"), n: 2 }} onSquareClick={() => {}} />);
    expect(body()).toHaveClass("ig-bd-no-b");
    expect(body()).not.toHaveClass("ig-bd-no-a");
  });

  it("shakes once per increment of `shake`", () => {
    const { rerender } = render(<Board position={pos} onSquareClick={() => {}} label="B" />);
    const board = screen.getByRole("group", { name: "B" });
    expect(board.className).not.toMatch(/ig-shake-/);
    rerender(<Board position={pos} shake={1} onSquareClick={() => {}} label="B" />);
    expect(board).toHaveClass("ig-shake-a");
    rerender(<Board position={pos} shake={2} onSquareClick={() => {}} label="B" />);
    expect(board).toHaveClass("ig-shake-b");
  });

  describe("move animation", () => {
    it("slides the moved piece from its old square", () => {
      const { position, motion } = played("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", "c1", "f4");
      const { container } = render(<Board position={position} motion={motion} onSquareClick={() => {}} />);
      const moved = piece(container, "wb", "f4") as HTMLElement;
      expect(moved).toHaveClass("ig-bd-move");
      expect(moved).not.toHaveClass("ig-bd-hop");
      expect(moved).toHaveAttribute("data-moving");
      // Three files left of and three ranks below the target.
      expect(moved.style.getPropertyValue("--mx")).toBe("-3");
      expect(moved.style.getPropertyValue("--my")).toBe("3");
      expect(container.querySelectorAll("[data-moving]")).toHaveLength(1);
      // The labels describe the position after the move.
      expect(screen.getByRole("button", { name: "white bishop on f4" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "empty c1" })).toBeInTheDocument();
    });

    it("makes the knight hop", () => {
      const { position, motion } = played("4k3/8/8/8/8/8/8/1N2K3 w - - 0 1", "b1", "c3");
      const { container } = render(<Board position={position} motion={motion} />);
      expect(piece(container, "wn", "c3")).toHaveClass("ig-bd-move", "ig-bd-hop");
    });

    it("keeps the captured piece as a ghost until the capture lands", () => {
      const { position, motion } = played("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4", "d5");
      const { container } = render(<Board position={position} motion={motion} />);
      const ghost = screen.getByTestId("ghost-captured");
      expect(ghost).toHaveClass("ig-bd-ghost-hold");
      expect(ghost.style.getPropertyValue("--f")).toBe("3");
      expect(ghost.style.getPropertyValue("--r")).toBe("3");
      // The ghost is not a piece of the position.
      expect(container.querySelectorAll("[data-piece]")).toHaveLength(3);
    });

    it("fades the pawn taken en passant on its own square", () => {
      const { position, motion } = played("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5", "d6");
      render(<Board position={position} motion={motion} />);
      const ghost = screen.getByTestId("ghost-captured");
      expect(ghost).toHaveClass("ig-bd-ghost-ep");
      // d5, not the square the capturing pawn lands on.
      expect(ghost.style.getPropertyValue("--f")).toBe("3");
      expect(ghost.style.getPropertyValue("--r")).toBe("3");
    });

    it("slides king and rook when castling", () => {
      const { position, motion } = played("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "e1", "g1");
      const { container } = render(<Board position={position} motion={motion} />);
      const king = piece(container, "wk", "g1") as HTMLElement;
      const rook = piece(container, "wr", "f1") as HTMLElement;
      expect(king).toHaveClass("ig-bd-move");
      expect(rook).toHaveClass("ig-bd-move");
      expect(king.style.getPropertyValue("--mx")).toBe("-2");
      expect(rook.style.getPropertyValue("--mx")).toBe("2");
    });

    it("promotes with a pawn ghost, a flash and a falling crown", () => {
      const { position, motion } = played("8/4P3/8/8/8/8/k7/4K3 w - - 0 1", "e7", "e8");
      const { container } = render(<Board position={position} motion={motion} />);
      expect(piece(container, "wq", "e8")).toHaveClass("ig-bd-promote");
      expect(screen.getByTestId("ghost-pawn").style.getPropertyValue("--my")).toBe("1");
      expect(screen.getByTestId("crown-drop")).toBeInTheDocument();
    });

    it("flashes the square of a king in check", () => {
      const { position, motion } = played("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "a1", "a8");
      const { container } = render(<Board position={position} motion={motion} />);
      const flash = screen.getByTestId("check-flash");
      expect(flash.style.getPropertyValue("--f")).toBe("4");
      expect(flash.style.getPropertyValue("--r")).toBe("0");
      expect(container.querySelector("[data-toppled]")).toBeNull();
    });

    it("topples the mated king", () => {
      const { position, motion } = played("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1", "a8");
      const { container } = render(<Board position={position} motion={motion} />);
      const king = piece(container, "bk", "g8");
      expect(king).toHaveClass("ig-bd-topple", "ig-bd-topple-left");
      expect(king).toHaveAttribute("data-toppled");
      expect(piece(container, "wk", "e1")).not.toHaveClass("ig-bd-topple");
    });

    it("draws a line to every forked piece", () => {
      const { position, motion } = played("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1", "b5", "c7");
      const { container } = render(<Board position={position} motion={motion} />);
      expect(screen.getByTestId("fork-lines").querySelectorAll("g")).toHaveLength(2);
      expect(container.querySelectorAll(".ig-bd-fork-target")).toHaveLength(2);
    });

    it("pops the ★ the move lands on", () => {
      const { position, motion } = played("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", "c1", "f4", [sq("f4"), sq("a3")]);
      render(<Board position={position} motion={motion} markers={[sq("f4"), sq("a3")]} />);
      const [got, other] = screen.getAllByTestId("marker");
      expect(got).toHaveClass("ig-bd-star-got");
      expect(other).toHaveClass("ig-bd-star-twinkle");
    });

    it("restarts the animation for a new motion id only", () => {
      const { position, motion } = played("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", "c1", "f4");
      const { container, rerender } = render(<Board position={position} motion={motion} />);
      const first = piece(container, "wb", "f4");
      rerender(<Board position={position} motion={motion} selected={null} />);
      expect(piece(container, "wb", "f4")).toBe(first);
      rerender(<Board position={position} motion={{ ...motion, id: 2 }} />);
      expect(piece(container, "wb", "f4")).not.toBe(first);
    });

    it("marks the board with the id of the running motion", () => {
      const { position, motion } = played("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", "c1", "f4");
      const { rerender } = render(<Board position={position} motion={motion} label="B" />);
      expect(screen.getByRole("img", { name: "B" })).toHaveAttribute("data-motion", "1");
      rerender(<Board position={position} label="B" />);
      expect(screen.getByRole("img", { name: "B" })).not.toHaveAttribute("data-motion");
    });
  });

  it("has its animations switched off under reduced motion (globals.css)", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const block = css.slice(css.indexOf("BEGIN training"), css.indexOf("/* END training */"));
    expect(block.length).toBeGreaterThan(1000);
    const off = /\{\s*animation: none !important;\s*\}/;
    const media = block.slice(block.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(media).toMatch(/\.ig-board \*/);
    expect(media).toMatch(off);
    const setting = block.slice(block.lastIndexOf("html.reduced-motion .ig-board *"));
    expect(setting).toMatch(off);
    // The move is a FLIP animation: without it the piece simply stands on its target square.
    expect(block).not.toMatch(/\.ig-bd-move\s*\{[^}]*opacity:\s*0/);
  });
});

describe("board geometry helpers", () => {
  function fakeBoard(): HTMLElement {
    const root = document.createElement("div");
    root.innerHTML = '<div class="ig-board-frame"><div data-board-field></div></div>';
    const rect = (left: number, top: number, size: number) =>
      ({ left, top, width: size, height: size, right: left + size, bottom: top + size, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
    (root.querySelector(".ig-board-frame") as HTMLElement).getBoundingClientRect = () => rect(80, 180, 440);
    (root.querySelector("[data-board-field]") as HTMLElement).getBoundingClientRect = () => rect(100, 200, 400);
    return root;
  }

  it("squarePoint is the centre of a square, White at the bottom", () => {
    const root = fakeBoard();
    expect(squarePoint(root, sq("a1"))).toEqual({ x: 125, y: 575 });
    expect(squarePoint(root, sq("h8"))).toEqual({ x: 475, y: 225 });
    expect(squarePoint(null, 0)).toBeNull();
    expect(squarePoint(document.createElement("div"), 0)).toBeNull();
  });

  it("boardEdgePoint lies on the rim of the frame", () => {
    const root = fakeBoard();
    expect(boardEdgePoint(root, "top")).toEqual({ x: 300, y: 180 });
    expect(boardEdgePoint(root, "bottom", 0.25)).toEqual({ x: 200, y: 620 });
    expect(boardEdgePoint(null, "top")).toBeNull();
  });

  it("boardSpriteScale follows the square size in whole pixels", () => {
    // 50 px squares: (50 + 4) / 16 → 3.
    expect(boardSpriteScale(fakeBoard())).toBe(3);
    expect(boardSpriteScale(null)).toBe(1);
  });
});
