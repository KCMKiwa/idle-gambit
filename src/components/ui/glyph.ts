/** Appends U+FE0E so chess glyphs always render as text, never as emoji. */
export function glyph(char: string): string {
  return `${char}︎`;
}

export const KNIGHT = glyph("♞");
export const QUEEN = glyph("♛");
