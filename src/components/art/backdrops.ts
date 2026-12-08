// The league backdrops of the hall (SPEC §14.6): one subdued pixel scene per league plus the Hall
// of Fame, behind the board cards. Every scene is a wall colour and a few horizontal tiles
// (anchored to the top or the bottom) that repeat across any width, so the scene fills 540 px or
// 820 px alike without stretching a pixel. Low contrast by design: all tones sit close to the
// stage's dark violet, the board cards in front stay the focus. The tiles are painted by small
// code painters (discs, rects, folds) on a grid that wraps in x, so every tile joins seamlessly.
import { sprite, type Palette, type SpriteData } from "./spriteData";

/** CSS px per backdrop pixel. */
export const BACKDROP_SCALE = 4;
/** The design height of a scene in CSS px (the hall's board area). */
export const BACKDROP_HEIGHT = 560;

export interface BackdropLayer {
  tile: SpriteData;
  /** Which edge of the scene the layer hangs from. */
  anchor: "top" | "bottom";
  /** Distance from that edge in backdrop pixels. */
  offset: number;
  /** Height of the band in backdrop pixels (default the tile's height); with `both` it repeats down too. */
  height?: number;
  repeat?: "x" | "both";
}

export interface BackdropScene {
  /** The place ("Park Bench"). */
  name: string;
  /** The wall or sky behind everything. */
  wall: string;
  palette: Palette;
  layers: readonly BackdropLayer[];
}

// ---------------------------------------------------------------- the painter

type Grid = string[][];

function grid(w: number, h: number, key = "."): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => key));
}

/** One pixel; x wraps around the tile so shapes continue into the next copy. */
function px(g: Grid, x: number, y: number, key: string): void {
  const row = g[Math.round(y)];
  if (!row) return;
  const w = row.length;
  row[((Math.round(x) % w) + w) % w] = key;
}

function rect(g: Grid, x: number, y: number, w: number, h: number, key: string): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) px(g, xx, yy, key);
}

function disc(g: Grid, cx: number, cy: number, r: number, key: string): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) px(g, x, y, key);
    }
  }
}

/** Rows drawn at (x, y); `.` is see-through. */
function stamp(g: Grid, rows: readonly string[], x: number, y: number): void {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) if (row[rx] !== ".") px(g, x + rx, y + ry, row[rx]);
  });
}

function done(g: Grid): SpriteData {
  return sprite(g.map((row) => row.join("")));
}

/** A small deterministic generator for scattered details (stars, lit windows). */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------- 0 Park Bench

const PARK_PALETTE: Palette = {
  s: "#2e2b4c", // star
  t: "#192a23", // tree dark
  T: "#1e3329", // tree
  h: "#243d30", // tree light
  k: "#211a1d", // trunk
  g: "#17231c", // grass
  u: "#1d2d23", // tuft
  l: "#272336", // lamp post
  L: "#433d2c", // lamp glow
  b: "#30241e", // bench
  B: "#241b17", // bench shade
};

function parkStars(): SpriteData {
  const g = grid(48, 44);
  const r = rng(7);
  for (let i = 0; i < 7; i++) px(g, r() * 48, r() * 44, "s");
  rect(g, 30, 10, 1, 3, "s");
  rect(g, 29, 11, 3, 1, "s");
  return done(g);
}

/** A park bench seen from the front, `w` wide: two back slats, the seat, two legs. */
function bench(g: Grid, x: number, y: number, w: number, keys = { b: "b", B: "B" }): void {
  rect(g, x, y, w, 2, keys.b);
  rect(g, x, y + 3, w, 2, keys.b);
  rect(g, x + 1, y + 2, 1, 4, keys.B);
  rect(g, x + w - 2, y + 2, 1, 4, keys.B);
  rect(g, x - 1, y + 6, w + 2, 2, keys.b);
  rect(g, x - 1, y + 8, w + 2, 1, keys.B);
  rect(g, x + 1, y + 9, 1, 3, keys.B);
  rect(g, x + w - 2, y + 9, 1, 3, keys.B);
}

