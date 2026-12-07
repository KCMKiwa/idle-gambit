// Pixel art of version 3, the Checkmate Factory (SPEC §13.4): the five workshops with their
// two "working" frames, the workbench with its clamp, the gold heap, the chain of the gate, the
// stool under a seated coach and the 8×8 mini pieces of the small board cards. Same rules as the
// rest of the kit (SPEC §9): ink outline, light from the top left, theme colours only.
import type { PieceType } from "@/lib/chess";
import { sprite, type Palette, type SpriteData } from "./spriteData";

/** The five pieces a workshop makes (the same ids as `PieceId` in `src/lib/factory`). */
export type FactoryPieceId = "pawn" | "knight" | "bishop" | "rook" | "queen";

export const FACTORY_PIECE_IDS: readonly FactoryPieceId[] = ["pawn", "knight", "bishop", "rook", "queen"];

/** The chess piece drawn for each factory piece. */
export const FACTORY_PIECE_TYPE: Readonly<Record<FactoryPieceId, PieceType>> = {
  pawn: "p",
  knight: "n",
  bishop: "b",
  rook: "r",
  queen: "q",
};

/** One palette for every factory sprite (workshops, bench, gold, chain, stool, crests). */
export const FACTORY_PALETTE: Palette = {
  o: "#0f0a14", // ink
  w: "#ffffff",
  c: "#fff4dc", // cream (--text)
  C: "#dcb57b", // cream shade
  y: "#ffe58a", // light gold
  g: "#ffc94a", // gold (--brass)
  G: "#c98a1b", // dark gold (--brass-dark)
  t: "#b97a48", // light wood
  W: "#a0683c", // wood (--wood)
  T: "#7a4c2a", // dark wood
  d: "#5c3a20", // deepest wood (--wood-dark)
  m: "#d6cbe6", // stone, metal, smoke
  M: "#8d7aa8", // dark stone
  n: "#51426a", // slate (--line)
  k: "#3a2f4b", // dark openings (--raised)
  s: "#b9a9c9", // smoke shade (--muted)
  r: "#ff5d5d", // red (--bad)
  R: "#c2343f", // dark red
  p: "#ff9a9a", // red highlight
  b: "#8fd0ff", // light blue
  B: "#3f8fe0", // blue
  P: "#7a3fd0", // violet (--crown-dark)
  v: "#b06cff", // light violet (--crown)
  V: "#d9c2ff", // pale violet
  e: "#5fd36a", // green (--good)
  E: "#2f9a45", // dark green
};

