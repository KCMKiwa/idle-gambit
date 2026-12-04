// Pixel art as data (SPEC §9 "Sprites"). A sprite is a rectangle of one-character palette keys;
// `.` is transparent. Colours live in a separate palette, so one drawing serves several
// materials (the white and the black pieces, every rival's own colours). Pure helpers only:
// rendering is in Sprite.tsx.

/** One drawing: `rows[y][x]` is a palette key, `.` is transparent. Every row is `w` long. */
export interface SpriteData {
  readonly w: number;
  readonly h: number;
  readonly rows: readonly string[];
}

/** Palette key (one character) → CSS colour. */
export type Palette = Readonly<Record<string, string>>;

/** One filled square of a sprite, in sprite pixels from the top-left corner. */
export interface SpritePixel {
  readonly x: number;
  readonly y: number;
  readonly color: string;
}

/** All pixels of one colour as a single SVG path. */
export interface SpriteLayer {
  readonly color: string;
  readonly d: string;
}

export const TRANSPARENT = ".";

/** Builds a sprite from its rows; throws on a ragged drawing (caught by the tests, not at runtime). */
export function sprite(rows: readonly string[]): SpriteData {
  const w = rows[0]?.length ?? 0;
  for (const row of rows) {
    if (row.length !== w) throw new Error(`Ragged sprite row "${row}": expected ${w} columns`);
  }
  return { w, h: rows.length, rows };
}

/** The sprite mirrored left to right. */
export function mirror(data: SpriteData): SpriteData {
  return { w: data.w, h: data.h, rows: data.rows.map((row) => [...row].reverse().join("")) };
}

/** The palette keys a sprite uses (without the transparent key). */
export function spriteKeys(data: SpriteData): string[] {
  const keys = new Set<string>();
  for (const row of data.rows) for (const key of row) if (key !== TRANSPARENT) keys.add(key);
  return [...keys];
}

/** Every filled pixel with its colour, row by row. Keys missing from the palette are skipped. */
export function spritePixels(data: SpriteData, palette: Palette): SpritePixel[] {
  const pixels: SpritePixel[] = [];
  data.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]];
      if (row[x] !== TRANSPARENT && color) pixels.push({ x, y, color });
    }
  });
  return pixels;
}

/** The colours of a sprite, most used first (for particle bursts in the sprite's own colours). */
export function spriteColors(data: SpriteData, palette: Palette): string[] {
  const count = new Map<string, number>();
  for (const p of spritePixels(data, palette)) count.set(p.color, (count.get(p.color) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([color]) => color);
}

const layerCache = new WeakMap<SpriteData, WeakMap<Palette, readonly SpriteLayer[]>>();

/**
 * One path per colour, built from horizontal runs. Cached per sprite and palette object, so keep
 * palettes as module constants (or memoise them) instead of creating one per render.
 */
export function spriteLayers(data: SpriteData, palette: Palette): readonly SpriteLayer[] {
  let perPalette = layerCache.get(data);
  if (!perPalette) {
    perPalette = new WeakMap();
    layerCache.set(data, perPalette);
  }
  const cached = perPalette.get(palette);
  if (cached) return cached;

  const paths = new Map<string, string>();
  data.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const key = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === key) end++;
      const color = key === TRANSPARENT ? undefined : palette[key];
      if (color) paths.set(color, `${paths.get(color) ?? ""}M${x} ${y}h${end - x}v1h${x - end}z`);
      x = end;
    }
  });
  const layers = [...paths.entries()].map(([color, d]) => ({ color, d }));
  perPalette.set(palette, layers);
  return layers;
}

const haloCache = new WeakMap<SpriteData, string>();

/** Path of the empty cells that touch a filled one by an edge: a 1 px rim around the sprite. */
export function spriteHalo(data: SpriteData): string {
  const cached = haloCache.get(data);
  if (cached !== undefined) return cached;
  const filled = (x: number, y: number) => {
    const key = data.rows[y]?.[x];
    return key !== undefined && key !== TRANSPARENT;
  };
  let d = "";
  for (let y = -1; y <= data.h; y++) {
    for (let x = -1; x <= data.w; x++) {
      if (filled(x, y)) continue;
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) d += `M${x} ${y}h1v1h-1z`;
    }
  }
  haloCache.set(data, d);
  return d;
}

/**
 * Pixels that are not drawn with one of `outlineKeys` but touch empty space or the sprite's edge
 * by a side. An empty result means the drawing is closed by its outline (used by the tests).
 */
export function outlineGaps(data: SpriteData, outlineKeys: readonly string[]): { x: number; y: number }[] {
  const gaps: { x: number; y: number }[] = [];
  const empty = (x: number, y: number) => {
    const key = data.rows[y]?.[x];
    return key === undefined || key === TRANSPARENT;
  };
  data.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const key = row[x];
      if (key === TRANSPARENT || outlineKeys.includes(key)) continue;
      if (empty(x - 1, y) || empty(x + 1, y) || empty(x, y - 1) || empty(x, y + 1)) gaps.push({ x, y });
    }
  });
  return gaps;
}
