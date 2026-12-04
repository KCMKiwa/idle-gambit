import { describe, expect, it } from "vitest";
import { parseFen, parseSquare, type Move } from "@/lib/chess";
import { describeMove, moveStamps } from "./motion";

const sq = parseSquare;
const move = (from: string, to: string): Move => ({ from: sq(from), to: sq(to) });

function describeIn(fen: string, from: string, to: string, markers: number[] = []) {
  const event = describeMove(parseFen(fen), move(from, to), markers);
  if (!event) throw new Error("no event");
  return event;
}

describe("describeMove", () => {
  it("describes a quiet move", () => {
    const ev = describeIn("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", "c1", "f4");
    expect(ev.piece).toEqual({ type: "b", color: "w" });
    expect(ev.after.board[sq("f4")]).toEqual({ type: "b", color: "w" });
    expect(ev.after.board[sq("c1")]).toBeNull();
    expect(ev).toMatchObject({ hop: false, capture: null, castle: null, promotion: null, check: null, mate: false, star: false });
    expect(ev.forks).toEqual([]);
    expect(moveStamps(ev)).toEqual([]);
  });

  it("returns null when no piece stands on the from square", () => {
    expect(describeMove(parseFen("4k3/8/8/8/8/8/8/4K3 w - - 0 1"), move("a1", "a2"))).toBeNull();
  });

  it("knows a capture and the piece it takes", () => {
    const ev = describeIn("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4", "d5");
    expect(ev.capture).toEqual({ square: sq("d5"), piece: { type: "p", color: "b" }, enPassant: false });
  });

  it("finds the pawn taken en passant on its own square", () => {
    const ev = describeIn("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5", "d6");
    expect(ev.capture).toEqual({ square: sq("d5"), piece: { type: "p", color: "b" }, enPassant: true });
    expect(ev.after.board[sq("d5")]).toBeNull();
  });

  it("knows where the rook goes when castling, on both sides", () => {
    const short = describeIn("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1", "e1", "g1");
    expect(short.castle).toEqual({ rookFrom: sq("h1"), rookTo: sq("f1") });
    expect(moveStamps(short)).toEqual(["CASTLED"]);
    const long = describeIn("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1", "e1", "c1");
    expect(long.castle).toEqual({ rookFrom: sq("a1"), rookTo: sq("d1") });
    // A king step is not castling.
    expect(describeIn("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1", "e1", "f1").castle).toBeNull();
  });

  it("knows a promotion and keeps the pawn as the moving piece", () => {
    const ev = describeIn("8/4P3/8/8/8/8/k7/4K3 w - - 0 1", "e7", "e8");
    expect(ev.promotion).toBe("q");
    expect(ev.piece.type).toBe("p");
    expect(moveStamps(ev)).toEqual(["PROMOTED!"]);
  });

  it("finds the king in check", () => {
    const ev = describeIn("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "a1", "a8");
    expect(ev.check).toBe(sq("e8"));
    expect(ev.mate).toBe(false);
    expect(moveStamps(ev)).toEqual(["CHECK!"]);
  });

  it("tells checkmate from check", () => {
    const ev = describeIn("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1", "a8");
    expect(ev.check).toBe(sq("g8"));
    expect(ev.mate).toBe(true);
    expect(moveStamps(ev)).toEqual(["CHECKMATE!"]);
  });

  it("lists the big pieces a knight forks, and only when there are two", () => {
    const fork = describeIn("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1", "b5", "c7");
    expect(fork.hop).toBe(true);
    expect([...fork.forks].sort((a, b) => a - b)).toEqual([sq("a8"), sq("e8")]);
    expect(moveStamps(fork)).toEqual(["CHECK!", "FORK!"]);
    // One rook attacked is no fork; pawns and minor pieces do not count.
    const single = describeIn("r7/4p3/8/1N6/8/8/k7/4K3 w - - 0 1", "b5", "c7");
    expect(single.forks).toEqual([]);
    // Other pieces never fork here, whatever they attack.
    const queen = describeIn("r3k3/8/8/8/8/8/8/Q3K3 w - - 0 1", "a1", "a4");
    expect(queen.forks).toEqual([]);
  });

  it("notices a move onto a ★", () => {
    expect(describeIn("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", "c1", "f4", [sq("f4")]).star).toBe(true);
    expect(describeIn("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", "c1", "f4", [sq("g5")]).star).toBe(false);
  });
});
