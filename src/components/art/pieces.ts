// The chess pieces, 16×16 (SPEC §9). One drawing per type, two palettes. Light comes from the
// top left: `h` highlight on the left and top, `b` body, `s` shade on the right and under
// overhangs, `d` deep shade along the base, `o` the 1 px outline. White at the bottom means the
// knight looks left, towards the a-file, as on a printed diagram.
import type { Color, PieceType } from "@/lib/chess";
import { sprite, spriteColors, spritePixels, type Palette, type SpriteData, type SpritePixel } from "./spriteData";

export const PIECE_SIZE = 16;

const PAWN = sprite([
  "................",
  "......oooo......",
  ".....ohhbso.....",
  "....ohhbbbso....",
  "....ohbbbsso....",
  "....obbbssdo....",
  ".....obssdo.....",
  "....ohbbbsso....",
  ".....oddddo.....",
  ".....ohbsso.....",
  "....ohbbbsso....",
  "....ohbbssdo....",
  "...oobbbssdoo...",
  "...ohhbbbbsso...",
  "...obssssdddo...",
  "...oooooooooo...",
]);

const ROOK = sprite([
  "................",
  "..ooo.oooo.ooo..",
  "..oho.ohbo.oso..",
  "..ohbobbbbobso..",
  "..ohbbbbbbssso..",
  "..obbbbbbsssdo..",
  "...ooddddddoo...",
  "....ohbbssdo....",
  "....ohbbssdo....",
  "....ohbbssdo....",
  "....ohbbssdo....",
  "...oohbbssdoo...",
  "..oohbbbbssdoo..",
  "..ohhbbbbbbsso..",
  "..obssssssdddo..",
  "..oooooooooooo..",
]);

const KNIGHT = sprite([
  ".........oo.....",
  "........ohso....",
  ".....ooohbso....",
  "....ohhbbbssoo..",
  "...ohhbobbbbsso.",
  "...ohbbbbbbbsdo.",
  "..ohbbbbbbbbsso.",
  ".ohbbbbbbsbbsdo.",
  ".obobbbssbbbsso.",
  ".obbbooosbbbsdo.",
  "..ooo..ohbbbsso.",
  "......ohbbbbsdo.",
  "....oohbbbbbsoo.",
  "...ohhbbbbbbso..",
  "...obsssssdddo..",
  "...ooooooooooo..",
]);

const BISHOP = sprite([
  ".......oo.......",
  "......ohso......",
  ".....oohsoo.....",
  ".....ohbsso.....",
  "....ohhbbsoo....",
  "....ohbbboso....",
  "....ohbbssdo....",
  "....oobssdoo....",
  "...ohhbbbbsso...",
  "....ooddddoo....",
  ".....ohbsso.....",
  ".....ohbsdo.....",
  "....oobbssoo....",
  "...ohhbbbbsso...",
  "...obssssdddo...",
  "...oooooooooo...",
]);

const QUEEN = sprite([
  ".......oo.......",
  "...o..ohso..o...",
  "..oho.obso.oso..",
  "..oho.obso.odo..",
  "..ohbobbbsosdo..",
  "..ohbbbbbsssdo..",
  "...obbbbbssdo...",
  "...oobbbssdoo...",
  "....oobssdoo....",
  ".....ohbsdo.....",
  ".....ohbsdo.....",
  "....oobbssoo....",
  "...oohbbbssoo...",
  "..ohhbbbbbbsso..",
  "..obssssssdddo..",
  "..oooooooooooo..",
]);

const KING = sprite([
  ".......oo.......",
  "......ohso......",
  ".....ohbsso.....",
  "......obso......",
  "..ooooobsooooo..",
  "..ohhbbbbbssdo..",
  "..ohbbbbbsssdo..",
  "...obbbbbssdo...",
  "...oobbbssdoo...",
  "....oobssdoo....",
  ".....ohbsdo.....",
  "....oobbssoo....",
  "...oohbbbssoo...",
  "..ohhbbbbbbsso..",
  "..obssssssdddo..",
  "..oooooooooooo..",
]);

/** The drawing of each piece type (the same for both colours). */
export const PIECE_SPRITES: Readonly<Record<PieceType, SpriteData>> = {
  p: PAWN,
  n: KNIGHT,
  b: BISHOP,
  r: ROOK,
  q: QUEEN,
  k: KING,
};

/** Cream with warm shades and an ink outline. */
export const WHITE_PIECE_PALETTE: Palette = {
  o: "#0f0a14",
  h: "#ffffff",
  b: "#fff0cf",
  s: "#dcb57b",
  d: "#a9794a",
};

/** Deep violet; the highlight is a light lavender rim so the shape reads on dark squares too. */
export const BLACK_PIECE_PALETTE: Palette = {
  o: "#0f0a14",
  h: "#c9a6ff",
  b: "#6540b0",
  s: "#45288a",
  d: "#2e1863",
};

export const PIECE_PALETTES: Readonly<Record<Color, Palette>> = {
  w: WHITE_PIECE_PALETTE,
  b: BLACK_PIECE_PALETTE,
};

const pixelCache = new Map<string, readonly SpritePixel[]>();

/** The pixels of a piece with their colours: feed them to `fx.shatter` when it is captured. */
export function piecePixels(type: PieceType, color: Color): readonly SpritePixel[] {
  const key = `${color}${type}`;
  let pixels = pixelCache.get(key);
  if (!pixels) {
    pixels = spritePixels(PIECE_SPRITES[type], PIECE_PALETTES[color]);
    pixelCache.set(key, pixels);
  }
  return pixels;
}

/** The colours of a piece, most used first: for `fx.burst(at, "capture", { colors })`. */
export function pieceColors(type: PieceType, color: Color): string[] {
  return spriteColors(PIECE_SPRITES[type], PIECE_PALETTES[color]);
}
