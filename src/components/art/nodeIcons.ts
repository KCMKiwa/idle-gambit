// The node icons of the Opening Tree (SPEC §14.6), 16×16: one per icon key of the tree data.
// Same rules as the 12×12 set (ink outline, light from the top left) and the same palette plus a
// few tones (skin, cream shade, slate, violet). Where the 12×12 set or the chess pieces already
// say it, the icon reuses that drawing: padded to 16×16 (the 12×12 icons) or recoloured to cream
// (the pieces). The rest is drawn here (the chisel again, bigger than the 12×12 one).
import { ICON_PALETTE, ICONS } from "./icons";
import { PIECE_SPRITES } from "./pieces";
import { sprite, type Palette, type SpriteData } from "./spriteData";

export const NODE_ICON_SIZE = 16;

/** The icon palette plus the tones of the node icons. */
export const NODE_ICON_PALETTE: Palette = {
  ...ICON_PALETTE,
  h: "#f5c08a", // skin
  H: "#c98a5a", // skin shade
  C: "#dcb57b", // cream shade
  D: "#a9794a", // deepest cream
  K: "#3a2f4b", // slate (--raised)
  L: "#6a5a8a", // slate highlight
  J: "#241c30", // deepest slate
  N: "#2a5fa8", // dark blue
  v: "#b06cff", // violet (--crown)
  V: "#d9c2ff", // pale violet
  P: "#7a3fd0", // dark violet
};

/** A 12×12 icon in the middle of a 16×16 canvas. */
function pad16(data: SpriteData, dx = 2, dy = 2): SpriteData {
  const empty = ".".repeat(NODE_ICON_SIZE);
  const rows: string[] = [];
  for (let y = 0; y < NODE_ICON_SIZE; y++) {
    const src = data.rows[y - dy];
    rows.push(src === undefined ? empty : `${".".repeat(dx)}${src}${".".repeat(NODE_ICON_SIZE - dx - data.w)}`);
  }
  return sprite(rows);
}

/** `top` drawn over `base` at (x, y); `.` in `top` lets the base through. */
function overlay(base: SpriteData, top: SpriteData, x: number, y: number): SpriteData {
  const rows = base.rows.map((row, ry) => {
    const src = top.rows[ry - y];
    if (src === undefined) return row;
    return [...row].map((key, rx) => (src[rx - x] !== undefined && src[rx - x] !== "." ? src[rx - x] : key)).join("");
  });
  return sprite(rows);
}

/** The sprite with its palette keys swapped (`map[key]`, others kept). */
function recolor(data: SpriteData, map: Readonly<Record<string, string>>): SpriteData {
  return sprite(data.rows.map((row) => [...row].map((key) => map[key] ?? key).join("")));
}

/** A chess piece in cream, with the node palette's keys. */
const CREAM_PIECE = { h: "w", b: "c", s: "C", d: "D" } as const;

/** Steady Hands: an open hand. */
const HAND = sprite([
  "................",
  ".......oo.......",
  "......ohHooo....",
  "....ooohHohHo...",
  "...ohHohHohHooo.",
  "...ohHohHohHohHo",
  "...ohHohHohHohHo",
  ".ooohHohHohHohHo",
  "ohhohHohHohHohHo",
  "ohHohhhhhhhhhhHo",
  "ohhhhhhhhhhhhhHo",
  ".ohhhhhhhhhhhhHo",
  ".ohhhhhhhhhhhHHo",
  "..ohhhhhhhhhHHo.",
  "...ohhhhhhhHHo..",
  "...ooooooooooo..",
]);

/** Perfect Cut: a bright four-point spark. */
const SPARK = sprite([
  ".......oo.......",
  "......oyyo......",
  "......oywo......",
  "......oywo......",
  ".....oywwgo.....",
  "..oooywwwwgooo..",
  ".oyyywwwwwwgggo.",
  "oyywwwwwwwwwwggo",
  "oggwwwwwwwwwwGGo",
  ".oggggwwwwgGGGo.",
  "..ooogwwwwGooo..",
  ".....ogwwGo.....",
  "......ogGo......",
  "......ogGo......",
  "......oGGo......",
  ".......oo.......",
]);