function parkTrees(): SpriteData {
  const g = grid(64, 56);
  // Big tree.
  rect(g, 12, 32, 4, 24, "k");
  disc(g, 7, 30, 8, "t");
  disc(g, 22, 30, 8, "t");
  disc(g, 14, 22, 12, "T");
  disc(g, 10, 17, 5, "h");
  // Small tree.
  rect(g, 53, 40, 3, 16, "k");
  disc(g, 49, 38, 5, "t");
  disc(g, 54, 34, 8, "T");
  disc(g, 51, 30, 3, "h");
  // Lamp post with a dim lamp.
  rect(g, 30, 22, 2, 34, "l");
  rect(g, 28, 18, 6, 4, "l");
  rect(g, 29, 19, 4, 2, "L");
  rect(g, 27, 54, 8, 2, "l");
  // A bench.
  bench(g, 37, 44, 11);
  return done(g);
}

function parkGround(): SpriteData {
  const g = grid(16, 18, "g");
  for (const x of [1, 6, 11]) {
    px(g, x, 0, "u");
    px(g, x + 1, 0, "u");
    px(g, x, 1, "u");
  }
  rect(g, 0, 8, 16, 1, "u");
  return done(g);
}

// ---------------------------------------------------------------- 1 Chess Café

const CAFE_PALETTE: Palette = {
  p: "#36271f", // shelf plank
  P: "#1a1213", // under the shelf
  c: "#45393a", // cup
  C: "#342b2c", // cup shade
  j: "#25302f", // jar
  J: "#36292a", // jar lid
  w: "#291d1c", // wainscot
  W: "#1d1515", // wainscot line
  f: "#1e1617", // floor
  F: "#271e1f", // floor
  l: "#433620", // lamp shade
  L: "#2a2224", // cord
};

const CUP = ["cccccC..", "cccccCcc", "cccccC.c", "cccccCcc", ".ccCC..."];
const JAR = [".JJJJ.", "jjjjjj", "jjjjjj", "jjjjjj", "jjjjjj", "jjjjjj", ".jjjj."];
const POT = ["...cc....", "..cccc...", ".cccccc.c", "ccccccccc", "cccccCCc.", ".cccCCC..", "..CCCC..."];

function cafeShelves(): SpriteData {
  const g = grid(48, 44);
  for (const base of [18, 40]) {
    rect(g, 0, base, 48, 2, "p");
    rect(g, 0, base + 2, 48, 1, "P");
  }
  stamp(g, CUP, 3, 13);
  stamp(g, CUP, 12, 13);
  stamp(g, JAR, 24, 11);
  stamp(g, JAR, 32, 11);
  stamp(g, POT, 38, 11);
  stamp(g, JAR, 2, 33);
  stamp(g, POT, 11, 33);
  stamp(g, CUP, 23, 35);
  stamp(g, CUP, 31, 35);
  stamp(g, CUP, 39, 35);
  return done(g);
}

function cafeLamps(): SpriteData {
  const g = grid(64, 22);
  for (const x of [16, 48]) {
    rect(g, x, 0, 1, 14, "L");
    rect(g, x - 2, 14, 5, 2, "l");
    rect(g, x - 4, 16, 9, 3, "l");
  }
  return done(g);
}

function cafeWainscot(): SpriteData {
  const g = grid(32, 36, "w");
  rect(g, 0, 0, 32, 2, "p");
  rect(g, 0, 2, 32, 1, "P");
  for (const x of [3, 19]) {
    rect(g, x, 6, 11, 1, "W");
    rect(g, x, 30, 11, 1, "W");
    rect(g, x, 6, 1, 25, "W");
    rect(g, x + 10, 6, 1, 25, "W");
  }
  return done(g);
}

function checkerFloor(a: string, b: string, size = 8, h = 16): SpriteData {
  const g = grid(size * 2, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < size * 2; x++) g[y][x] = (Math.floor(x / size) + Math.floor(y / size)) % 2 === 0 ? a : b;
  return done(g);
}

// ---------------------------------------------------------------- 2 Local Club

const CLUB_PALETTE: Palette = {
  s: "#2a302b", // bunting string
  a: "#2a3150", // pennant blue
  b: "#45272f", // pennant red
  c: "#433c24", // pennant gold
  p: "#2d2921", // shelf
  P: "#131a18", // under the shelf
  g: "#4a3e24", // trophy
  G: "#372e1c", // trophy shade
  h: "#57492a", // trophy light
  k: "#272220", // plaque
  K: "#352d25", // plaque face
  w: "#231a16", // panelling
  W: "#191210", // panelling line
  q: "#1b1411", // parquet
  Q: "#201814", // parquet light
};

