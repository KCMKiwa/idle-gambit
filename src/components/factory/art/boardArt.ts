// Version 4, the board screen (SPEC §15.3–§15.6, §15.9): the plain types, the square geometry and
// the small pixel maps of the board art. Pure data and arithmetic; no game state, no lib imports.
// The components live next to it (ArenaBoard, ArenaPiece, BoardEffects, ChessClock, CoachBoard,
// HandCursor, BoardIncidents); their CSS is the "Board screen art" block of globals.css (`ig-bd4-*`).
import { sprite, type Palette, type SpriteData } from "@/components/art";

/** A chess piece kind, spelled out (the board screen's own words). */
export type ArenaPieceKind = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";
/** White is you (bottom), Black the opponent. */
export type ArenaColor = "white" | "black";
/** A point in CSS pixels inside the positioned parent. */
export interface ArenaPoint {
  x: number;
  y: number;
}

export const ARENA_PIECE_KINDS: readonly ArenaPieceKind[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];

/** Square side of the big board (SPEC §15.9: 576 × 576, 72 px squares). */
export const ARENA_SQUARE = 72;
/** Square side of a coach board that reuses the parts. */
export const COACH_SQUARE = 64;

/** The FEN letter of a kind: the shared piece sprites are keyed by it. */
export type PieceLetter = "p" | "n" | "b" | "r" | "q" | "k";

/** The sprite letter of each kind. */
export const KIND_LETTER: Readonly<Record<ArenaPieceKind, PieceLetter>> = {
  pawn: "p",
  knight: "n",
  bishop: "b",
  rook: "r",
  queen: "q",
  king: "k",
};

/** File 0..7 (a..h) and rank 0..7 (1..8) of a square 0..63 (a1 = 0, h8 = 63). */
export function squareFileRank(square: number): { file: number; rank: number } {
  const sq = Math.max(0, Math.min(63, Math.floor(square)));
  return { file: sq % 8, rank: Math.floor(sq / 8) };
}

/** Top-left corner of a square in board pixels, White at the bottom. */
export function squareOrigin(square: number, squareSize: number): ArenaPoint {
  const { file, rank } = squareFileRank(square);
  return { x: file * squareSize, y: (7 - rank) * squareSize };
}

/** Centre of a square in board pixels. */
export function squareCenter(square: number, squareSize: number): ArenaPoint {
  const o = squareOrigin(square, squareSize);
  return { x: o.x + squareSize / 2, y: o.y + squareSize / 2 };
}

/** The whole pixel scale of a 16 × 16 piece sprite on a square: about two thirds of the square. */
export function pieceScale(squareSize: number): number {
  return Math.max(1, Math.floor((squareSize * 0.7) / 16));
}

/** Frame width around the board: a quarter of a square, at least 10 px. */
export function frameWidth(squareSize: number): number {
  return Math.max(10, Math.round(squareSize / 4));
}

/** Guard bar colour step: green while at least 60 % stand, yellow from 30 %, red below. */
export function guardTone(hp: number, maxHp: number): "high" | "mid" | "low" {
  const f = maxHp > 0 ? hp / maxHp : 0;
  return f >= 0.6 ? "high" : f >= 0.3 ? "mid" : "low";
}

/** `m:ss.t` of a clock reading (never negative). */
export function formatClock(ms: number): string {
  const tenths = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 100));
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, "0")}.${tenths % 10}`;
}

/** The lunge of an army strike: a short step from one square towards another, in px. */
export function lungeVector(from: number, to: number, squareSize: number): ArenaPoint {
  const a = squareCenter(from, squareSize);
  const b = squareCenter(to, squareSize);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: 0, y: 0 };
  const reach = Math.min(len * 0.5, squareSize * 0.38);
  return { x: Math.round((dx / len) * reach), y: Math.round((dy / len) * reach) };
}

// --- Pixel maps ---------------------------------------------------------------------------------

/** The king's guard: a small shield, 10 × 12. */
export const SHIELD: SpriteData = sprite([
  "oooooooooo",
  "ohhhwwbbbo",
  "ohbbwwbbso",
  "ohbbwwbbso",
  "ohwwwwwwso",
  "ohbbwwbbso",
  ".obbwwbbo.",
  ".obbwwbso.",
  "..obwwso..",
  "..obbbso..",
  "...obso...",
  "....oo....",
]);

export const SHIELD_PALETTE: Palette = { o: "#0f0a14", h: "#a8dcff", b: "#5db7ff", s: "#2f7fd0", w: "#fff4dc" };
/** The blocked hit's grey shield. */
export const SHIELD_GREY_PALETTE: Palette = { o: "#0f0a14", h: "#efe8f7", b: "#cfc2de", s: "#8a7ea0", w: "#ffffff" };

/** Open hand (the board cursor), 16 × 16, fingers up. */
export const HAND_OPEN: SpriteData = sprite([
  ".......oo.......",
  "....ooohbooo....",
  "...ohbohbohbooo.",
  "...ohbohbohbohbo",
  "...ohbohbohbohbo",
  "...ohbohbohbohbo",
  ".ooohbohbohbohbo",
  "ohbobbbbbbbbbbso",
  "ohbbbbbbbbbbbbso",
  "ohbbbbbbbbbbbbso",
  ".obbbbbbbbbbbbso",
  "..obbbbbbbbbbbso",
  "..obbbbbbbbbbso.",
  "...obbbbbbbbbo..",
  "...ossssssssso..",
  "...ooooooooooo..",
]);

/** Striking hand (button held): a fist with speed lines, 16 × 16. */
export const HAND_STRIKE: SpriteData = sprite([
  "................",
  "w.....oooooooo..",
  ".w...ohhohhohho.",
  "....ohbbobbobbso",
  "ww..ohbbobbobbso",
  "....oooooooooobo",
  ".w.ohhhhhhhbbbso",
  "..ohbbbbbbbbbbso",
  "w.ohbbbbbbbbbbso",
  "..obbbbbbbbbbbso",
  "...obbbbbbbbbso.",
  "...obbbbbbbbbso.",
  "....osssssssso..",
  "....oooooooooo..",
  "................",
  "................",
]);

export const HAND_PALETTE: Palette = { o: "#0f0a14", h: "#ffffff", b: "#fff0cf", s: "#dcb57b", w: "#ffffff" };

/** The fallen flag of the chess clock, 8 × 9. */
export const CLOCK_FLAG: SpriteData = sprite([
  "oooooo..",
  "orrrrro.",
  "orhrrrro",
  "orrrrro.",
  "oooooo..",
  "oo......",
  "oo......",
  "oo......",
  "oo......",
]);

export const CLOCK_FLAG_PALETTE: Palette = { o: "#0f0a14", r: "#ff5d5d", h: "#ff9a9a" };

/** The pieces in gold (golden pieces, the Golden Knight). */
export const GOLD_PIECE_PALETTE: Palette = { o: "#0f0a14", h: "#fffbe2", b: "#ffc94a", s: "#e0a42c", d: "#a8690f" };
/** A white silhouette with its ink outline: the hit flash drawn over a sprite. */
export const FLASH_PALETTE: Palette = { o: "#0f0a14", h: "#ffffff", b: "#ffffff", s: "#ffffff", d: "#ffffff" };