/** The Apprentice: a little cream pawn in a blue cap. */
const APPRENTICE = sprite([
  "................",
  "......oooo......",
  ".....obbbBo.....",
  "....obbbbBBo....",
  "...ooooooooooo..",
  "....ocwccCo.....",
  "....occccCo.....",
  ".....occCo......",
  "....oCCCCCo.....",
  ".....owcCo......",
  "....owccCCo.....",
  "....occccCo.....",
  "...occcccCCo....",
  "..owcccccCCCo...",
  "..oCCCCCCDDDo...",
  "..ooooooooooo...",
]);

/** Fork: a dinner fork (the chess pun). */
const FORK = sprite([
  "................",
  ".....o.o.o.o....",
  "....owomomomo...",
  "....owomomomo...",
  "....owomomoMo...",
  "....ommmmmmMo...",
  "....ommmmmMMo...",
  ".....ommmMMo....",
  "......omMo......",
  "......omMo......",
  "......omMo......",
  ".....owmMMo.....",
  ".....ommMMo.....",
  ".....ommMMo.....",
  "......oMMo......",
  ".......oo.......",
]);

/** Immortal: a faceted gem, the jackpot. */
const IMMORTAL = sprite([
  "................",
  ".y..............",
  "ywy.oooooooo....",
  ".y.owwbbbvvPo...",
  "..owbbbbvvvvPo..",
  ".oooooooooooooo.",
  ".obwbbbvvvvvPPo.",
  "..obbbbvvvvPPo..",
  "...obbbvvvPPo...",
  "....obbvvPPo....",
  ".....obvPPo.....",
  "......ovPo....y.",
  ".......oo....ywy",
  "..............y.",
  "................",
  "................",
]);

/** Golden Knight luck: an iron horseshoe with gold nails. */
const HORSESHOE = sprite([
  "................",
  "................",
  ".oooo......oooo.",
  ".owmo......owMo.",
  ".ogmo......ogMo.",
  ".ommo......omMo.",
  ".ommo......omMo.",
  ".ogmo......ogMo.",
  ".ommMo....omMMo.",
  ".owmmMooooommMo.",
  "..owmmmmmmmMMo..",
  "...oommmmMMoo...",
  ".....oooooo.....",
  "................",
  "................",
  "................",
]);

/** Luck: a four-leaf clover. */
const CLOVER = sprite([
  "................",
  "..oooo....oooo..",
  ".oweeeo..oeeeEo.",
  ".oeeeeEooeeeeEo.",
  ".oeeeeEEeeeeeEo.",
  "..oeeeEEEeeeEo..",
  "...ooeEEEEeoo...",
  "..oeeeEEEeeeEo..",
  ".oeeeeEEeeeeEEo.",
  ".oeEEEEooeEEEEo.",
  ".oEEEEo..oEEEEo.",
  "..oooo.oEo.ooo..",
  "........oEo.....",
  ".........oEo....",
  "..........oo....",
  "................",
]);

/** Brilliancy puzzle: a jigsaw piece. */
const PUZZLE = sprite([
  "................",
  "......ooo.......",
  ".....obbBo......",
  ".....obbBo......",
  "..oooobbBoooo...",
  "..owbbbbbbbBo...",
  "..obbbbbbbbBo...",
  "..obbbbbbbbBooo.",
  "..obbbbbbbbbbBo.",
  "..obbbbbbbbbbBo.",
  "..obbbbbbbbBooo.",
  "..obbbbbbbbBo...",
  "..oBbbbbbbBBo...",
  "..oBBBBBBBBBo...",
  "..ooooooooooo...",
  "................",
]);

/** A water drop (for the thaw). */
const DROP = sprite([
  "..o..",
  ".obo.",
  "obwbo",
  "obbBo",
  ".oBo.",
  "..o..",
]);