function clubBunting(): SpriteData {
  const g = grid(24, 12);
  rect(g, 0, 0, 24, 1, "s");
  ["a", "b", "c"].forEach((key, i) => {
    const x = i * 8 + 1;
    for (let y = 1; y < 9; y++) rect(g, x + Math.floor(y / 2), y, Math.max(1, 7 - 2 * Math.floor(y / 2)), 1, key);
  });
  return done(g);
}

const TROPHY_BIG = [
  "g.ggggg.G",
  "g.hgggG.G",
  ".ghgggGG.",
  "..hggGG..",
  "...gGG...",
  "....G....",
  "....G....",
  "...gGG...",
  "..ggGGG..",
  "..GGGGG..",
];
const TROPHY_SMALL = ["ggggG", "hggGG", ".gGG.", "..G..", ".gGG.", "GGGGG"];
const PLAQUE = ["kkkkkkkk", "kKKKKKKk", "kKhhhhKk", "kKKKKKKk", "kkkkkkkk"];

function clubShelves(): SpriteData {
  const g = grid(56, 38);
  for (const base of [14, 34]) {
    rect(g, 0, base, 56, 2, "p");
    rect(g, 0, base + 2, 56, 1, "P");
  }
  stamp(g, TROPHY_BIG, 4, 4);
  stamp(g, TROPHY_SMALL, 16, 8);
  stamp(g, PLAQUE, 25, 8);
  stamp(g, TROPHY_SMALL, 37, 8);
  stamp(g, TROPHY_BIG, 45, 4);
  stamp(g, PLAQUE, 3, 28);
  stamp(g, TROPHY_SMALL, 14, 28);
  stamp(g, TROPHY_BIG, 23, 24);
  stamp(g, TROPHY_SMALL, 35, 28);
  stamp(g, PLAQUE, 44, 28);
  return done(g);
}

function panelling(key: string, line: string): SpriteData {
  const g = grid(24, 44, key);
  rect(g, 0, 0, 24, 2, "p");
  rect(g, 0, 2, 24, 1, "P");
  rect(g, 2, 6, 20, 1, line);
  rect(g, 2, 40, 20, 1, line);
  rect(g, 2, 6, 1, 35, line);
  rect(g, 21, 6, 1, 35, line);
  return done(g);
}

function parquet(a: string, b: string): SpriteData {
  const g = grid(16, 14, a);
  for (let y = 0; y < 14; y += 2) rect(g, (y * 3) % 16, y, 8, 1, b);
  return done(g);
}

// ---------------------------------------------------------------- 3 City League

const CITY_PALETTE: Palette = {
  F: "#29243f", // window frame
  s: "#11152c", // night sky through the glass
  B: "#151a33", // far buildings
  b: "#1a1f39", // near buildings
  l: "#38362a", // lit window
  L: "#2a2a2c", // dim window
  S: "#2c2744", // sill
  c: "#181528", // carpet
  C: "#1d1a2f", // carpet stripe
};

function cityWindow(): SpriteData {
  const g = grid(56, 88);
  const r = rng(31);
  rect(g, 4, 0, 48, 85, "F");
  rect(g, 7, 3, 42, 79, "s");
  // Far skyline, then near.
  let x = 7;
  while (x < 49) {
    const w = 4 + Math.floor(r() * 5);
    rect(g, x, 40 + Math.floor(r() * 18), Math.min(w, 49 - x), 82, "B");
    x += w;
  }
  x = 7;
  while (x < 49) {
    const w = 6 + Math.floor(r() * 6);
    const top = 52 + Math.floor(r() * 18);
    const ww = Math.min(w, 49 - x);
    rect(g, x, top, ww, 82 - top, "b");
    for (let wy = top + 2; wy < 80; wy += 3) for (let wx = x + 1; wx < x + ww - 1; wx += 2) if (r() < 0.35) px(g, wx, wy, r() < 0.5 ? "l" : "L");
    x += w;
  }
  // Mullions.
  rect(g, 27, 3, 2, 79, "F");
  rect(g, 7, 40, 42, 2, "F");
  rect(g, 2, 85, 52, 3, "S");
  return done(g);
}

function carpet(a: string, b: string): SpriteData {
  const g = grid(16, 18, a);
  rect(g, 0, 4, 16, 1, b);
  rect(g, 0, 12, 16, 1, b);
  return done(g);
}

// ---------------------------------------------------------------- 4 National Open

const FLAGS_PALETTE: Palette = {
  r: "#373145", // rod
  R: "#463f56", // rod knob
  a: "#32202a",
  A: "#3b252f",
  b: "#1e283e",
  B: "#242f49",
  c: "#333124",
  C: "#3b3a28",
  d: "#1d2f25",
  D: "#23372b",
  e: "#2f2c3a", // pale stripe
  f: "#17161f", // floor
  F: "#1f1d2a", // floor line
};

