import { describe, expect, it } from "vitest";
import { mulberry32 } from "../puzzles/rng";
import {
  START_FEN,
  createGame,
  fullmoveNumber,
  gameFen,
  gameFromSan,
  gameStatus,
  isInsufficientMaterial,
  legalMoves,
  legalMovesOf,
  moveText,
  moveToUci,
  parseFen,
  parseSan,
  parseSquare,
  parseUci,
  playMove,
  playSan,
  positionKey,
  repetitionCount,
  toSan,
  toUci,
  undoMove,
} from "./index";
import type { Game, Move } from "./index";

const sq = parseSquare;
const mv = (uci: string): Move => {
  const m: Move = { from: sq(uci.slice(0, 2)), to: sq(uci.slice(2, 4)) };
  if (uci.length > 4) m.promotion = uci[4] as Move["promotion"];
  return m;
};
const sanOf = (fen: string, uci: string) => toSan(parseFen(fen), mv(uci));
const statusOf = (game: Game) => gameStatus(game).state;

describe("SAN output", () => {
  it("pawn moves, captures, piece moves", () => {
    expect(sanOf(START_FEN, "e2e4")).toBe("e4");
    expect(sanOf(START_FEN, "g1f3")).toBe("Nf3");
    const pos = "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
    expect(sanOf(pos, "e4d5")).toBe("exd5");
    expect(sanOf(pos, "f1b5")).toBe("Bb5+");
  });

  it("disambiguates by file, then rank, then both", () => {
    // Knights on b1 and f3 both reach d2.
    const knights = "4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1";
    expect(sanOf(knights, "b1d2")).toBe("Nbd2");
    expect(sanOf(knights, "f3d2")).toBe("Nfd2");
    // Rooks on a1 and a5 both reach a3.
    const rooks = "4k3/8/8/R7/8/8/8/R3K3 w - - 0 1";
    expect(sanOf(rooks, "a1a3")).toBe("R1a3");
    expect(sanOf(rooks, "a5a3")).toBe("R5a3");
    // Queens on e4, h4 and h1 all reach e1.
    const queens = "1k6/8/8/8/4Q2Q/8/8/K6Q w - - 0 1";
    expect(sanOf(queens, "h4e1")).toBe("Qh4e1");
    expect(sanOf(queens, "e4e1")).toBe("Qee1");
    expect(sanOf(queens, "h1e1")).toBe("Q1e1");
    // A pinned knight is no rival: no disambiguation.
    const pinned = "4k3/4r3/8/8/8/1N6/4N3/4K3 w - - 0 1";
    expect(sanOf(pinned, "b3d4")).toBe("Nd4");
  });

  it("castling, en passant, promotions, check and mate", () => {
    const castle = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    expect(sanOf(castle, "e1g1")).toBe("O-O");
    expect(sanOf(castle, "e1c1")).toBe("O-O-O");
    expect(sanOf("5k2/8/8/8/8/8/8/4K2R w K - 0 1", "e1g1")).toBe("O-O+");
    expect(sanOf("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5d6")).toBe("exd6");
    const promo = "3r3k/4P3/8/8/8/8/8/K7 w - - 0 1";
    expect(sanOf(promo, "e7e8q")).toBe("e8=Q+");
    expect(sanOf(promo, "e7e8n")).toBe("e8=N");
    expect(sanOf(promo, "e7d8r")).toBe("exd8=R+");
    expect(sanOf("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a8")).toBe("Ra8#");
    expect(sanOf("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2", "d8h4")).toBe("Qh4#");
  });
});