/** Zugzwang thaws faster: an ice crystal dripping. */
const THAW = overlay(pad16(ICONS.ice, 0, 1), DROP, 11, 9);

/** Sponsors: a money bag with a gold coin on it. */
const SPONSOR = sprite([
  "................",
  "....oooooooo....",
  "....ocwccCCo....",
  ".....ogggGo.....",
  "......occo......",
  "....ooccCCoo....",
  "...occcccCCCo...",
  "..occcoooocCCo..",
  ".occcoyggGocCCo.",
  ".occcoyggGocCCo.",
  ".occcoggGGocCCo.",
  ".occccooooccCCo.",
  ".occcccccccccCDo",
  "..oCCCCCCCCDDo..",
  "...oooooooooo...",
  "................",
]);

const PERCENT = sprite([
  "rr...r",
  "rr..r.",
  "...r..",
  "..r...",
  ".r..rr",
  "r...rr",
]);

/** Cheaper: a gold price tag with a red per cent sign. */
const DISCOUNT = overlay(
  sprite([
    "................",
    "................",
    "....oooooooooooo",
    "...oyyyyyyyyyyGo",
    "..oyyyyyyyyyyyGo",
    ".oyyyyyyyyyyyyGo",
    "oyyooyyyyyyyyyGo",
    "oyyooyyyyyyyyyGo",
    ".oyyyyyyyyyyyGGo",
    "..oyyyyyyyyyyGGo",
    "...oGGGGGGGGGGGo",
    "....oooooooooooo",
    "................",
    "................",
    "................",
    "................",
  ]),
  PERCENT,
  7,
  4,
);

/** Carving Tools: a blue toolbox. */
const TOOLS = sprite([
  "................",
  "................",
  ".....oooooo.....",
  ".....om..Mo.....",
  ".oooooooooooooo.",
  ".obbbbbbbbbbBNo.",
  ".oBBBBBBBBBBBNo.",
  ".oooooommoooooo.",
  ".oBBBBBMMBBBBNo.",
  ".oBBBBBBBBBBBNo.",
  ".oBBBBBBBBBBBNo.",
  ".oBBBBBBBBBBNNo.",
  ".oNNNNNNNNNNNNo.",
  ".oooooooooooooo.",
  "................",
  "................",
]);

/** The carving chisel, big: a wooden handle, a metal ferrule and the blade. */
const CHISEL = sprite([
  "...........oooo.",
  "..........otttTo",
  ".........otttTTo",
  "........otttTTo.",
  ".......otttTTo..",
  "......owmmMMo...",
  ".....owmmMMo....",
  "......omMo......",
  ".....omMo.......",
  "....omMo........",
  "...owMo.........",
  "..owMo..........",
  ".owMo...........",
  "oMMo............",
  "ooo.............",
  "................",
]);

/** A longer fuse: a bomb with a lit fuse. */
const FUSE = sprite([
  "..........o.....",
  ".........oyo....",
  "........oywyo...",
  ".........oyo....",
  "........oto.....",
  "......ooto......",
  ".....oMMMo......",
  "....ooMMMoo.....",
  "...ooKKKKoo.....",
  "..oLLKKKKKKo....",
  ".oLwLKKKKKKJo...",
  ".oLLKKKKKKKJo...",
  ".oLKKKKKKKJJo...",
  ".oKKKKKKKJJJo...",
  "..oKKKKKJJJo....",
  "...oooooooo.....",
]);

/** The fight's defence: a blue shield with a metal rim. */
const SHIELD = sprite([
  "................",
  ".oooooooooooooo.",
  ".omwmmmmmmmmmMo.",
  ".ombbbbcbbbbBMo.",
  ".ombwbbcbbbbBMo.",
  ".omccccccccccMo.",
  ".ombbbbcbbbbBMo.",
  ".ombbbbcbbbBBMo.",
  "..ombbbcbbbBMo..",
  "..ombbbcbbBBMo..",
  "...ombbcbBBMo...",
  "....ombcBBMo....",
  ".....omBBMo.....",
  "......omMo......",
  ".......oo.......",
  "................",
]);