/** One hanging banner, 14 wide, 56 tall, a swallowtail at the bottom; `stripe` paints it. */
function banner(g: Grid, x: number, stripe: (bx: number, by: number) => string): void {
  for (let y = 0; y < 56; y++) {
    for (let bx = 0; bx < 14; bx++) {
      const tail = y >= 50 && bx >= 7 - (y - 50) && bx < 7 + (y - 50);
      if (!tail) px(g, x + bx, y + 3, stripe(bx, y));
    }
  }
}

function flagBanners(): SpriteData {
  const g = grid(96, 62);
  rect(g, 0, 1, 96, 2, "r");
  for (const x of [8, 32, 56, 80]) rect(g, x - 1, 0, 2, 4, "R");
  banner(g, 2, (bx) => (bx < 5 ? "a" : bx < 9 ? "e" : "b"));
  banner(g, 26, (_bx, by) => (by % 18 < 9 ? "C" : "c"));
  banner(g, 50, (bx, by) => (Math.abs(bx - 7) + Math.abs((by % 20) - 10) < 5 ? "e" : "d"));
  banner(g, 74, (_bx, by) => (by < 18 ? "B" : by < 36 ? "A" : "b"));
  return done(g);
}

function lineFloor(a: string, b: string): SpriteData {
  const g = grid(16, 16, a);
  rect(g, 0, 0, 16, 1, b);
  rect(g, 0, 7, 16, 1, b);
  return done(g);
}

// ---------------------------------------------------------------- 5 Grand Prix

const SPOT_PALETTE: Palette = {
  t: "#29253a", // truss
  T: "#1d1a2b", // truss shade
  k: "#383248", // lamp
  K: "#4a4258", // lens
  b: "#191729", // outer beam
  B: "#1e1c31", // beam core
  f: "#181624", // stage
  p: "#201d30", // light pool
};

function truss(): SpriteData {
  const g = grid(16, 8, ".");
  rect(g, 0, 0, 16, 1, "t");
  rect(g, 0, 7, 16, 1, "t");
  for (let i = 0; i < 6; i++) {
    px(g, i, i + 1, "T");
    px(g, 15 - i, i + 1, "T");
  }
  return done(g);
}

function spotlights(): SpriteData {
  const g = grid(80, 120);
  const beam = (cx: number, lean: number) => {
    for (let y = 6; y < 120; y++) {
      const c = cx + lean * y;
      const half = 2 + y * 0.2;
      rect(g, Math.round(c - half), y, Math.round(half * 2), 1, "b");
      rect(g, Math.round(c - half * 0.4), y, Math.round(half * 0.8), 1, "B");
    }
  };
  beam(20, -0.08);
  beam(60, 0.08);
  for (const x of [20, 60]) {
    rect(g, x - 3, 0, 6, 5, "k");
    rect(g, x - 2, 4, 4, 2, "K");
  }
  return done(g);
}

function lightPools(): SpriteData {
  const g = grid(40, 18, "f");
  for (const cx of [10, 30]) {
    for (let y = 4; y < 14; y++) {
      const half = Math.round(8 * Math.sqrt(1 - ((y - 9) / 5.5) ** 2));
      rect(g, cx - half, y, half * 2, 1, "p");
    }
  }
  return done(g);
}

// ---------------------------------------------------------------- 6 Candidates (curtains) and 8 Hall of Fame (drapes)

function curtainPalette(c0: string, c1: string, c2: string, c3: string, v: string, V: string, g: string, f: string, F: string): Palette {
  return { 0: c0, 1: c1, 2: c2, 3: c3, v, V, g, f, F };
}

const CURTAIN_PALETTE = curtainPalette("#1b0a10", "#220c14", "#2a0f19", "#32131e", "#3a1b25", "#260f16", "#3d311a", "#160e10", "#201418");
const DRAPE_PALETTE = curtainPalette("#211a0e", "#281f10", "#302612", "#392d15", "#45381a", "#2e2410", "#574622", "#241314", "#352a15");

/** Floor-length folds: the tone follows a wave across x. */
function curtainFolds(): SpriteData {
  const g = grid(32, 140);
  for (let x = 0; x < 32; x++) {
    const wave = Math.cos((2 * Math.PI * x) / 16);
    const key = wave > 0.6 ? "3" : wave > 0 ? "2" : wave > -0.6 ? "1" : "0";
    for (let y = 0; y < 140; y++) g[y][x] = key;
  }
  return done(g);
}