describe("SAN and UCI input", () => {
  it("parses strict and lenient SAN", () => {
    const start = parseFen(START_FEN);
    expect(parseSan(start, "e4")).toEqual(mv("e2e4"));
    expect(parseSan(start, "Nf3")).toEqual(mv("g1f3"));
    expect(parseSan(start, "Ngf3")).toEqual(mv("g1f3"));
    expect(parseSan(start, "Nf3!?")).toEqual(mv("g1f3"));
    expect(parseSan(start, "e5")).toBeNull();
    expect(parseSan(start, "Nd2")).toBeNull();
    expect(parseSan(start, "nonsense")).toBeNull();
    const castle = parseFen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(parseSan(castle, "O-O")).toEqual(mv("e1g1"));
    expect(parseSan(castle, "0-0-0")).toEqual(mv("e1c1"));
    const promo = parseFen("3r3k/4P3/8/8/8/8/8/K7 w - - 0 1");
    expect(parseSan(promo, "e8=N")).toEqual(mv("e7e8n"));
    expect(parseSan(promo, "exd8Q+")).toEqual(mv("e7d8q"));
    expect(parseSan(promo, "e8")).toEqual(mv("e7e8q"));
    const ep = parseFen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
    expect(parseSan(ep, "exd6 e.p.")).toEqual(mv("e5d6"));
    // Ambiguous without disambiguation.
    expect(parseSan(parseFen("4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1"), "Nd2")).toBeNull();
    // bxc6 is a pawn capture, Bxc6 a bishop capture.
    const bc = parseFen("4k3/8/2p5/1P6/8/8/8/4KB2 w - - 0 1");
    expect(parseSan(bc, "bxc6")).toEqual(mv("b5c6"));
    expect(parseSan(bc, "Bxc6")).toBeNull();
  });

  it("parses UCI and writes it back", () => {
    const start = parseFen(START_FEN);
    expect(parseUci(start, "e2e4")).toEqual(mv("e2e4"));
    expect(parseUci(start, "e2e5")).toBeNull();
    expect(parseUci(start, "zz")).toBeNull();
    const promo = parseFen("3r3k/4P3/8/8/8/8/8/K7 w - - 0 1");
    expect(parseUci(promo, "e7e8q")).toEqual(mv("e7e8q"));
    expect(parseUci(promo, "e7e8")).toBeNull();
    expect(toUci(mv("e7d8n"))).toBe("e7d8n");
  });

  it("round-trips every legal move of many random positions", () => {
    const rng = mulberry32(7);
    let checked = 0;
    for (let g = 0; g < 16; g++) {
      let game = createGame();
      for (let ply = 0; ply < 50; ply++) {
        const moves = legalMovesOf(game);
        if (moves.length === 0 || gameStatus(game).state !== "playing") break;
        const sans = moves.map((m) => toSan(game.position, m));
        expect(new Set(sans).size).toBe(moves.length);
        moves.forEach((m, i) => {
          expect(parseSan(game.position, sans[i])).toEqual(m);
          expect(parseUci(game.position, toUci(m))).toEqual(m);
          checked += 1;
        });
        game = playMove(game, moves[Math.floor(rng() * moves.length)]);
      }
    }
    expect(checked).toBeGreaterThan(8000);
  }, 30_000);
});

describe("game", () => {
  it("records moves with SAN and counters", () => {
    let game = createGame();
    game = playMove(game, mv("e2e4"));
    game = playSan(game, "c5");
    game = playSan(game, "Nf3");
    expect(game.moves.map((m) => m.san)).toEqual(["e4", "c5", "Nf3"]);
    expect(game.moves.map((m) => m.uci)).toEqual(["e2e4", "c7c5", "g1f3"]);
    expect(game.moves.map((m) => m.color)).toEqual(["w", "b", "w"]);
    expect(gameFen(game)).toBe("rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2");
    expect(fullmoveNumber(game)).toBe(2);
    expect(moveText(game)).toBe("1. e4 c5 2. Nf3");
    const fromBlack = playSan(createGame("4k3/8/8/8/8/8/8/R3K3 b Q - 3 40"), "Kd7");
    expect(moveText(fromBlack)).toBe("40... Kd7");
    expect(gameFen(fromBlack)).toBe("8/3k4/8/8/8/8/8/R3K3 w Q - 4 41");
  });

  it("throws for illegal moves and promotes to a queen by default", () => {
    const game = createGame();
    expect(() => playMove(game, mv("e2e5"))).toThrow(/Illegal/);
    expect(() => playSan(game, "Ke2")).toThrow();
    const promo = playMove(createGame("7k/4P3/8/8/8/8/8/K7 w - - 0 1"), mv("e7e8"));
    expect(promo.moves[0].san).toBe("e8=Q+");
    const under = playMove(createGame("7k/4P3/8/8/8/8/8/K7 w - - 0 1"), mv("e7e8r"));
    expect(under.moves[0].san).toBe("e8=R+");
  });

  it("undo restores exactly", () => {
    const sans = ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7"];
    const full = gameFromSan(sans);
    for (let n = 0; n <= sans.length; n++) {
      expect(undoMove(full, n)).toEqual(gameFromSan(sans.slice(0, sans.length - n)));
    }
    expect(undoMove(full, 99)).toEqual(createGame());
    expect(undoMove(full, 0)).toBe(full);
    expect(undoMove(full)).toEqual(gameFromSan(sans.slice(0, -1)));
  });
});

