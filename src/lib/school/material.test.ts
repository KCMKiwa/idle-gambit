import { describe, expect, it } from "vitest";
import { parseFen, uciToMove } from "../chess";
import { bestCapture, material, moveRisk, see } from "./material";

const seeOf = (fen: string, uci: string) => see(parseFen(fen), uciToMove(uci));

describe("material", () => {
  it("counts White minus Black without kings", () => {
    expect(material(parseFen("4k3/8/8/8/8/8/8/4K3 w - - 0 1"))).toBe(0);
    expect(material(parseFen("4k3/pp6/8/8/8/8/8/R3K3 w - - 0 1"))).toBe(3);
    expect(material(parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"))).toBe(0);
  });
});

describe("see", () => {
  it("an undefended piece is won outright", () => {
    expect(seeOf("4k3/8/8/3b4/8/4N3/8/4K3 w - - 0 1", "e3d5")).toBe(3);
  });

  it("a pawn defended by a pawn costs the queen", () => {
    expect(seeOf("4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1", "d1d5")).toBe(-8);
  });

  it("knight for a defended knight is an even trade", () => {
    expect(seeOf("4k3/8/2p5/3n4/8/4N3/8/4K3 w - - 0 1", "e3d5")).toBe(0);
  });

  it("a defended rook taken by a knight still wins two", () => {
    expect(seeOf("4k3/8/2p5/3r4/8/4N3/8/4K3 w - - 0 1", "e3d5")).toBe(2);
  });

  it("x-ray: the rook behind joins after the front rook has captured", () => {
    // Re2xe5 Rxe5 Rxe5: White wins the pawn.
    expect(seeOf("4r1k1/8/8/4p3/8/8/4R3/4R1K1 w - - 0 1", "e2e5")).toBe(1);
    // Without the rook on e1 the same capture loses the exchange.
    expect(seeOf("4r1k1/8/8/4p3/8/8/4R3/6K1 w - - 0 1", "e2e5")).toBe(-4);
  });

  it("x-ray: a queen behind a bishop on the same diagonal", () => {
    // Bb3xd5 Nxd5 Qa2xd5: White wins a pawn.
    expect(seeOf("4k3/8/5n2/3p4/8/1B6/Q7/4K3 w - - 0 1", "b3d5")).toBe(1);
    // Without the queen the bishop is lost for the pawn.
    expect(seeOf("4k3/8/5n2/3p4/8/1B6/8/4K3 w - - 0 1", "b3d5")).toBe(-2);
  });

  it("each side may stop capturing when going on would cost it", () => {
    // Queen takes a pawn defended by a rook: the rook takes back and White has no more attackers.
    expect(seeOf("3rk3/8/8/3p4/8/8/8/3QK3 w - - 0 1", "d1d5")).toBe(-8);
    // A knight attacked twice and defended once by a pawn: Nxe5 dxe5 Nxe5 wins knight and pawn for a knight.
    expect(seeOf("4k3/8/3p4/4n3/2N5/5N2/8/4K3 w - - 0 1", "c4e5")).toBe(1);
  });

  it("a pinned defender does not count", () => {
    // The knight on d7 defends e5 but is pinned to the king by the bishop on b5.
    expect(seeOf("4k3/3n4/8/1B2p3/8/8/8/4R1K1 w - - 0 1", "e1e5")).toBe(1);
    // Without the pin the knight takes back and the rook is lost for a pawn.
    expect(seeOf("4k3/3n4/8/4p3/8/8/8/4R1K1 w - - 0 1", "e1e5")).toBe(-4);
  });

  it("a king may only take back on an undefended square", () => {
    // The pawn on f7 is defended only by the king; the queen is backed up by the bishop on c4.
    expect(seeOf("4k3/5p2/8/8/2B5/8/8/4K2Q w - - 0 1", "h1h5")).toBe(0);
    expect(seeOf("4k3/5p2/8/7Q/2B5/8/8/4K3 w - - 0 1", "h5f7")).toBe(1);
    // Without the bishop the king takes the queen.
    expect(seeOf("4k3/5p2/8/7Q/8/8/8/4K3 w - - 0 1", "h5f7")).toBe(-8);
  });

  it("a quiet move onto an attacked square is negative", () => {
    expect(seeOf("4k3/8/2p5/8/8/8/8/3RK3 w - - 0 1", "d1d5")).toBe(-5);
    expect(seeOf("4k3/8/8/8/8/8/8/3RK3 w - - 0 1", "d1d5")).toBe(0);
  });
});

describe("bestCapture and moveRisk", () => {
  it("finds the capture that wins most", () => {
    const pos = parseFen("4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1");
    const best = bestCapture(pos, "b");
    expect(best?.gain).toBe(3);
  });

  it("moving the attacked knight away removes the risk; staying keeps it", () => {
    const pos = parseFen("4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1");
    expect(moveRisk(pos, uciToMove("e4c3")).net).toBe(0);
    const stay = moveRisk(pos, uciToMove("e1d1"));
    expect(stay.net).toBe(-3);
    expect(stay.threat?.move).toEqual(uciToMove("d5e4"));
  });

  it("an even trade nets zero", () => {
    // Bishop takes the knight, a pawn takes back.
    const pos = parseFen("4k3/8/2p5/3n4/8/8/6B1/4K3 w - - 0 1");
    expect(moveRisk(pos, uciToMove("g2d5")).net).toBe(0);
  });
});
