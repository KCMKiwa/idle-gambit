// Geometry of the Opening Tree's art (SPEC §14.3, §14.6): the hex grid the nodes sit on and the
// pixel shapes (discs for the medallions, thick stepped lines for the edges) built as SVG paths.
// Pure functions, no React.

/** Distance in CSS px between the centres of two neighbouring cells (at zoom 1). */
export const TREE_CELL = 96;
/** Side of a medallion in CSS px. */
export const NODE_SIZE = 56;
/** Side of a Mastery medallion in CSS px. */
export const MASTERY_NODE_SIZE = 72;
/** CSS px per art pixel of the medallions and edges (the same as an icon at scale 2). */
export const TREE_UNIT = 2;

/**
 * The six neighbours of a cell in axial coordinates (`x` = q, `y` = r, pointy-top hexes), with
 * the screen direction each one points to. The king is at (0, 0); one branch per direction.
 */
export const HEX_DIRECTIONS = [
  { dx: 1, dy: 0, name: "E", angle: 0 },
  { dx: 0, dy: 1, name: "SE", angle: 60 },
  { dx: -1, dy: 1, name: "SW", angle: 120 },
  { dx: -1, dy: 0, name: "W", angle: 180 },
  { dx: 0, dy: -1, name: "NW", angle: 240 },
  { dx: 1, dy: -1, name: "NE", angle: 300 },
] as const;

const ROW_HEIGHT = (TREE_CELL * Math.sqrt(3)) / 2;

/**
 * Centre of cell (x, y) in CSS px, relative to the king's centre at (0, 0), at zoom 1. The cells
 * are axial hex coordinates (pointy-top): +x goes right by one cell, +y goes down-right at 60°
 * (half a cell right, 0.866 cell down). So the six branch directions are 60° apart (see
 * `HEX_DIRECTIONS`) and every neighbour is exactly `TREE_CELL` px away. Rounded to whole px.
 */
export function cellToPx(x: number, y: number): { x: number; y: number } {
  return { x: Math.round(TREE_CELL * (x + y / 2)), y: Math.round(ROW_HEIGHT * y) };
}

/** Steps between two cells on the hex grid (1 = neighbours). */
export function hexDistance(ax: number, ay: number, bx: number, by: number): number {
  const dq = ax - bx;
  const dr = ay - by;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** Where to put a medallion whose centre is cell (x, y): its top-left corner and side in px. */
export function nodeBox(x: number, y: number, mastery = false): { left: number; top: number; size: number } {
  const size = mastery ? MASTERY_NODE_SIZE : NODE_SIZE;
  const c = cellToPx(x, y);
  return { left: c.x - size / 2, top: c.y - size / 2, size };
}

// ---------------------------------------------------------------- pixel shapes

/** A set of art pixels on an integer grid, as "x,y" keys. */
export type PixelSet = Set<string>;

const key = (x: number, y: number) => `${x},${y}`;

/** A filled disc of radius `r` centred in an `n × n` grid (centre at n / 2). */
export function pixelDisc(n: number, r: number, dx = 0, dy = 0): PixelSet {
  const out: PixelSet = new Set();
  const c = n / 2;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = x + 0.5 - c;
      const py = y + 0.5 - c;
      if (px * px + py * py <= r * r) out.add(key(x + dx, y + dy));
    }
  }
  return out;
}

/** Pixels of `a` that are not in `b`. */
export function pixelMinus(a: PixelSet, b: PixelSet): PixelSet {
  const out: PixelSet = new Set();
  for (const k of a) if (!b.has(k)) out.add(k);
  return out;
}

/** Every pixel of `set` grown by `by` pixels on each side (a square brush). */
export function pixelGrow(set: PixelSet, by: number): PixelSet {
  const out: PixelSet = new Set();
  for (const k of set) {
    const [x, y] = k.split(",").map(Number);
    for (let oy = -by; oy <= by; oy++) for (let ox = -by; ox <= by; ox++) out.add(key(x + ox, y + oy));
  }
  return out;
}

/** The pixels as one SVG path, built from horizontal runs (scale it with the SVG's viewBox). */
export function pixelPath(set: PixelSet): string {
  const rows = new Map<number, number[]>();
  for (const k of set) {
    const [x, y] = k.split(",").map(Number);
    const row = rows.get(y);
    if (row) row.push(x);
    else rows.set(y, [x]);
  }
  let d = "";
  for (const y of [...rows.keys()].sort((a, b) => a - b)) {
    const xs = rows.get(y)!.sort((a, b) => a - b);
    let start = xs[0];
    let prev = xs[0];
    for (let i = 1; i <= xs.length; i++) {
      const x = xs[i];
      if (x === prev + 1) {
        prev = x;
        continue;
      }
      d += `M${start} ${y}h${prev - start + 1}v1h${start - prev - 1}z`;
      start = x;
      prev = x;
    }
  }
  return d;
}

/** The pixels of a stepped line from (x0, y0) to (x1, y1) (Bresenham), each a `w × w` block. */
export function pixelLine(x0: number, y0: number, x1: number, y1: number, w = 1): PixelSet {
  const out: PixelSet = new Set();
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - x);
  const dy = -Math.abs(ty - y);
  const sx = x < tx ? 1 : -1;
  const sy = y < ty ? 1 : -1;
  let err = dx + dy;
  const half = Math.floor(w / 2);
  for (let guard = 0; guard < 10_000; guard++) {
    for (let oy = 0; oy < w; oy++) for (let ox = 0; ox < w; ox++) out.add(key(x - half + ox, y - half + oy));
    if (x === tx && y === ty) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}