/** The valance on top: scalloped, with a fringe along the scallops and tassels. */
function valance(tassels: boolean): SpriteData {
  const g = grid(32, 26);
  rect(g, 0, 0, 32, 10, "v");
  rect(g, 0, 10, 32, 1, "V");
  for (const cx of [8, 24]) {
    for (let y = 11; y < 19; y++) {
      const half = Math.round(8 * Math.sqrt(Math.max(0, 1 - ((y - 10) / 8.5) ** 2)));
      rect(g, cx - half, y, half * 2, 1, "v");
      px(g, cx - half, y, "g");
      px(g, cx + half - 1, y, "g");
    }
    rect(g, cx - 2, 19, 4, 1, "g");
  }
  rect(g, 0, 3, 32, 1, "V");
  if (tassels) {
    for (const x of [0, 16]) {
      rect(g, x, 10, 1, 10, "g");
      rect(g, x - 1, 20, 3, 4, "g");
    }
  }
  return done(g);
}

function stageFloor(): SpriteData {
  const g = grid(16, 16, "f");
  rect(g, 0, 0, 16, 2, "F");
  rect(g, 0, 8, 16, 1, "F");
  return done(g);
}

// ---------------------------------------------------------------- 7 World Championship (stage, cameras)

const STUDIO_PALETTE: Palette = {
  l: "#121625", // LED wall
  L: "#181d30", // LED dot
  r: "#232535", // rig
  R: "#333446", // rig lamp
  s: "#1e1a28", // stage
  S: "#2a2436", // stage lip
  k: "#16121e", // stage plank line
  c: "#272d42", // camera body
  C: "#191d2b", // camera shade
  n: "#2b394d", // lens
  t: "#46202a", // tally light
  p: "#1c1f2c", // tripod
};

function ledWall(): SpriteData {
  const g = grid(6, 6, "l");
  rect(g, 1, 1, 2, 2, "L");
  return done(g);
}

function rig(): SpriteData {
  const g = grid(40, 14);
  rect(g, 0, 0, 40, 3, "r");
  for (const x of [8, 28]) {
    rect(g, x, 3, 1, 4, "r");
    rect(g, x - 3, 7, 7, 5, "R");
    rect(g, x - 2, 12, 5, 1, "r");
  }
  return done(g);
}

function camera(g: Grid, x: number, y: number, facing: 1 | -1): void {
  // Body, hood and lens towards `facing`; tally light on top; a tripod under it.
  const body = x - 7;
  rect(g, body, y, 14, 8, "c");
  rect(g, body, y + 6, 14, 2, "C");
  const front = facing === 1 ? body + 14 : body - 4;
  rect(g, front, y + 1, 4, 6, "C");
  rect(g, facing === 1 ? front + 2 : front, y + 2, 2, 4, "n");
  rect(g, body + 5, y - 2, 4, 2, "C");
  px(g, body + (facing === 1 ? 2 : 11), y - 1, "t");
  rect(g, x - 1, y + 8, 2, 4, "p");
  for (let i = 0; i < 22; i++) {
    px(g, x - 1 - Math.floor(i / 2), y + 12 + i, "p");
    px(g, x + Math.floor(i / 2), y + 12 + i, "p");
    px(g, x, y + 12 + i, "p");
  }
}

/** Two cameras near the tile's edges, so in a 540 px hall they stand beside the boards. */
function cameras(): SpriteData {
  const g = grid(136, 36);
  camera(g, 12, 2, 1);
  camera(g, 124, 2, -1);
  return done(g);
}

function stageFront(): SpriteData {
  const g = grid(16, 26, "s");
  rect(g, 0, 0, 16, 2, "S");
  for (let y = 6; y < 26; y += 5) rect(g, 0, y, 16, 1, "k");
  return done(g);
}

// ---------------------------------------------------------------- the scenes