describe("game status", () => {
  it("checkmate and stalemate", () => {
    const fools = gameFromSan(["f3", "e5", "g4", "Qh4#"]);
    expect(gameStatus(fools)).toEqual({ state: "checkmate", winner: "b", inCheck: true });
    const stale = createGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(gameStatus(stale)).toEqual({ state: "stalemate", winner: null, inCheck: false });
    const check = gameFromSan(["e4", "f5", "Qh5+"]);
    expect(gameStatus(check)).toEqual({ state: "playing", winner: null, inCheck: true });
  });

  it("threefold repetition of the same position", () => {
    let game = createGame();
    const cycle = ["Nf3", "Nf6", "Ng1", "Ng8"];
    for (const san of cycle) game = playSan(game, san);
    expect(repetitionCount(game)).toBe(2);
    for (const san of cycle.slice(0, 3)) game = playSan(game, san);
    expect(statusOf(game)).toBe("playing");
    game = playSan(game, "Ng8");
    expect(repetitionCount(game)).toBe(3);
    expect(gameStatus(game)).toEqual({ state: "repetition", winner: null, inCheck: false });
  });

  it("repetition needs the same castling rights", () => {
    // After the rook trip the placement equals the start, but neither side may castle short.
    let game = gameFromSan(["Nf3", "Nf6", "Rg1", "Rg8", "Rh1", "Rh8", "Ng1", "Ng8"]);
    expect(game.position.board).toEqual(createGame().position.board);
    for (const san of ["Nf3", "Nf6", "Ng1", "Ng8"]) game = playSan(game, san);
    expect(statusOf(game)).toBe("playing");
    for (const san of ["Nf3", "Nf6", "Ng1", "Ng8"]) game = playSan(game, san);
    expect(statusOf(game)).toBe("repetition");
  });

  it("repetition counts the en passant right only when the capture is possible", () => {
    // 1...d5 allows exd6 e.p.: that position differs from the later ones with the same placement.
    let game = createGame("4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1");
    game = playSan(game, "d5");
    const withEp = positionKey(game.position);
    for (const san of ["Ke2", "Ke7", "Ke1", "Ke8", "Ke2", "Ke7", "Ke1", "Ke8"]) game = playSan(game, san);
    expect(positionKey(game.position)).not.toBe(withEp);
    expect(statusOf(game)).toBe("playing");
    for (const san of ["Ke2", "Ke7", "Ke1", "Ke8"]) game = playSan(game, san);
    expect(statusOf(game)).toBe("repetition");

    // After 1.e4 no black pawn can take en passant, so the ep square does not count.
    let other = createGame("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1");
    other = playSan(other, "e4");
    for (const san of ["Ke7", "Kd1", "Ke8", "Ke1", "Ke7", "Kd1", "Ke8"]) other = playSan(other, san);
    expect(statusOf(other)).toBe("playing");
    other = playSan(other, "Ke1");
    expect(statusOf(other)).toBe("repetition");
  });

  it("fifty-move rule", () => {
    let game = createGame("4k3/8/8/8/8/8/4P3/R3K3 w - - 98 80");
    game = playSan(game, "Ra2");
    expect(statusOf(game)).toBe("playing");
    expect(statusOf(playSan(game, "Kd7"))).toBe("fiftyMoves");
    // A pawn move or a capture resets the clock.
    expect(statusOf(playSan(game, "Kd8"))).toBe("fiftyMoves");
    const reset = playSan(playSan(createGame("4k3/8/8/8/8/8/4P3/R3K3 w - - 99 80"), "e4"), "Kd7");
    expect(statusOf(reset)).toBe("playing");
    // Mate on the hundredth ply is mate.
    const mate = playSan(createGame("6k1/5ppp/8/8/8/8/8/R5K1 w - - 99 80"), "Ra8#");
    expect(statusOf(mate)).toBe("checkmate");
  });

  it("insufficient material", () => {
    const draw = [
      "4k3/8/8/8/8/8/8/4K3 w - - 0 1", // K v K
      "4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", // KB v K
      "4k3/8/8/8/8/8/8/1N2K3 b - - 0 1", // KN v K
      "2b1k3/8/8/8/8/8/8/4KB2 w - - 0 1", // KB v KB, both bishops on light squares
      "4k3/8/8/8/8/8/8/1B2KB2 w - - 0 1", // two bishops, both on light squares
    ];
    for (const fen of draw) {
      expect(isInsufficientMaterial(parseFen(fen))).toBe(true);
      expect(statusOf(createGame(fen))).toBe("insufficientMaterial");
    }
    const play = [
      "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", // pawn
      "4kb2/8/8/8/8/8/8/4KB2 w - - 0 1", // bishops on opposite colours
      "4k1n1/8/8/8/8/8/8/1N2K3 w - - 0 1", // KN v KN
      "4k3/8/8/8/8/8/8/1NB1K3 w - - 0 1", // KBN v K
      "4k3/8/8/8/8/8/8/R3K3 w - - 0 1", // rook
    ];
    for (const fen of play) expect(isInsufficientMaterial(parseFen(fen))).toBe(false);
    // A capture that leaves bare kings ends the game.
    const capture = playSan(createGame("4k3/8/8/8/8/8/4q3/4K3 w - - 0 1"), "Kxe2");
    expect(statusOf(capture)).toBe("insufficientMaterial");
  });
});

