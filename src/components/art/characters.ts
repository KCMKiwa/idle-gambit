// Characters are chess pieces with faces (SPEC §9): a chunky 24×24 body per piece type, a face
// (eyes that blink, a mouth per mood) and one accessory, each with its own palette. Everything
// is drawn on one 24×28 canvas: the body sits on the bottom edge and the top four rows are
// headroom for hats, flags and crowns.
import type { PieceType } from "@/lib/chess";
import type { RivalId } from "@/lib/game";
import { sprite, type Palette, type SpriteData } from "./spriteData";

export const CHARACTER_WIDTH = 24;
export const CHARACTER_HEIGHT = 28;
/** Rows of headroom above the body. */
export const BODY_TOP = 4;

export type Mood = "idle" | "happy" | "sad" | "angry";
export const MOODS: readonly Mood[] = ["idle", "happy", "sad", "angry"];

// ---------------------------------------------------------------- bodies (24×24)
const BODY_PAWN = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  ".........oooooo.........",
  ".......oohhhhbboo.......",
  "......ohhhbbbbbbso......",
  ".....ohhbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbsso.....",
  ".....obbbbbbbbbbsso.....",
  "......obbbbbbbbsso......",
  ".......oobbbbssoo.......",
  "......ohbbbbbbbbso......",
  ".......oddddddddo.......",
  ".......ohbbbbbbso.......",
  "......ohbbbbbbbsso......",
  ".....ohbbbbbbbbbsso.....",
  "....oobbbbbbbbbbssoo....",
  "....ohhbbbbbbbbbbbso....",
  "....obsssssssssssddo....",
  "....oooooooooooooooo....",
]);
const BODY_KNIGHT = sprite([
  "..............oo........",
  ".............ohso.......",
  "........ooooohbso.......",
  "........ohhbbbbbso......",
  ".......ohhbbbbbbbso.....",
  "......ohbbbbbbbbbsdo....",
  ".....ohbbbbbbbbbbbsso...",
  "....ohbbbbbbbbbbbbsdo...",
  "...ohbbbbbbbbbbbbbsso...",
  "..ohbbbbbbbbbbbbbbsdo...",
  ".ohbbbbbbbbbbbbbbbsso...",
  ".obbbbbbbbbbbbbbbbsdo...",
  ".obbbbbbbssbbbbbbbsso...",
  ".obbbbbsooosbbbbbbsdo...",
  "..oooooo..ohbbbbbbsso...",
  ".........ohbbbbbbbsdo...",
  "........ohbbbbbbbbsso...",
  ".......ohbbbbbbbbbsdo...",
  "......ohbbbbbbbbbbsso...",
  ".....ohbbbbbbbbbbbsoo...",
  "....oobbbbbbbbbbssoo....",
  "....ohhbbbbbbbbbbbso....",
  "....obsssssssssssddo....",
  "....oooooooooooooooo....",
]);
const BODY_BISHOP = sprite([
  "...........oo...........",
  "..........ohso..........",
  ".........oohsoo.........",
  "........oohbbsoo........",
  ".......oohhbbbooo.......",
  "......oohhbbbobsoo......",
  ".....oohbbbbbbbbsoo.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbsso.....",
  ".....obbbbbbbbbbsso.....",
  "......obbbbbbbbsso......",
  ".......oobbbbssoo.......",
  "......ohbbbbbbbbso......",
  ".......oddddddddo.......",
  ".......ohbbbbbbso.......",
  "......ohbbbbbbbsso......",
  ".....ohbbbbbbbbbsso.....",
  "....oobbbbbbbbbbssoo....",
  "....ohhbbbbbbbbbbbso....",
  "....obsssssssssssddo....",
  "....oooooooooooooooo....",
]);
const BODY_ROOK = sprite([
  "........................",
  "........................",
  "....oooo..oooo..oooo....",
  "....ohbo..ohbo..obso....",
  "....ohbboobbbboobbso....",
  "....ohbbbbbbbbbbbbso....",
  "....obbbbbbbbbbbbsso....",
  ".....osssssssssssdo.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbsso.....",
  ".....ohbbbbbbbbbsso.....",
  ".....ohbbbbbbbbbsso.....",
  ".....ohbbbbbbbbbsso.....",
  ".....obbbbbbbbbbsso.....",
  ".....obbbbbbbbbssso.....",
  "...ooohbbbbbbbbbbsooo...",
  "...ohhbbbbbbbbbbbbbso...",
  "...obsssssssssssssddo...",
  "...oooooooooooooooooo...",
]);
const BODY_QUEEN = sprite([
  "........................",
  "......oo...oo...oo......",
  ".....ohho.ohho.ohso.....",
  ".....ohbo.ohbo.obso.....",
  ".....ohbbobbbbobbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....osssssssssssdo.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbsso.....",
  ".....obbbbbbbbbbsso.....",
  ".....obbbbbbbbbssso.....",
  "......obbbbbbbbsso......",
  ".......oobbbbssoo.......",
  "......ohbbbbbbbbso......",
  ".......oddddddddo.......",
  "......ohbbbbbbbsso......",
  ".....ohbbbbbbbbbsso.....",
  "....oobbbbbbbbbbssoo....",
  "....ohhbbbbbbbbbbbso....",
  "....obsssssssssssddo....",
  "....oooooooooooooooo....",
]);
const BODY_KING = sprite([
  "...........oo...........",
  "..........ohso..........",
  ".........ohbbso.........",
  "..........obso..........",
  ".....oooooobsoooooo.....",
  ".....ohhbbbbbbbbbso.....",
  ".....osssssssssssdo.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbbso.....",
  ".....ohbbbbbbbbbsso.....",
  ".....obbbbbbbbbbsso.....",
  ".....obbbbbbbbbssso.....",
  "......obbbbbbbbsso......",
  ".......oobbbbssoo.......",
  "......ohbbbbbbbbso......",
  ".......oddddddddo.......",
  "......ohbbbbbbbsso......",
  ".....ohbbbbbbbbbsso.....",
  "....oobbbbbbbbbbssoo....",
  "....ohhbbbbbbbbbbbso....",
  "....obsssssssssssddo....",
  "....oooooooooooooooo....",
]);

