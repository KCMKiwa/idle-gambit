import { isSquareName, makePiece, parseSquare, squareAt, squareName } from "./squares";
import type { Color, Piece, PieceType, Position } from "./types";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const PIECE_LETTERS = "pnbrqk";

/** Parses the first four FEN fields; halfmove and fullmove counters are optional and ignored. */
export function parseFen(fen: string): Position {
  const fields = fen.trim().split(/\s+/);
  if (fields.length < 2) throw new Error(`Invalid FEN: ${fen}`);
  const [placement, turnField, castlingField = "-", epField = "-"] = fields;

  const rows = placement.split("/");
  if (rows.length !== 8) throw new Error(`Invalid FEN placement: ${placement}`);
  const board: (Piece | null)[] = new Array(64).fill(null);
  rows.forEach((row, i) => {
    const rank = 7 - i;
    let file = 0;
    for (const ch of row) {
      if (ch >= "1" && ch <= "8") {
        file += Number(ch);
      } else {
        const lower = ch.toLowerCase();
        if (!PIECE_LETTERS.includes(lower)) throw new Error(`Invalid FEN piece: ${ch}`);
        if (file > 7) throw new Error(`Invalid FEN row: ${row}`);
        const color: Color = ch === lower ? "b" : "w";
        board[squareAt(file, rank)] = makePiece(color, lower as PieceType);
        file += 1;
      }
    }
    if (file !== 8) throw new Error(`Invalid FEN row: ${row}`);
  });

  if (turnField !== "w" && turnField !== "b") throw new Error(`Invalid FEN turn: ${turnField}`);
  if (!/^(-|K?Q?k?q?)$/.test(castlingField) || castlingField === "") {
    throw new Error(`Invalid FEN castling: ${castlingField}`);
  }
  if (epField !== "-" && !isSquareName(epField)) throw new Error(`Invalid FEN en passant: ${epField}`);

  return {
    board,
    turn: turnField,
    castling: {
      wK: castlingField.includes("K"),
      wQ: castlingField.includes("Q"),
      bK: castlingField.includes("k"),
      bQ: castlingField.includes("q"),
    },
    epSquare: epField === "-" ? null : parseSquare(epField),
  };
}

/** Serializes a position; the move counters are always written as "0 1". */
export function toFen(pos: Position): string {
  const rows: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = "";
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const p = pos.board[squareAt(file, rank)];
      if (!p) {
        empty += 1;
        continue;
      }
      if (empty) row += String(empty);
      empty = 0;
      row += p.color === "w" ? p.type.toUpperCase() : p.type;
    }
    if (empty) row += String(empty);
    rows.push(row);
  }
  const c = pos.castling;
  const castling = (c.wK ? "K" : "") + (c.wQ ? "Q" : "") + (c.bK ? "k" : "") + (c.bQ ? "q" : "");
  const ep = pos.epSquare === null ? "-" : squareName(pos.epSquare);
  return `${rows.join("/")} ${pos.turn} ${castling || "-"} ${ep} 0 1`;
}
