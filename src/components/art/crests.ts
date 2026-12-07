// The eight league crests, 16×16 (SPEC §13.3): what the enemy king of each league carries.
// Drawn with the factory palette.
import { sprite, type SpriteData } from "./spriteData";

export const CREST_SIZE = 16;

/** League 0, Park Bench: a green park bench. */
const CREST_BENCH = sprite([
  "................",
  "................",
  "................",
  ".oooooooooooooo.",
  ".oeeeeeeeeeeeEo.",
  ".oooooooooooooo.",
  ".oeeeeeeeeeeeEo.",
  ".oooooooooooooo.",
  "..oMo......oMo..",
  "oooooooooooooooo",
  "oeeeeeeeeeeeeeEo",
  "oEEEEEEEEEEEEEEo",
  "oooooooooooooooo",
  "..oMo......oMo..",
  ".omMo......omMo.",
  ".oooo......oooo.",
]);
/** League 1, Chess Café: a steaming cup on its saucer. */
const CREST_CUP = sprite([
  ".....m...m......",
  "......m...m.....",
  ".....m...m......",
  "................",
  "..ooooooooooo...",
  "..oTTTTTTTTTo...",
  "..owccccccccooo.",
  "..occcccccccCo.o",
  "..orrrrrrrrRo..o",
  "..occcccccccCooo",
  "...occcccccCo...",
  ".oooooooooooooo.",
  "ommmmmmmmmmmmMMo",
  ".oooooooooooooo.",
  "................",
  "................",
]);
/** League 2, Local Club: the club pennant. */
const CREST_PENNANT = sprite([
  "..o.............",
  ".ogo............",
  ".otoo...........",
  ".oWobooo........",
  ".oWobBBBoo......",
  ".oWobBBBBBooo...",
  ".oWobByggBBBBoo.",
  ".oWobcgggcccccco",
  ".oWobBggGBBBBoo.",
  ".oWobBBBBBooo...",
  ".oWobBBBoo......",
  ".oWobooo........",
  ".oWoo...........",
  ".oWo............",
  ".oWo............",
  "..o.............",
]);
/** League 3, City League: a skyline with lit windows. */
const CREST_CITY = sprite([
  ".......oMo......",
  "......ooMo......",
  ".....omMMMo.....",
  ".....omyMMo.....",
  ".....omMMMooooo.",
  ".ooooomkMMoMnnno",
  "oMnnnomMMMoMknno",
  "oMknnomyMMoMnnno",
  "oMnnnomMMMoMynno",
  "oMynnomyMMoMnnno",
  "oMnnnomMMMoMynno",
  "oMynnomkMMoMnnno",
  "oMnnnomMMMoMknno",
  "oMknnomyMMoMnnno",
  "oMnnnomMMMoMnnno",
  ".oooo.oooo.oooo.",
]);
/** League 4, National Open: a flag on a pole (no real country's). */
const CREST_FLAG = sprite([
  "..go............",
  ".omMoo...ooo....",
  ".omoVVoooVvVooo.",
  ".omovvvVVvvvVVvo",
  ".omovvvvvvvvvvvo",
  ".omovvvvvvvvvvvo",
  ".omoggvvvgggvvvo",
  ".omoPPgggPPPgggo",
  ".omoPPPPPPPPPPPo",
  ".omoooPPPoooPPPo",
  ".omo..ooo...ooo.",
  ".omo............",
  ".omo............",
  ".omo............",
  ".omo............",
  ".omo............",
]);
/** League 5, Grand Prix: a cup on a chequered base. */
const CREST_GRANDPRIX = sprite([
  "................",
  "..oooooooooooo..",
  "ooowygggggggGooo",
  "oGoyyggggggGGoGo",
  "oGoyggggggggGoGo",
  ".oGoygggggggGoGo",
  "..ooygggggggGoo.",
  "....oygggggGo...",
  ".....oygggGo....",
  "......oyGGo.....",
  "......oyGGo.....",
  ".....oyggGGo....",
  "....oooooooooo..",
  "....ocococococ..",
  "....oocococoGo..",
  "....oooooooooo..",
]);
/** League 6, Candidates: a laurel wreath tied with a ribbon. */
const CREST_LAUREL = sprite([
  "................",
  "...oo......oo...",
  "..oeEo....oEeo..",
  ".oeEo......oEeo.",
  "ooeo........oeoo",
  "oeEo........oEeo",
  "oeEoo......ooEeo",
  "oeeEo......oEeeo",
  ".oeeo......oeeo.",
  "oeEeEo....oEeEeo",
  ".oeeeEo..oEeeeo.",
  "..ooeeEooEeeoo..",
  "....ooorRooo....",
  "....orRoorRo....",
  "....oRo..oRo....",
  ".....o....o.....",
]);
/** League 7, World Championship: a crown on the globe. */
const CREST_WORLD = sprite([
  "................",
  ".....o.o.o.o....",
  "....oyoyoyoyo...",
  "....oygygygGo...",
  "....oggrgbgGo...",
  "....oGGGGGGGo...",
  ".....oBBBBoo....",
  "....obBBBBBo....",
  "...oBeeBBBBBo...",
  "...obBeeBBBBo...",
  "..oBbeBBBeBBBo..",
  "...oBBBBBeeBo...",
  "...oBBBBBBeBo...",
  "....oBeBBBBo....",
  ".....oBBBBo.....",
  "......oooo......",
]);

/** The crest of each league, index 0–7. */
export const LEAGUE_CRESTS: readonly SpriteData[] = [
  CREST_BENCH,
  CREST_CUP,
  CREST_PENNANT,
  CREST_CITY,
  CREST_FLAG,
  CREST_GRANDPRIX,
  CREST_LAUREL,
  CREST_WORLD,
];

/** The crest of a league; out-of-range leagues (the Hall of Fame after the end) get the last one. */
export function leagueCrest(league: number): SpriteData {
  const i = Number.isFinite(league) ? Math.min(LEAGUE_CRESTS.length - 1, Math.max(0, Math.floor(league))) : 0;
  return LEAGUE_CRESTS[i];
}
