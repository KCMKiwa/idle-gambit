// The icon set, 12×12 (SPEC §9). All icons share one palette, so they sit together in a row:
// ink outline, light from the top left, at most three tones per material.
import { sprite, type Palette, type SpriteData } from "./spriteData";

export const ICON_SIZE = 12;

export const ICON_PALETTE: Palette = {
  o: "#0f0a14", // ink
  w: "#ffffff",
  c: "#fff4dc", // cream
  y: "#ffe58a", // light gold
  g: "#ffc94a", // gold
  G: "#c98a1b", // dark gold
  n: "#ff9a3c", // orange
  r: "#ff5d5d", // red
  R: "#c2343f", // dark red
  k: "#7d2231", // deepest red
  p: "#ffb0b0", // pink highlight
  b: "#8fd0ff", // light blue
  B: "#3f8fe0", // blue
  e: "#5fd36a", // green
  E: "#2f9a45", // dark green
  m: "#d6cbe6", // metal
  M: "#8d7aa8", // dark metal
  t: "#b97a48", // wood
  T: "#7a4c2a", // dark wood
};

const INSIGHT = sprite([
  "....oooo....",
  "...oywyyo...",
  "..oywyyygo..",
  "..oyyyyygo..",
  "..oyyyyggo..",
  "..oygyyggo..",
  "...oyggGo...",
  "...ooggoo...",
  "....ommo....",
  "....oMMo....",
  "....ommo....",
  ".....oo.....",
]);
const COIN = sprite([
  "............",
  "....oooo....",
  "..ooyyyyoo..",
  ".oywgggggGo.",
  ".oyggyyGggo.",
  ".oyggyyGgGo.",
  ".oyggyyGgGo.",
  ".oyggyyGgGo.",
  ".oggggggGGo.",
  "..ooGGGGoo..",
  "....oooo....",
  "............",
]);
const CROWN = sprite([
  "............",
  "............",
  ".o...oo...o.",
  "oyo.oyyo.oGo",
  "oyyooyggoogo",
  "oyygyyggggGo",
  "oygrgbbgrgGo",
  "oyggggggggGo",
  "oGGGGGGGGGGo",
  "oooooooooooo",
  "............",
  "............",
]);
const TROPHY = sprite([
  "..oooooooo..",
  "GGoywggggoGG",
  "G.oyggggGo.G",
  "G.oyggggGo.G",
  ".GoyggggGoG.",
  "...oyggGo...",
  "....oyGo....",
  "....oyGo....",
  "...ooyGoo...",
  "..oyyggGGo..",
  "..oooooooo..",
  "............",
]);
const HEART = sprite([
  "............",
  ".oooo..oooo.",
  "oprrroorrrRo",
  "opwrrrrrrrRo",
  "orrrrrrrrrRo",
  "orrrrrrrrRRo",
  ".orrrrrrrRo.",
  "..orrrrrRo..",
  "...orrrRo...",
  "....orRo....",
  ".....oo.....",
  "............",
]);
const HEART_BROKEN = sprite([
  "............",
  ".oooo..oooo.",
  "oRRRRooRRRko",
  "oRRRRoRRRRko",
  "oRRRoRRRRRko",
  "oRRRRoRRRkko",
  ".oRRRRoRRko.",
  "..oRRoRRko..",
  "...oRRoko...",
  "....oRko....",
  ".....oo.....",
  "............",
]);
const FLAME = sprite([
  "......o.....",
  ".....oro....",
  "....ornro...",
  "....ornnro..",
  "..oornnnro..",
  ".ornnnynnro.",
  ".ornnyynnro.",
  ".ornyyyynro.",
  ".ornyywynro.",
  "..onyyyyno..",
  "...onyyno...",
  "....oooo....",
]);
const LOCK = sprite([
  "............",
  "....oooo....",
  "...ommmmo...",
  "..omoooomo..",
  "..omo..oMo..",
  ".oooooooooo.",
  ".oyygggggGo.",
  ".oyggooggGo.",
  ".oyggooggGo.",
  ".oygggggGGo.",
  ".oooooooooo.",
  "............",
]);
const STAR = sprite([
  ".....oo.....",
  "....oyyo....",
  "....oyyo....",
  "ooooyyyyoooo",
  "oyyyywyygggo",
  ".oyyyyyyggo.",
  "..oyyyyggo..",
  "..oyyyyggo..",
  ".oyyygggggo.",
  ".oyygooGggo.",
  ".ogoo..ooGo.",
  "..o......o..",
]);
const STUDENT = sprite([
  "............",
  ".....oo.....",
  "...oobboo...",
  ".oobbbbbboo.",
  "obbwbbbbbbbo",
  ".oobbbbbbooo",
  "..oBBBBBBoyo",
  "..oBBBBBBoyo",
  "...oooooooyo",
  ".........oGo",
  ".........ooo",
  "............",
]);
const WHISTLE = sprite([
  ".........rr.",
  "........r..r",
  "oooooooooor.",
  "omwwmmoomwmo",
  "ommmmmmmmmmo",
  "oooooommmmMo",
  "....ommoomMo",
  "....ommmmMMo",
  ".....oMMMMo.",
  "......oooo..",
  "............",
  "............",
]);
const COG = sprite([
  "....oooo....",
  ".oo.ommo.oo.",
  "ommoommoommo",
  "ommmmmmmmmMo",
  ".ommmoommMo.",
  "ommmo..oMMMo",
  "ommmo..oMMMo",
  ".ommmooMMMo.",
  "ommmmMMMMMMo",
  "oMMooMMooMMo",
  ".oo.oMMo.oo.",
  "....oooo....",
]);
const SPEAKER = sprite([
  "............",
  "....oo......",
  "...oco...c..",
  "ooocco.c..c.",
  "occcco..c.c.",
  "occcmo..c.c.",
  "ocmmmo..c.c.",
  "ooommo.c..c.",
  "...omo...c..",
  "....oo......",
  "............",
  "............",
]);
const SPEAKER_MUTED = sprite([
  "............",
  "....oo......",
  "...oco......",
  "ooocco.r...r",
  "occcco..r.r.",
  "occcmo...r..",
  "ocmmmo..r.r.",
  "ooommo.r...r",
  "...omo......",
  "....oo......",
  "............",
  "............",
]);
const HOURGLASS = sprite([
  ".oooooooooo.",
  ".ottttttTTo.",
  "..obbbbbbo..",
  "..obyyyybo..",
  "...oyyyyo...",
  "....oyyo....",
  "....obyo....",
  "...obbybo...",
  "..obbyyybo..",
  "..oyyyyyyo..",
  ".ottttttTTo.",
  ".oooooooooo.",
]);
const CHECK = sprite([
  "............",
  "..........oo",
  ".........oeo",
  "........oeEo",
  ".oo....oeEo.",
  "oeeo..oeEo..",
  "oeeeooeEo...",
  ".oeeeeEo....",
  "..oeeEo.....",
  "...oEo......",
  "....o.......",
  "............",
]);
const CROSS = sprite([
  "............",
  ".oo......oo.",
  "orro....orRo",
  "orrro..orRo.",
  ".orrroorRo..",
  "..orrrrRo...",
  "...orrRo....",
  "..orrrrRo...",
  ".orrroorRo..",
  "orrro..orRo.",
  "orro....oRRo",
  ".oo......oo.",
]);