describe("complete games", () => {
  const replay = (pgn: string) =>
    gameFromSan(
      pgn
        .replace(/\d+\.(\.\.)?/g, " ")
        .split(/\s+/)
        .filter(Boolean),
    );

  it("Morphy's Opera Game ends in mate", () => {
    const game = replay(
      "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 " +
        "10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#",
    );
    expect(game.moves).toHaveLength(33);
    expect(gameStatus(game)).toEqual({ state: "checkmate", winner: "w", inCheck: true });
  });

  it("the Immortal Game ends in mate", () => {
    const game = replay(
      "1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 " +
        "10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 " +
        "18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7#",
    );
    expect(gameStatus(game)).toEqual({ state: "checkmate", winner: "w", inCheck: true });
    expect(game.moves.map((m) => m.san).join(" ")).toContain("Qxa1+");
  });

  it("Loyd's ten-move stalemate", () => {
    const game = replay(
      "1. e3 a5 2. Qh5 Ra6 3. Qxa5 h5 4. h4 Rah6 5. Qxc7 f6 6. Qxd7+ Kf7 7. Qxb7 Qd3 8. Qxb8 Qh7 9. Qxc8 Kg6 10. Qe6",
    );
    expect(gameStatus(game)).toEqual({ state: "stalemate", winner: null, inCheck: false });
  });

  it("scholar's mate and a legal-move count sanity check", () => {
    const game = replay("1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#");
    expect(gameStatus(game).state).toBe("checkmate");
    expect(legalMoves(game.positions[6]).map(moveToUci)).toContain("h5f7");
  });
});