/** The nine places, league 0–7 and the Hall of Fame (8). */
export const LEAGUE_BACKDROPS: readonly BackdropScene[] = [
  {
    name: "Park Bench",
    wall: "#19182b",
    palette: PARK_PALETTE,
    layers: [
      { tile: parkStars(), anchor: "top", offset: 0, height: 80, repeat: "both" },
      { tile: parkTrees(), anchor: "bottom", offset: 16 },
      { tile: parkGround(), anchor: "bottom", offset: 0 },
    ],
  },
  {
    name: "Chess Café",
    wall: "#221919",
    palette: CAFE_PALETTE,
    layers: [
      { tile: cafeLamps(), anchor: "top", offset: 0 },
      { tile: cafeShelves(), anchor: "top", offset: 22 },
      { tile: cafeWainscot(), anchor: "bottom", offset: 16 },
      { tile: checkerFloor("f", "F"), anchor: "bottom", offset: 0 },
    ],
  },
  {
    name: "Local Club",
    wall: "#172120",
    palette: CLUB_PALETTE,
    layers: [
      { tile: clubBunting(), anchor: "top", offset: 4 },
      { tile: clubShelves(), anchor: "top", offset: 22 },
      { tile: panelling("w", "W"), anchor: "bottom", offset: 14 },
      { tile: parquet("q", "Q"), anchor: "bottom", offset: 0 },
    ],
  },
  {
    name: "City League",
    wall: "#16142a",
    palette: CITY_PALETTE,
    layers: [
      { tile: cityWindow(), anchor: "top", offset: 10 },
      { tile: carpet("c", "C"), anchor: "bottom", offset: 0 },
    ],
  },
  {
    name: "National Open",
    wall: "#1b1a27",
    palette: FLAGS_PALETTE,
    layers: [
      { tile: flagBanners(), anchor: "top", offset: 6 },
      { tile: lineFloor("f", "F"), anchor: "bottom", offset: 0 },
    ],
  },
  {
    name: "Grand Prix",
    wall: "#131120",
    palette: SPOT_PALETTE,
    layers: [
      { tile: spotlights(), anchor: "top", offset: 8 },
      { tile: truss(), anchor: "top", offset: 0 },
      { tile: lightPools(), anchor: "bottom", offset: 0 },
    ],
  },
  {
    name: "Candidates",
    wall: "#1a0e14",
    palette: CURTAIN_PALETTE,
    layers: [
      { tile: curtainFolds(), anchor: "top", offset: 0, height: 140, repeat: "both" },
      { tile: valance(false), anchor: "top", offset: 0 },
      { tile: stageFloor(), anchor: "bottom", offset: 0 },
    ],
  },
  {
    name: "World Championship",
    wall: "#10121d",
    palette: STUDIO_PALETTE,
    layers: [
      { tile: ledWall(), anchor: "top", offset: 14, height: 84, repeat: "both" },
      { tile: rig(), anchor: "top", offset: 0 },
      { tile: cameras(), anchor: "bottom", offset: 24 },
      { tile: stageFront(), anchor: "bottom", offset: 0 },
    ],
  },
  {
    name: "Hall of Fame",
    wall: "#1c150d",
    palette: DRAPE_PALETTE,
    layers: [
      { tile: curtainFolds(), anchor: "top", offset: 0, height: 140, repeat: "both" },
      { tile: valance(true), anchor: "top", offset: 0 },
      { tile: stageFloor(), anchor: "bottom", offset: 0 },
    ],
  },
];

/** The scene of a league (0–7, 8 = Hall of Fame); out-of-range leagues are clamped. */
export function leagueBackdrop(league: number): BackdropScene {
  const i = Number.isFinite(league) ? Math.min(LEAGUE_BACKDROPS.length - 1, Math.max(0, Math.floor(league))) : 0;
  return LEAGUE_BACKDROPS[i];
}

// ---------------------------------------------------------------- the intro's park, brighter

/** The park's tiles in the brighter colours of the intro panels (they are the focus there). */
export const PARK_INTRO_PALETTE: Palette = {
  s: "#8d7aa8",
  t: "#2f6a3f",
  T: "#3f8a4f",
  h: "#5fb36a",
  k: "#5c3a20",
  g: "#2f6a3f",
  u: "#3f8a4f",
  l: "#51426a",
  L: "#ffdb7a",
  b: "#a0683c",
  B: "#5c3a20",
};

export const PARK_TILES = {
  stars: LEAGUE_BACKDROPS[0].layers[0].tile,
  trees: LEAGUE_BACKDROPS[0].layers[1].tile,
  ground: LEAGUE_BACKDROPS[0].layers[2].tile,
} as const;

/** A big park bench (front view) for the intro, 40×12, in the park palette keys. */
export const INTRO_BENCH: SpriteData = (() => {
  const g = grid(42, 12);
  bench(g, 1, 0, 40);
  return done(g);
})();