// ---------------------------------------------------------------- workshops (20×22)
// The base drawing plus two "working" frames (overlays on the same canvas) that alternate while
// the workshop produces: smoke from the chimney, the knight nodding in the hayloft, the chapel's
// window and bell, the hoist on the scaffolding, the court's flag and lit windows. Two rows of
// headroom on top for the smoke and the flag.
export const WORKSHOP_WIDTH = 20;
export const WORKSHOP_HEIGHT = 22;
/** Pawn Carver: a plank shed with a tin chimney; a pawn on the lathe behind the open door. */
const PAWN_CARVER = sprite([
  "....................",
  "....................",
  "....................",
  "..............oo....",
  ".............omMo...",
  ".........oo..omMo...",
  ".......ootWooomMo...",
  ".....ootTTTTTomMo...",
  "....otWWWWWWWWmMo...",
  "..ootTTTTTTTTTTToo..",
  "ootWWWWWWWWWWWWWWWoo",
  "oddddddddddddddddddo",
  "ootWTWWTWWTWWTWWTToo",
  ".otWTWWTWWTWWTWWTTo.",
  ".otWTWkkkkkkWkkkTTo.",
  ".otWTWkkcckkWkkkTTo.",
  ".otWTWkcccCkWkkkTTo.",
  ".otWTWkkcCkkWTWWTTo.",
  ".otWTWkcccCkWTWWTTo.",
  ".otWTWmmmmMMWTWWTTo.",
  ".otWTWkkkkkkWTWWTTo.",
  "..oooooooooooooooo..",
]);
/** Working: the window glows, a small puff leaves the chimney. */
const PAWN_CARVER_WORK_A = sprite([
  "..............oo....",
  ".............ommo...",
  "............omwmso..",
  ".............osso...",
  "..............oo....",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  ".............wyy....",
  ".............yyy....",
  ".............yyy....",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Working: a bigger puff rises. */
const PAWN_CARVER_WORK_B = sprite([
  "..............ommoo.",
  ".............omwmmso",
  "............ommmmsso",
  ".............osssso.",
  "..............oooo..",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  ".............ygg....",
  ".............ggg....",
  ".............ggg....",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Knight Stable: a red barn with a gambrel roof and braced doors. */
const KNIGHT_STABLE = sprite([
  "....................",
  "....................",
  "....................",
  "........oooo........",
  "......ooMnnnoo......",
  "....ooMkkkkkknoo....",
  "...oMnnkkkkkknnno...",
  "..oMnnnkkkkkknnnno..",
  ".oMnnnnkkkkkknnnnno.",
  ".oMnnnnkkkkkknnnnno.",
  "okkkkkkkkkkkkkkkkkko",
  ".oRRRRRRRRRRRRRRRRo.",
  ".oprrrrrrrrrrrrrRRo.",
  ".oprrrrrrrrrrrrrRRo.",
  ".oprrccccccccccrRRo.",
  ".oprrccrrcCrrccrRRo.",
  ".oprrcrcrcCrcrcrRRo.",
  ".oprrcrrccCcrrcrRRo.",
  ".oprrcrrrcCrrrcrRRo.",
  ".oprrcrrrcCrrrcrRRo.",
  ".oprrcrrccCcrrcrRRo.",
  "..oooooooooooooooo..",
]);
/** Working: the knight looks out of the hayloft. */
const KNIGHT_STABLE_WORK_A = sprite([
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  ".........oo.........",
  "........occo........",
  ".......occcco.......",
  ".......ooocCo.......",
  ".........ocCo.......",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Working: the knight nods. */
const KNIGHT_STABLE_WORK_B = sprite([
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  ".........oo.........",
  "........occo........",
  ".......occcco.......",
  ".......ooocCo.......",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Bishop Chapel: a stone nave under a slate steeple shaped like a mitre, with its slit. */
const BISHOP_CHAPEL = sprite([
  "....................",
  ".........oo.........",
  "........obPo........",
  ".......obBBPo.......",
  "......obBBBBPo......",
  "......obBBBoPo......",
  ".....obBBBoBBPo.....",
  ".....obBBoBBBPo.....",
  ".....obBBBBBBPo.....",
  "....oobBBBBBBPoo....",
  "...obBBBBBBBBBBBo...",
  "..obBBBBBBBBBBBBBo..",
  ".obBBBBBBBBBBBBBBBo.",
  "..owmmmmmkkmmmmMMo..",
  "..owmmmmkkkkmmmMMo..",
  "..owmmmmmkkmmmmMMo..",
  "..owmMmmmMmmmMmMMo..",
  "..owmmmmmWTmmmmMMo..",
  "..owmmmMTWTTmmmMMo..",
  "..owmmmmTWTTmmmMMo..",
  "..owmmmmTWTTmmmMMo..",
  "...oooooooooooooo...",
]);
/** Working: the rose window is lit, the bell rings to the left. */
const BISHOP_CHAPEL_WORK_A = sprite([
  "....................",
  "....................",
  "....y...............",
  ".....y..............",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  ".........yy.........",
  "........ywyy........",
  ".........yy.........",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Working: the window flickers, the bell rings to the right. */
const BISHOP_CHAPEL_WORK_B = sprite([
  "....................",
  "....................",
  "...............y....",
  "..............y.....",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  ".........yg.........",
  "........ggyg........",
  ".........gg.........",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Rook Masonry: a stone tower going up inside wooden scaffolding. */
const ROOK_MASONRY = sprite([
  "....................",
  "....................",
  "...........oooooooo.",
  "..........otttttttto",
  "...........oWooooTo.",
  "..ooo.ooo.ooWo..oTo.",
  ".owmmommmommWooooTo.",
  ".owmmommmommWoMMoTo.",
  ".owmmmmmmmmmWmMMoTo.",
  ".oMMMMMMMMMMWMMMoTo.",
  ".owmmmmmmmmmWmMMoTo.",
  ".owmMmmmmmmtttttttto",
  ".owmmmmmMmmmWmMMoTo.",
  ".owmmmmmmmmmWmMMoTo.",
  ".owmMmmmmmmMWmMMoTo.",
  ".owmmmmmMmmmWmMMoTo.",
  ".owmmmkkmmmtttttttto",
  ".owmMkkkkmmMWmMMoTo.",
  ".owmmkkkkmmmWmMMoTo.",
  ".owmmkkkkmmmWmMMoTo.",
  ".owmmkkkkmmmWmMMoTo.",
  "..oooooooooooooo.o..",
]);
/** Working: a stone block hangs high on the hoist. */
const ROOK_MASONRY_WORK_A = sprite([
  "....................",
  "....................",
  "....................",
  "....................",
  "...............o....",
  "...............o....",
  "..............oooo..",
  "..............ommo..",
  "..............oMMo..",
  "..............oooo..",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Working: the block goes down. */
const ROOK_MASONRY_WORK_B = sprite([
  "....................",
  "....................",
  "....................",
  "....................",
  "...............o....",
  "...............o....",
  "...............o....",
  "...............o....",
  "..............oooo..",
  "..............ommo..",
  "..............oMMo..",
  "..............oooo..",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Queen's Court: a small throne hall under a violet crown roof, gold door between columns. */
const QUEENS_COURT = sprite([
  "....................",
  "....................",
  ".........oo.........",
  "........oggo........",
  "...oo...ovPo...oo...",
  "..oggo..ovPo..oggo..",
  "..ovPo..ovPo..oPPo..",
  "..ovPoooovPooooPPo..",
  "..ovPPPPPvPPPPPPPo..",
  "..ovPPPPPvPPPPPPPo..",
  "..ovPPPPPvPPPPPPPo..",
  "..ovPPPPPvPPPPPPPo..",
  ".oyGGGGGGGGGGGGGGGo.",
  "..owcCcccccccCcCCo..",
  "..owcCkccccccCkCCo..",
  "..owcCkccggccCkCCo..",
  "..owcCccyggGcCcCCo..",
  "..owcCccyggGcCcCCo..",
  "..owcCccyggGcCcCCo..",
  "..owcCccyggGcCcCCo..",
  "..owcCccyggGcCcCCo..",
  "...oooooooooooooo...",
]);
/** Working: the windows are lit, the flag flies. */
const QUEENS_COURT_WORK_A = sprite([
  "..........oooo......",
  "..........orrro.....",
  "..........oRRro.....",
  "..........ooooo.....",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "......y.......y.....",
  "......y.......y.....",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);
/** Working: the flag waves. */
const QUEENS_COURT_WORK_B = sprite([
  "..........ooo.......",
  "..........orroo.....",
  "..........oRRro.....",
  "..........ooRRo.....",
  "..........o.oo......",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "......g.......g.....",
  "......g.......g.....",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
  "....................",
]);

/** One workshop: its name, the drawing and the two frames that alternate while it works. */
export interface WorkshopArt {
  readonly name: string;
  readonly base: SpriteData;
  readonly work: readonly [SpriteData, SpriteData];
}

export const WORKSHOP_ART: Readonly<Record<FactoryPieceId, WorkshopArt>> = {
  pawn: { name: "Pawn Carver", base: PAWN_CARVER, work: [PAWN_CARVER_WORK_A, PAWN_CARVER_WORK_B] },
  knight: { name: "Knight Stable", base: KNIGHT_STABLE, work: [KNIGHT_STABLE_WORK_A, KNIGHT_STABLE_WORK_B] },
  bishop: { name: "Bishop Chapel", base: BISHOP_CHAPEL, work: [BISHOP_CHAPEL_WORK_A, BISHOP_CHAPEL_WORK_B] },
  rook: { name: "Rook Masonry", base: ROOK_MASONRY, work: [ROOK_MASONRY_WORK_A, ROOK_MASONRY_WORK_B] },
  queen: { name: "Queen's Court", base: QUEENS_COURT, work: [QUEENS_COURT_WORK_A, QUEENS_COURT_WORK_B] },
};

// ---------------------------------------------------------------- the workbench
/** The workbench, 54×18: a thick plank on two legs with a stretcher. */
export const WORKBENCH = sprite([
  ".oooooooooooooooooooooooooooooooooooooooooooooooooooo.",
  "otttttttttttttttttttttttttttttttttttttttttttttttttttTo",
  "oWWWWWWWTWWWWWWWWWWTWWWWWWWWWWTWWWWWWWWWWTWWWWWWWWWWTo",
  "oWWWWWWWWWWWTWWWWWWWWWWTWWWWWWWWWWTWWWWWWWWWWTWWWWWWTo",
  "oTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTo",
  ".oootWWWTddddddddddddddddddddddddddddddddddddtWWWTooo.",
  "...otWWWTddddddddddddddddddddddddddddddddddddtWWWTo...",
  "...otWWWTooooooooooooooooooooooooooooooooooootWWWTo...",
  "...otWWWTo..................................otWWWTo...",
  "...otWWWTo..................................otWWWTo...",
  "...otWWWTo..................................otWWWTo...",
  "...otWWWTooooooooooooooooooooooooooooooooooootWWWTo...",
  "...otWWWTWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWtWWWTo...",
  "...otWWWTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTtWWWTo...",
  "...otWWWTooooooooooooooooooooooooooooooooooootWWWTo...",
  "...otWWWTo..................................otWWWTo...",
  "...otWWWTo..................................otWWWTo...",
  "....ooooo....................................ooooo....",
]);
/** The clamp, 22×7, drawn over the bottom of a 16×16 piece (its rows 9–15): jaws on piece columns 0–3 and 12–15, a plate under the base, the screw with its knob to the right. */
export const CLAMP = sprite([
  "oooo........oooo......",
  "omMo........omMo.oooo.",
  "omMo........omMooyggo.",
  "omMo........omMmmgGGo.",
  "omMo........omMooGGGo.",
  "ommmmmmmmmmmmmMo.oooo.",
  "oMMMMMMMMMMMMMMo......",
]);

// ---------------------------------------------------------------- gold, chain, stool
/** A big heap of gold coins, 24×14 (the small pile and the counter are icons). */
export const GOLD_HEAP = sprite([
  "........................",
  "........................",
  ".......oooooooooo.......",
  ".....ooyyyyyGGGGyoo.....",
  "....oyyggggwGyyGGyyo....",
  "...oyggggggggGGggGgyo...",
  "..oyggggggGGGGggwgGgyo..",
  ".oygggggggGyyGgggGgGgyo.",
  ".ogggggwgggGGgggGgGgGgo.",
  "oygggGGGGgggggGGGGgGgGyo",
  "oggggGyyGgggwgGyyGGgGgGo",
  "ogGGGGGGGGGGgggGGGGGGGgo",
  "ogGyyGggGyyGggggGGyyGgGo",
  ".oooooooooooooooooooooo.",
]);
/** Chain, 12×8: a flat link and an edge-on link; tiles seamlessly to the right. */
export const CHAIN_TILE = sprite([
  ".oooooo.....",
  "ommmmmMo....",
  "omooooMooooo",
  "mmmmmoMommmm",
  "MMMMMoMoMMMM",
  "omooooMooooo",
  "oMMMMMMo....",
  ".oooooo.....",
]);
/** A wooden stool, 16×7, for a coach seated at a board. */
export const STOOL = sprite([
  ".oooooooooooooo.",
  "otttttttttttttTo",
  "oWWWWWWWWWWWWTTo",
  ".oooooooooooooo.",
  "..oWo......oTo..",
  "..oWo......oTo..",
  "..ooo......ooo..",
]);

/** Icicles, 8×6: a band of ice with two drips; tiles seamlessly to the right (`IceOverlay`). */
export const ICICLES = sprite([
  "oooooooo",
  "wwbbbwbB",
  "owbBoobo",
  ".obo..o.",
  ".obo....",
  "..o.....",
]);

// ---------------------------------------------------------------- mini pieces (8×8)
// For the small board cards, where a 16×16 piece does not fit a square: same tones as the big
// pieces (`o h b s d`), so `PIECE_PALETTES` colours them.
export const MINI_PIECE_SIZE = 8;
/** Pawn, 8×8. */
const MINI_PAWN = sprite([
  "........",
  "...oo...",
  "..ohso..",
  "..obso..",
  "...oo...",
  "..ohso..",
  ".ohbbso.",
  ".oooooo.",
]);
/** Knight, 8×8. */
const MINI_KNIGHT = sprite([
  "...oo...",
  "..ohbo..",
  ".ohbbso.",
  "ohoobso.",
  "oo.obso.",
  "..ohbso.",
  ".ohbbso.",
  ".oooooo.",
]);
/** Bishop, 8×8. */
const MINI_BISHOP = sprite([
  "...oo...",
  "..ohso..",
  "..oboo..",
  "..obso..",
  "...oo...",
  "..ohso..",
  ".ohbbso.",
  ".oooooo.",
]);
/** Rook, 8×8. */
const MINI_ROOK = sprite([
  "........",
  ".oo..oo.",
  ".ohoobo.",
  ".ohbbso.",
  "..obso..",
  "..ohso..",
  ".ohbbso.",
  ".oooooo.",
]);
/** Queen, 8×8. */
const MINI_QUEEN = sprite([
  ".o.oo.o.",
  "ohoobobo",
  "ohbbbsso",
  ".obbbso.",
  "..obso..",
  "..ohso..",
  ".ohbbso.",
  ".oooooo.",
]);
/** King, 8×8. */
const MINI_KING = sprite([
  "...oo...",
  "..ohso..",
  "..oooo..",
  ".ohbbso.",
  ".obbbso.",
  "..obso..",
  ".ohbbso.",
  ".oooooo.",
]);

/** The mini drawing of each piece type. */
export const MINI_PIECE_SPRITES: Readonly<Record<PieceType, SpriteData>> = {
  p: MINI_PAWN,
  n: MINI_KNIGHT,
  b: MINI_BISHOP,
  r: MINI_ROOK,
  q: MINI_QUEEN,
  k: MINI_KING,
};

// ---------------------------------------------------------------- frozen (Zugzwang)
/** The ice ramp, light to dark; the ink outline stays. */
const ICE_RAMP = ["#ffffff", "#d6f0ff", "#8fd0ff", "#5aa8e8", "#3f78c8"] as const;

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

const frozenCache = new WeakMap<Palette, Palette>();

/**
 * The palette swapped to ice: every colour but the ink becomes the ice tone of its brightness,
 * so a frozen workshop keeps its shape and shading. Cached per palette object.
 */
export function frozenPalette(palette: Palette): Palette {
  const cached = frozenCache.get(palette);
  if (cached) return cached;
  const out: Record<string, string> = {};
  for (const [key, color] of Object.entries(palette)) {
    if (key === "o") {
      out[key] = color;
      continue;
    }
    const l = luminance(color);
    const index = Math.min(ICE_RAMP.length - 1, Math.max(0, Math.floor((1 - l) * ICE_RAMP.length)));
    out[key] = ICE_RAMP[index];
  }
  frozenCache.set(palette, out);
  return out;
}
