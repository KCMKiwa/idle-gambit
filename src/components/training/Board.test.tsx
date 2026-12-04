import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { parseFen, parseSquare } from "@/lib/chess";
import { Board, PIECE_DY, PIECE_GLYPHS } from "./Board";

const pos = parseFen("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1");

describe("Board", () => {
  it("renders pieces with text-presentation glyphs and ★ markers", () => {
    const { container } = render(
      <Board position={pos} markers={[parseSquare("e4"), parseSquare("c1")]} onSquareClick={() => {}} />,
    );
    const pieces = container.querySelectorAll("[data-piece]");
    expect(pieces).toHaveLength(3);
    const bishop = container.querySelector('[data-piece="wb"]');
    expect(bishop?.textContent).toBe(PIECE_GLYPHS.b);
    expect(bishop?.textContent).toBe("♝\uFE0E");
    expect(bishop?.getAttribute("x")).toBe("2.5");
    // Bottom row, nudged down so the bundled font's ink sits in the middle of the square.
    expect(Number(bishop?.getAttribute("y"))).toBeCloseTo(7.5 + PIECE_DY);
    expect(container.querySelector('[data-piece="bk"]')?.getAttribute("fill")).toBe("var(--piece-black)");
    expect(screen.getAllByTestId("marker")).toHaveLength(2);
  });

  it("labels every square for screen readers", () => {
    render(<Board position={pos} markers={[parseSquare("e4")]} selected={parseSquare("c1")} onSquareClick={() => {}} />);
    expect(screen.getAllByRole("button")).toHaveLength(64);
    expect(screen.getByRole("button", { name: "white bishop on c1, selected" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "empty e4, target" })).toBeInTheDocument();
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
  });

  it("draws dots, rings and the hint pulse", () => {
    render(
      <Board
        position={pos}
        dots={[parseSquare("d2"), parseSquare("e8")]}
        ring={{ square: parseSquare("d2"), tone: "good" }}
        pulse={parseSquare("c1")}
      />,
    );
    expect(screen.getAllByTestId("dot")).toHaveLength(2);
    expect(screen.getByTestId("ring-good")).toHaveClass("ig-ring-in");
    expect(screen.getByTestId("hint-pulse")).toHaveClass("ig-hint-pulse");
  });

  it("is a read-only image without buttons when no click handler is given", () => {
    render(<Board position={pos} highlights={[2]} label="Diagram" />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByRole("img", { name: "Diagram" })).toBeInTheDocument();
  });
});