// ---------------------------------------------------------------- faces (10×9)
// `e` eye, `w` glint or teeth, `m` mouth, `T` tongue, `t` tear. Front faces have two eyes;
// the knight is drawn in profile and has its own set with one eye and the mouth on the muzzle.
const EYES_FRONT = sprite([
  "..........",
  ".we....we.",
  ".ee....ee.",
  ".ee....ee.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const EYES_FRONT_SHUT = sprite([
  "..........",
  "..........",
  "..........",
  ".ee....ee.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const EYES_FRONT_HAPPY = sprite([
  "..........",
  ".e......e.",
  "e.e....e.e",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const EYES_FRONT_SAD = sprite([
  "..........",
  "..e....e..",
  ".ee....ee.",
  ".ee....ee.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const EYES_FRONT_ANGRY = sprite([
  "..........",
  ".e......e.",
  ".ee....ee.",
  ".ee....ee.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const MOUTH_FRONT_IDLE = sprite([
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
  "...m..m...",
  "....mm....",
  "..........",
  "..........",
]);
const MOUTH_FRONT_HAPPY = sprite([
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
  "..mmmmmm..",
  "...mTTm...",
  "....mm....",
  "..........",
]);
const MOUTH_FRONT_SAD = sprite([
  "..........",
  "..........",
  "..........",
  "..........",
  ".t........",
  ".t..mm....",
  "...m..m...",
  "..........",
  "..........",
]);
const MOUTH_FRONT_ANGRY = sprite([
  "ee......ee",
  "..ee..ee..",
  "..........",
  "..........",
  "..........",
  "...mmmm...",
  "...mwwm...",
  "...mmmm...",
  "..........",
]);

const EYES_SIDE = sprite([
  "..........",
  ".......we.",
  ".......ee.",
  ".......ee.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const EYES_SIDE_SHUT = sprite([
  "..........",
  "..........",
  "..........",
  ".......ee.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const EYES_SIDE_HAPPY = sprite([
  "..........",
  ".......e..",
  "......e.e.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const EYES_SIDE_SAD = sprite([
  "..........",
  ".......e..",
  ".......ee.",
  ".......ee.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const EYES_SIDE_ANGRY = sprite([
  "..........",
  "........e.",
  ".......ee.",
  ".......ee.",
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
]);
const MOUTH_SIDE_IDLE = sprite([
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
  ".m........",
  "....m.....",
  "mmmm......",
  "..........",
]);
const MOUTH_SIDE_HAPPY = sprite([
  "..........",
  "..........",
  "..........",
  "..........",
  "..........",
  ".m........",
  "mmmmm.....",
  "mTTTm.....",
  ".mmm......",
]);
const MOUTH_SIDE_SAD = sprite([
  "..........",
  "..........",
  "..........",
  "..........",
  "........t.",
  ".m......t.",
  "..........",
  "mmm.......",
  "...m......",
]);
const MOUTH_SIDE_ANGRY = sprite([
  "........ee",
  "......ee..",
  "..........",
  "..........",
  "..........",
  ".m........",
  "mmmm......",
  "wwwm......",
  "mmmm......",
]);

// ---------------------------------------------------------------- accessories (24×28)
// `A` `B` `C` are the accessory's light, mid and dark tone, `D` its accent, `E` `F` a second
// material, `w` white, `o` ink.
const ACC_CAP = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  ".........oooooo.........",
  ".......ooAAAAABoo.......",
  "......oAABBBBBBBCo......",
  ".....oABBBBBBBBBBCo.....",
  ".oooooCCCCCCCCCCCCo.....",
  "oAAAAAooooooooooooo.....",
  ".ooooo..................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_BOW = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "..............oo...oo...",
  ".............oAAo.oABo..",
  ".............oABBoBBCo..",
  ".............oABBDBBCo..",
  ".............oABBoBBCo..",
  ".............oBCo.oCCo..",
  "..............oo...oo...",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_PLUME = sprite([
  "........................",
  "...................ooo..",
  ".................ooAAAo.",
  "................oAABBBCo",
  "................oABBBCCo",
  ".................oBBCCo.",
  ".................oBCo...",
  ".................oCo....",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_HEADBAND = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "....oAAAAAAAAAAAAABoooo.",
  "....oABBBBBBBBBBBBBoABo.",
  "...................oAoBo",
  "...................oBoo.",
  "...................ooo..",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_SHADES = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  ".....oooooooooooooo.....",
  "......oACCCooACCCo......",
  "......oCCCCooCCCCo......",
  ".......oooo..oooo.......",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_FLAG = sprite([
  "..........ooooooooo.....",
  "..........oToAAAAABo....",
  "..........oToABBBBo.....",
  "..........oToAAAAABo....",
  "..........oTooooooo.....",
  "..........oTo...........",
  "..........oTo...........",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_BEARD = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "......oAAAAAAAABBo......",
  "......oAAAAAAAABBo......",
  ".......oAAAAAABBo.......",
  ".......oAAAAAABBo.......",
  "........oAAAABBo........",
  "........oAAAABBo........",
  ".........oAABBo.........",
  "..........oABo..........",
  "...........oo...........",
  "........................",
  "........................",
]);
const ACC_CROWN = sprite([
  "........................",
  ".....oo....oo....oo.....",
  "....oDDo..oDDo..oDDo....",
  "....oAAAooAAAAooABBo....",
  "....oAAAAAAAAAAAABBo....",
  "....oAABBBBBBBBBBBCo....",
  "....oABDBBBDDBBBDBCo....",
  "....oBBBBBBBBBBBBCCo....",
  "....oCCCCCCCCCCCCCCo....",
  "....oooooooooooooooo....",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_CAPE = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "......oooooooooooo......",
  "....ooEEEEEEEEEEEEoo....",
  "...oEEEEEEEEEEEEEEEFo...",
  "..oEEEEEEEEEEEEEEEEFFo..",
  "..oEEEEEEEEEEEEEEEEFFo..",
  ".oEEEEEEEEEEEEEEEEEEFFo.",
  ".oEEEEEEEEEEEEEEEEEEFFo.",
  ".oEEEEEEEEEEEEEEEEEEFFo.",
  ".oEEEEEEEEEEEEEEEEEFFFo.",
  ".owwwowwwowwwowwwowwwwo.",
  ".oooooooooooooooooooooo.",
]);
const ACC_MORTARBOARD = sprite([
  "........................",
  "........................",
  "........................",
  "..........oooo..........",
  ".......oooAAAAooo.......",
  "....oooAAAAAAAAAAooo....",
  "..ooAAAAAAAAAAAABBBBoo..",
  "....oooBBBBBBBBBBoooDo..",
  "......oCCCCCCCCCCo.oDo..",
  "......oooooooooooo.oDo..",
  "..................oDDDo.",
  "...................ooo..",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_WHISTLE = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  ".................EE.....",
  "...............EE.......",
  ".........oooooE.........",
  "........oAAoAAo.........",
  "........oooAABo.........",
  "..........oooo..........",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_LENSES = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  ".......BBBB..BBBB.......",
  ".......BBBB..BBBB.......",
  ".......BBBB..BBBB.......",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);
const ACC_GLASSES = sprite([
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  ".......AAAA..AAAA.......",
  ".....AA....AA....AA.....",
  "......A....AA....A......",
  "......A....AA....A......",
  ".......AAAA..AAAA.......",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);

// Version 3: the foreman's hard hat (on the knight, brim to the front, left). Tones A–C.
const ACC_HARD_HAT = sprite([
  "........................",
  "..........oooooo........",
  "........ooAABBBBoo......",
  ".......oAABBBBBBBCo.....",
  "......oAABBBBBBBBCCo....",
  "......oABBBBBBBBBCCo....",
  "..oooooooooooooooooooo..",
  "..oAAABBBBBBBBBBBBBCCo..",
  "..oooooooooooooooooooo..",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
]);

// ---------------------------------------------------------------- composition tables
export interface CharacterBody {
  readonly sprite: SpriteData;
  /** Which face set fits: two eyes from the front, or the knight's profile. */
  readonly view: "front" | "side";
  /** Top-left corner of the 10×9 face on the body sprite. */
  readonly faceX: number;
  readonly faceY: number;
}

/** The chunky body of each piece type. */
export const CHARACTER_BODIES: Readonly<Record<PieceType, CharacterBody>> = {
  p: { sprite: BODY_PAWN, view: "front", faceX: 7, faceY: 6 },
  n: { sprite: BODY_KNIGHT, view: "side", faceX: 2, faceY: 5 },
  b: { sprite: BODY_BISHOP, view: "front", faceX: 7, faceY: 6 },
  r: { sprite: BODY_ROOK, view: "front", faceX: 7, faceY: 8 },
  q: { sprite: BODY_QUEEN, view: "front", faceX: 7, faceY: 7 },
  k: { sprite: BODY_KING, view: "front", faceX: 7, faceY: 7 },
};

export interface CharacterFace {
  /** The eyes; they blink when `shut` exists. */
  readonly eyes: SpriteData;
  readonly shut: SpriteData | null;
  /** Mouth, brows and tears: everything that does not blink. */
  readonly rest: SpriteData;
}

export const CHARACTER_FACES: Readonly<Record<CharacterBody["view"], Readonly<Record<Mood, CharacterFace>>>> = {
  front: {
    idle: { eyes: EYES_FRONT, shut: EYES_FRONT_SHUT, rest: MOUTH_FRONT_IDLE },
    happy: { eyes: EYES_FRONT_HAPPY, shut: null, rest: MOUTH_FRONT_HAPPY },
    sad: { eyes: EYES_FRONT_SAD, shut: EYES_FRONT_SHUT, rest: MOUTH_FRONT_SAD },
    angry: { eyes: EYES_FRONT_ANGRY, shut: EYES_FRONT_SHUT, rest: MOUTH_FRONT_ANGRY },
  },
  side: {
    idle: { eyes: EYES_SIDE, shut: EYES_SIDE_SHUT, rest: MOUTH_SIDE_IDLE },
    happy: { eyes: EYES_SIDE_HAPPY, shut: null, rest: MOUTH_SIDE_HAPPY },
    sad: { eyes: EYES_SIDE_SAD, shut: EYES_SIDE_SHUT, rest: MOUTH_SIDE_SAD },
    angry: { eyes: EYES_SIDE_ANGRY, shut: EYES_SIDE_SHUT, rest: MOUTH_SIDE_ANGRY },
  },
};

/** One accessory: a layer over everything, optionally one behind the body (a cape) and one
 * between the body and the face (the lenses of a pair of glasses). */
export interface Accessory {
  readonly front?: SpriteData;
  readonly back?: SpriteData;
  readonly under?: SpriteData;
  /** Sunglasses: the eyes are not drawn. */
  readonly hidesEyes?: boolean;
}

export const ACCESSORIES = {
  cap: { front: ACC_CAP },
  bow: { front: ACC_BOW },
  plume: { front: ACC_PLUME },
  headband: { front: ACC_HEADBAND },
  shades: { front: ACC_SHADES, hidesEyes: true },
  flag: { front: ACC_FLAG },
  beard: { front: ACC_BEARD },
  crownAndCape: { front: ACC_CROWN, back: ACC_CAPE },
  mortarboard: { front: ACC_MORTARBOARD },
  whistle: { front: ACC_WHISTLE },
  glasses: { front: ACC_GLASSES, under: ACC_LENSES },
  hardHat: { front: ACC_HARD_HAT },
} as const satisfies Record<string, Accessory>;

export type AccessoryName = keyof typeof ACCESSORIES;

/** A character: which piece, which colours, which accessory. */
export interface CharacterDef {
  readonly name: string;
  readonly piece: PieceType;
  /** Body tones `o h b s d`, face colours `e w m T t`, accessory tones `A`–`F` and `T`. */
  readonly palette: Palette;
  readonly accessory?: Accessory;
}

const INK = "#0f0a14";

/** Face colours every character shares; a palette may override them (light eyes on a dark body). */
export const FACE_COLORS: Palette = { o: INK, e: INK, w: "#ffffff", m: INK, T: "#ff5d5d", t: "#5db7ff" };

function tones(h: string, b: string, s: string, d: string): Palette {
  return { h, b, s, d };
}

/** A complete character palette: shared face colours, body tones, then the accessory's tones. */
export function characterPalette(body: Palette, accessory: Palette = {}): Palette {
  return { ...FACE_COLORS, ...body, ...accessory };
}

const RED = { A: "#ff9a9a", B: "#ff5d5d", C: "#c2343f" };
const GOLD = { A: "#ffe58a", B: "#ffc94a", C: "#c98a1b" };

/** The eight rivals (SPEC §7), keyed by rival id. */
export const RIVAL_CHARACTERS: Readonly<Record<RivalId, CharacterDef>> = {
  pete: {
    name: "Pete the Pawn-Pusher",
    piece: "p",
    palette: characterPalette(tones("#d6f7a8", "#8ddc5a", "#56b23f", "#2f7d32"), RED),
    accessory: ACCESSORIES.cap,
  },
  bianca: {
    name: "Bianca Bishop",
    piece: "b",
    palette: characterPalette(tones("#ffffff", "#ffdcea", "#f4a6c6", "#c96d9b"), {
      A: "#a8e4ff",
      B: "#5db7ff",
      C: "#2f7fd0",
      D: "#ffe58a",
    }),
    accessory: ACCESSORIES.bow,
  },
  knightley: {
    name: "Sir Knightley",
    piece: "n",
    palette: characterPalette(tones("#dcefff", "#86bcf5", "#4f88d6", "#2f5aa3"), RED),
    accessory: ACCESSORIES.plume,
  },
  rosa: {
    name: "Rookmaster Rosa",
    piece: "r",
    palette: characterPalette(tones("#ffc9c2", "#ff7f7a", "#da4c58", "#a02a3c"), { A: "#ffffff", B: "#d6cbe6" }),
    accessory: ACCESSORIES.headband,
  },
  queenie: {
    name: "Queenie Gambit",
    piece: "q",
    palette: characterPalette(tones("#c4fff2", "#55dcc6", "#2aa596", "#1a756f"), { A: "#b9a9c9", C: "#2a1850" }),
    accessory: ACCESSORIES.shades,
  },
  castellan: {
    name: "The Castellan",
    piece: "r",
    palette: characterPalette(tones("#f6f2ea", "#c7c1cf", "#918aa5", "#5d5673"), { ...RED, T: "#b97a48" }),
    accessory: ACCESSORIES.flag,
  },
  zug: {
    name: "Professor Zugzwang",
    piece: "b",
    palette: characterPalette(tones("#c2beff", "#7672e6", "#4d48ba", "#2f2b85"), { A: "#ffffff", B: "#d6cbe6" }),
    accessory: ACCESSORIES.beard,
  },
  champion: {
    name: "The Club Champion",
    piece: "k",
    palette: characterPalette(tones("#ead2ff", "#b678ff", "#7f45d6", "#52288f"), {
      ...GOLD,
      D: "#ff5d5d",
      E: "#ff5d5d",
      F: "#c2343f",
    }),
    accessory: ACCESSORIES.crownAndCape,
  },
};

/** The academy staff: a student, a coach and the manager. */
export const STAFF_CHARACTERS = {
  student: {
    name: "Student",
    piece: "p",
    palette: characterPalette(tones("#ffffff", "#fff0cf", "#dcb57b", "#a9794a"), {
      A: "#8fd0ff",
      B: "#3f8fe0",
      C: "#2a5fa8",
      D: "#ffc94a",
    }),
    accessory: ACCESSORIES.mortarboard,
  },
  coach: {
    name: "Coach",
    piece: "n",
    palette: characterPalette(tones("#ffe0b0", "#f5a85e", "#cb763a", "#8f4a22"), {
      A: "#ffffff",
      B: "#b9a9c9",
      E: "#ff5d5d",
    }),
    accessory: ACCESSORIES.whistle,
  },
  manager: {
    name: "Manager",
    piece: "b",
    palette: characterPalette(tones("#f3ffc9", "#c5e66c", "#8fb53f", "#5f822a"), { A: "#c2343f", B: "#e6f5ff" }),
    accessory: ACCESSORIES.glasses,
  },
} as const satisfies Record<string, CharacterDef>;

export type StaffId = keyof typeof STAFF_CHARACTERS;
export type CharacterId = RivalId | StaffId;

/** Every character by id. */
export const CHARACTERS: Readonly<Record<CharacterId, CharacterDef>> = { ...RIVAL_CHARACTERS, ...STAFF_CHARACTERS };

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];