/** Castling: a castle with a gate. */
const CASTLE = sprite([
  "................",
  "................",
  ".ooo..oooo..ooo.",
  ".omo..omMo..oMo.",
  ".omoooomMooooMo.",
  ".omwmmmmmmmmmMo.",
  ".ommmmmmmmmmmMo.",
  ".ommmmmmmmmmmMo.",
  ".ommmooooommmMo.",
  ".ommmoKKKommmMo.",
  ".ommmoKKKommmMo.",
  ".ommmoKKKommmMo.",
  ".oMMMoKKKoMMMMo.",
  ".oooooooooooooo.",
  "................",
  "................",
]);

const piece = (type: keyof typeof PIECE_SPRITES) => recolor(PIECE_SPRITES[type], CREAM_PIECE);

/** Overtime (a double batch): two pawns, one behind the other. */
const OVERTIME = overlay(
  overlay(sprite(Array.from({ length: 16 }, () => ".".repeat(16))), recolor(PIECE_SPRITES.p, { h: "C", b: "C", s: "D", d: "T" }), -3, 0),
  piece("p"),
  3,
  0,
);

/**
 * Every icon key the tree data may use (SPEC §14.6), in the order of the spec's list. The tree
 * data uses only these; `NODE_ICONS` has one 16×16 drawing for each.
 */
export const NODE_ICON_KEYS = [
  "king",
  "pawn",
  "knight",
  "bishop",
  "rook",
  "queen",
  "chisel",
  "hand",
  "spark",
  "apprentice",
  "fork",
  "star",
  "immortal",
  "horseshoe",
  "clover",
  "puzzle",
  "thaw",
  "coin",
  "coinStack",
  "sponsor",
  "discount",
  "flame",
  "clock",
  "tables",
  "queue",
  "tools",
  "overtime",
  "coach",
  "moon",
  "hourglass",
  "hardHat",
  "swords",
  "fuse",
  "shield",
  "heart",
  "castle",
  "trophy",
  "crown",
] as const;

export type NodeIconKey = (typeof NODE_ICON_KEYS)[number];

export const NODE_ICONS: Readonly<Record<NodeIconKey, SpriteData>> = {
  king: piece("k"),
  pawn: piece("p"),
  knight: piece("n"),
  bishop: piece("b"),
  rook: piece("r"),
  queen: piece("q"),
  chisel: CHISEL,
  hand: HAND,
  spark: SPARK,
  apprentice: APPRENTICE,
  fork: FORK,
  star: pad16(ICONS.star),
  immortal: IMMORTAL,
  horseshoe: HORSESHOE,
  clover: CLOVER,
  puzzle: PUZZLE,
  thaw: THAW,
  coin: pad16(ICONS.coin),
  coinStack: pad16(ICONS.coinStack),
  sponsor: SPONSOR,
  discount: DISCOUNT,
  flame: pad16(ICONS.flame),
  clock: pad16(ICONS.clock),
  tables: pad16(ICONS.tables),
  queue: pad16(ICONS.queue),
  tools: TOOLS,
  overtime: OVERTIME,
  coach: pad16(ICONS.whistle),
  moon: pad16(ICONS.moon),
  hourglass: pad16(ICONS.hourglass),
  hardHat: pad16(ICONS.hardHat),
  swords: pad16(ICONS.swords),
  fuse: FUSE,
  shield: SHIELD,
  heart: pad16(ICONS.heart),
  castle: CASTLE,
  trophy: pad16(ICONS.trophy),
  crown: pad16(ICONS.crown),
};

/** True for a string that is a node icon key (the tree data is checked against it in tests). */
export function isNodeIconKey(key: string): key is NodeIconKey {
  return (NODE_ICON_KEYS as readonly string[]).includes(key);
}
