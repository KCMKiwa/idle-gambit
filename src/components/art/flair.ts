// Small tiles of the version 3.1 feedback (SPEC §14.6): the flames that lick along the Tempo bar
// and along the bottom of a bench or a board card that is "on fire". Two frames each, so CSS can
// alternate them. No outline: they sit on ink edges.
import { sprite, type Palette } from "./spriteData";

export const FLAME_PALETTE: Palette = {
  w: "#fff4dc",
  y: "#ffe58a",
  n: "#ff9a3c",
  r: "#ff5d5d",
  R: "#c2343f",
};

/** Tongues along the top of the Tempo bar, 8×6 (tile across x). */
export const TEMPO_FLAMES = [
  sprite(["..y.....", ".yn...y.", ".ynn..nn", "ynrny.nr", "nrrnnynr", "rrrrnnrr"]),
  sprite([".....y..", "y...yn..", "nn..nny.", "rny.nrnn", "rnnynrrn", "rrnnrrrr"]),
] as const;

/** The flame border along the bottom of a card on fire, 12×8 (tile across x). */
export const FIRE_EDGE = [
  sprite([
    "...y........",
    "..yy.....y..",
    "..yn....yn..",
    ".ynn...ynn.y",
    ".ynr..yynr.n",
    "ynrr.ynnrrnn",
    "nrRrnnrrRrnr",
    "rRRrrrRRRrrR",
  ]),
  sprite([
    "........y...",
    "y......yy...",
    "n..y...yn...",
    "nn.yn.ynny..",
    "rn.ynnynrn..",
    "rnynrrnrrny.",
    "RrnrRrnrRrnn",
    "RRrrRRrrRRrr",
  ]),
] as const;