// ---------------------------------------------------------------- version 3 (the Checkmate Factory)
/** Several boards: checkmates per attack (the Tables upgrade). */
const TABLES = sprite([
  "....oooooooo",
  "....occeecco",
  "....occeecco",
  "....oeecceeo",
  "ooooooooceeo",
  "occeeccoecco",
  "occeeccoecco",
  "oeecceeooooo",
  "oeecceeo....",
  "occeecco....",
  "occeecco....",
  "oooooooo....",
]);
/** Queue dots: attacks waiting on a board. */
const QUEUE = sprite([
  "............",
  "............",
  "............",
  "............",
  ".oo..oo..oo.",
  "oygooygooygo",
  "ogGoogGoogGo",
  ".oo..oo..oo.",
  "............",
  "............",
  "............",
  "............",
]);
/** A stopwatch: faster attacks (the Faster Clocks upgrade). */
const CLOCK = sprite([
  "....oooo....",
  "....omMo....",
  "..oooooooo..",
  ".owccccccmo.",
  "owcccrccccmo",
  "occccrccccmo",
  "occccoooccmo",
  "occcccccccmo",
  "omcccccccmmo",
  ".ommcccmmmo.",
  "..oooooooo..",
  "............",
]);
/** The foreman's hard hat. */
const HARD_HAT = sprite([
  "............",
  "............",
  "....oooo....",
  "...oywggo...",
  "..oyyyggGo..",
  ".oyyyggggGo.",
  ".oyygggggGo.",
  ".oygggggGGo.",
  "oooooooooooo",
  "oyyggggggGGo",
  "oooooooooooo",
  "............",
]);
/** Night shift: offline production. */
const MOON = sprite([
  "...o.....o..",
  "..oyo...oyo.",
  ".oygo..oywyo",
  "oygo....oyo.",
  "oygo.....o..",
  "oygyo.......",
  "oyggoo......",
  "oyggyyoooo..",
  "oGggggyyyGo.",
  ".oGgggggGo..",
  "..oGGGGGo...",
  "...ooooo....",
]);
/** The `!!` Brilliancy badge. */
const BRILLIANCY = sprite([
  ".oooooooooo.",
  "obbbbbbbbbBo",
  "obBwwBBwwBBo",
  "obBwwBBwwBBo",
  "obBwwBBwwBBo",
  "obBwwBBwwBBo",
  "obBBBBBBBBBo",
  "obBwwBBwwBBo",
  "oBBBBBBBBBBo",
  ".oooooooooo.",
  "............",
  "............",
]);
/** CHECK alarm: a red shield with an exclamation mark. */
const ALARM = sprite([
  ".oooooooooo.",
  "oprrrrrrrrRo",
  "orrrrwwrrrRo",
  "orrrrwwrrrRo",
  "orrrrwwrrrRo",
  "orrrrwwrrRRo",
  ".orrrrrrrRo.",
  ".orrrwwrrRo.",
  "..orrrrrRo..",
  "...orrrRo...",
  "....oRRo....",
  ".....oo.....",
]);
/** An ice crystal: a frozen workshop (Zugzwang). */
const ICE = sprite([
  ".....oo.....",
  "....owbo....",
  "...owbbBo...",
  "..owwbbbBo..",
  "..owbwbbBo..",
  "..owbbwbBo..",
  "..owbbbwBo..",
  "..owbbbbBo..",
  "..obbbbBBo..",
  "...obbBBo...",
  "....obBo....",
  ".....oo.....",
]);
/** Two chain links: the gate. */
const CHAIN = sprite([
  ".oooooo.....",
  "ommmmmMo....",
  "omooooMo....",
  "omo..oMo....",
  "omooooMo....",
  "omMMMMMoooo.",
  ".oooommmmmMo",
  "....omooooMo",
  "....omo..oMo",
  "....omooooMo",
  "....omMMMMMo",
  ".....oooooo.",
]);
/** Crossed swords: challenge the boss. */
const SWORDS = sprite([
  ".o........o.",
  "owo......omo",
  ".omo....omo.",
  "..omo..omo..",
  "...omoomo...",
  "....ommo....",
  "..o.ommo.o..",
  ".ogomoomogo.",
  "..ogo..ogo..",
  ".oTogoogoTo.",
  "oGo.o..o.oGo",
  ".o........o.",
]);
/** A boss hit still to land. */
const PIP_FULL = sprite([
  "............",
  ".....oo.....",
  "....oppo....",
  "...oprrro...",
  "..oprrrrRo..",
  ".oprrrrrrRo.",
  ".orrrrrrRRo.",
  "..orrrrRRo..",
  "...orRRko...",
  "....oRko....",
  ".....oo.....",
  "............",
]);
/** A boss hit already landed. */
const PIP_EMPTY = sprite([
  "............",
  ".....oo.....",
  "....oMMo....",
  "...oMooMo...",
  "..oMo..oMo..",
  ".oMo....oMo.",
  ".oMo....oMo.",
  "..oMo..oMo..",
  "...oMooMo...",
  "....oMMo....",
  ".....oo.....",
  "............",
]);
/** A stack of coins: the gold counter. */
const COIN_STACK = sprite([
  "............",
  "...oooooo...",
  "..oywyyggo..",
  "..oGgGgGGo..",
  ".oooooooooo.",
  ".oyyyyyggGo.",
  ".oGgGgGgGGo.",
  "..oooooooooo",
  "..oyyyyyggGo",
  "..oGgGgGgGGo",
  ".oooooooooo.",
  "............",
]);
/** A small pile of coins. */
const COIN_PILE = sprite([
  "............",
  "............",
  "....oooo....",
  "...oywggo...",
  "..oooooooo..",
  ".oywgoywggo.",
  ".oGGooooGGo.",
  ".oooywgoooo.",
  "oywoGGoywggo",
  "oGGGoooGGGGo",
  ".oooo..oooo.",
  "............",
]);
/** The carving chisel. */
const CHISEL = sprite([
  ".........oo.",
  "........otTo",
  ".......otTo.",
  "......otTo..",
  ".....otTo...",
  "....oooo....",
  "...omMo.....",
  "..omMo......",
  ".omMo.......",
  "owMo........",
  "oMo.........",
  ".o..........",
]);

export const ICONS = {
  insight: INSIGHT,
  coin: COIN,
  crown: CROWN,
  trophy: TROPHY,
  heart: HEART,
  heartBroken: HEART_BROKEN,
  flame: FLAME,
  lock: LOCK,
  star: STAR,
  student: STUDENT,
  whistle: WHISTLE,
  cog: COG,
  speaker: SPEAKER,
  speakerMuted: SPEAKER_MUTED,
  hourglass: HOURGLASS,
  check: CHECK,
  cross: CROSS,
  tables: TABLES,
  queue: QUEUE,
  clock: CLOCK,
  hardHat: HARD_HAT,
  moon: MOON,
  brilliancy: BRILLIANCY,
  alarm: ALARM,
  ice: ICE,
  chain: CHAIN,
  swords: SWORDS,
  pipFull: PIP_FULL,
  pipEmpty: PIP_EMPTY,
  coinStack: COIN_STACK,
  coinPile: COIN_PILE,
  chisel: CHISEL,
} as const satisfies Record<string, SpriteData>;

export type IconName = keyof typeof ICONS;

export const ICON_NAMES = Object.keys(ICONS) as IconName[];
