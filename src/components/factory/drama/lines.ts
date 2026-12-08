// What the bosses say in the arena and in the hall (SPEC §13.4): two or three short lines per
// moment and per boss, in character. Our own writing; no real persons, no quotes from games.
import type { BossId } from "@/lib/factory";

/**
 * A moment of a boss fight (or of a Zugzwang), always from the boss's side: `victory` is the
 * boss winning (the player lost), `defeat` the boss losing.
 */
export type BossMoment =
  | "start"
  | "check"
  | "hit"
  | "nearly"
  | "missed"
  | "blocked"
  | "finalMove"
  | "finalWrong"
  | "victory"
  | "defeat"
  | "freed";

type Lines = Readonly<Record<BossMoment, readonly string[]>>;

export const BOSS_LINES: Readonly<Record<BossId, Lines>> = {
  pete: {
    start: ["I push pawns. Lots of pawns. You're toast!", "Ready? I've been practising since Tuesday!", "Pawn storm incoming! Whatever that means."],
    check: ["Check! Ha! Did I do that right?", "Check! Bet you didn't see that coming!", "Check! I read about this move!"],
    hit: ["Hey! That one counted?", "Ow! Okay, okay, lucky shot.", "That's not in my book!"],
    nearly: ["Wait, wait, can we start over?", "I'm just warming up, I swear!", "Is it hot in here?"],
    missed: ["Ha! Told you I was good!", "Yes! Pawn power!", "See? Beginner's luck is real!"],
    blocked: ["Hey, you blocked it! Rude.", "Okay, that was a good block."],
    finalMove: ["Uh oh."],
    finalWrong: ["Ha! Missed!"],
    victory: ["The pawns win again!", "Easy! Come back with more pawns!"],
    defeat: ["Aw, no fair! Good game though.", "Okay, you win. I'll go push pawns somewhere else."],
    freed: ["Hey! Those were frozen fair and square!", "Fine. Keep your silly plastic set."],
  },
  knightley: {
    start: [
      "Have at thee! A knight never retreats, merely repositions.",
      "Kneel before the finest steed in the café!",
      "I shall leap over thy defences with effortless grace.",
    ],
    check: ["Check, peasant! Mind the L!", "Check! Behold the elegance of the leap!", "Check! Out of nowhere, as always!"],
    hit: ["Unhand my saddle!", "A scratch! A mere scratch upon my pride!", "How dare you strike a gentleman mid-gallop!"],
    nearly: ["My steed... grows... weary.", "This is most undignified!", "I demand a brief intermission!"],
    missed: ["Ha! Thy guard was as open as a stable door!", "Huzzah! The knight prevails!", "Too slow for a creature of the leap!"],
    blocked: ["Parried? Parried?! Most irregular!", "A lucky block, commoner."],
    finalMove: ["Steady, steady."],
    finalWrong: ["Ha! A misstep!"],
    victory: ["Victory! Fetch me a sugar cube.", "As foretold. Return when thou art worthy."],
    defeat: ["I yield! But my mane remains magnificent.", "Bested! I shall write a strongly worded ballad."],
    freed: ["Thou hast melted my splendid frost!", "Most irregular! Most irregular indeed!"],
  },
  bianca: {
    start: ["I see every angle. Especially the diagonal ones.", "Straight lines are for amateurs.", "Let's keep this sharp. Corner to corner."],
    check: ["Check. Didn't see the diagonal, did you?", "Check, from across the board.", "Check. Long diagonal, short story."],
    hit: ["Hm. You cut a corner.", "That angle was mine!", "Sloppy. But it landed."],
    nearly: ["I'm running out of angles.", "You're... boxing me in.", "Not the corner. Anything but the corner."],
    missed: ["Blind to the diagonals. As expected.", "Too slow. I was already on the other colour.", "You left the long diagonal open."],
    blocked: ["Blocked. You read the line.", "Fine. That angle was covered."],
    finalMove: ["Find the line."],
    finalWrong: ["Wrong angle."],
    victory: ["Every angle covered. Next.", "Come back when you think in diagonals."],
    defeat: ["Well played. You found the right line.", "Fine. I'll take the scenic route out."],
    freed: ["You thawed it? Clever angle.", "Hm. I didn't see that line coming."],
  },
  rosa: {
    start: ["No tricks. Straight through. Let's go.", "Rows and files. That's all I need.", "You hit, I hit. Simple."],
    check: ["Check. Straight down the file.", "Check. Block it or don't.", "Check. Nothing fancy."],
    hit: ["Hmph. Solid hit.", "Fine. That one's yours.", "Took it on the chin."],
    nearly: ["Still standing. Barely.", "Walls are cracking. Keep going if you dare.", "Okay. You're good."],
    missed: ["Told you. Straight through.", "You blinked. I didn't.", "Wide open file. Your fault."],
    blocked: ["Blocked. Good.", "Huh. Solid guard."],
    finalMove: ["Go on."],
    finalWrong: ["Nope."],
    victory: ["Done. Bring a bigger army.", "Straight line to victory. Mine."],
    defeat: ["You won. Fair and square.", "Good fight. I'm going home."],
    freed: ["Huh. You broke it. Fine.", "Five clicks. Respect."],
  },
  queenie: {
    start: ["You may approach the throne. Briefly.", "We are not amused by your little army.", "Curtsy first. Then lose."],
    check: ["Check. You may thank us later.", "Check, by royal decree.", "Check. Do mind your manners."],
    hit: ["How dare you touch the crown!", "Guards! ...Oh, we have no guards.", "That was most impertinent."],
    nearly: ["This is beneath us. Literally.", "Our crown is slipping.", "We shall pretend this is not happening."],
    missed: ["As we expected. Kneel.", "The crown does not wait.", "A royal check, royally ignored."],
    blocked: ["You dare refuse a royal check?", "Hm. Adequate."],
    finalMove: ["We are watching."],
    finalWrong: ["Pitiful."],
    victory: ["Dismissed. Return with a worthier court.", "Long live the queen. That's us."],
    defeat: ["We concede. Graciously, of course.", "Well. Even queens have off days."],
    freed: ["You dare thaw a royal decree?", "Impertinent. And effective."],
  },
  castellan: {
    start: ["These walls have never fallen.", "The gate is closed. It stays closed.", "Siege me if you can."],
    check: ["Check. The battlements answer.", "Check. Hold your line or lose it.", "Check. The drawbridge bites."],
    hit: ["A crack in the wall. Noted.", "The stones hold. Mostly.", "Mortar. I need more mortar."],
    nearly: ["The outer wall is breached.", "Lower the portcullis! Lower it!", "The keep still stands. For now."],
    missed: ["The walls strike back.", "You left your flank open.", "Repairs complete. Again."],
    blocked: ["Shield up. Well held.", "The volley hit your shield. Hm."],
    finalMove: ["Hold."],
    finalWrong: ["The wall holds."],
    victory: ["The fortress holds. Go home.", "Not one stone moved. Come back stronger."],
    defeat: ["The gate is yours. Well besieged.", "The walls have fallen. First time in ages."],
    freed: ["You broke the siege lines. Impressive.", "Hm. A breach in my blockade."],
  },
  zug: {
    start: ["Every move you make will worsen your position.", "I have calculated this fight. You lose.", "Let us test your theory against mine."],
    check: ["Check. As predicted.", "Check. Your options narrow.", "Check. Theory says you are already late."],
    hit: ["An inaccuracy on my part. Noted.", "Statistically unlikely. Yet here we are.", "Interesting. Recalculating."],
    nearly: ["My calculations contained an error.", "This position is... unclear.", "I must revise the theory."],
    missed: ["Precisely as the model predicted.", "You had no good move. Only slow ones.", "Zugzwang. Look it up."],
    blocked: ["Blocked. A deviation from the model.", "Hm. You were faster than the formula."],
    finalMove: ["Calculate."],
    finalWrong: ["Incorrect. As expected."],
    victory: ["The theory holds. You do not.", "The proof is complete. Come back better prepared."],
    defeat: ["Fascinating. I shall write a paper on this.", "Your practice defeated my theory. Annoying."],
    freed: ["You moved anyway? Unscientific.", "Hm. The freeze was not forced after all."],
  },
  champion: {
    start: ["Show me what a million is made of.", "I have waited at the top. Come.", "Breathe. Then strike."],
    check: ["Check.", "Check. Calmly.", "Check. Everything has a price."],
    hit: ["Good.", "You've grown.", "A clean strike."],
    nearly: ["Almost there. Stay calm.", "So this is how it ends.", "Closer. Do not rush."],
    missed: ["Patience. You were not ready.", "That is the difference between us.", "Every lapse is paid for."],
    blocked: ["Well blocked.", "Calm hands. Good."],
    finalMove: ["One move. Make it the right one.", "The board is yours. Find it."],
    finalWrong: ["Not that one. Again.", "Close is not checkmate.", "The board is patient. So am I."],
    victory: ["The summit is quiet. Come back stronger.", "Not today."],
    defeat: ["Well played. The title is yours.", "A million checkmates. You earned every one."],
    freed: ["You thawed it quickly. Good.", "Resourceful."],
  },
};

/** The `n`th line of a boss for a moment (cycles; deterministic, so a replay says the same). */
export function bossLine(bossId: BossId, moment: BossMoment, n: number): string {
  const lines = BOSS_LINES[bossId]?.[moment] ?? [];
  if (lines.length === 0) return "";
  const i = Math.abs(Math.floor(Number.isFinite(n) ? n : 0)) % lines.length;
  return lines[i];
}

/** What the beaten-at-the-gate message says under a lost fight (SPEC §13.4). */
export const LOSS_LINE = "Come back with a bigger army.";
/** The line over the Champion's final mate in one (SPEC §13.3). */
export const FINAL_MOVE_LINE = "Checkmate number 1,000,000 is yours to play.";

/** A front page of The Daily Gambit: the headline and the beaten boss's one-line quote. */
export interface FrontPage {
  headline: string;
  quote: string;
}

/**
 * The Daily Gambit after each boss (SPEC §14.6), shown at the start of the LEAGUE UP ceremony:
 * one headline per league and one dry line of the boss who just lost it. Checkmate number one
 * million gets the special edition (`SPECIAL_EDITION`).
 */
export const DAILY_GAMBIT: Readonly<Record<BossId, FrontPage>> = {
  pete: { headline: "PARK BENCH NOBODY TOPPLES PETE", quote: "Those were just plastic toys. Were they not?" },
  knightley: { headline: "KNIGHT UNHORSED AT THE CHESS CAFÉ", quote: "I was merely dismounting. With dignity." },
  bianca: { headline: "BISHOP OUTFLANKED ON EVERY DIAGONAL", quote: "I saw the angle. I simply did not care for it." },
  rosa: { headline: "ROOKMASTER ROSA FLATTENED BY PLASTIC ARMY", quote: "They kept coming. In straight lines. I respect that." },
  queenie: { headline: "QUEENIE DETHRONED BY A PARK BENCH", quote: "We shall issue a statement. Graciously." },
  castellan: { headline: "FORTRESS FALLS TO A PARK BENCH PLAYER", quote: "First breach in four hundred years. I blame the mortar." },
  zug: { headline: "PROFESSOR'S THEORY REFUTED IN PRACTICE", quote: "The model was correct. The board was wrong." },
  champion: { headline: "CHAMPION FALLS! BENCH PLAYER IN THE HALL OF FAME", quote: "Enjoy the view. It is lonelier than it looks." },
};

/** The special edition for checkmate number one million. */
export const SPECIAL_EDITION: FrontPage = {
  headline: "ONE MILLION CHECKMATES! THE CROWN CHANGES HANDS",
  quote: "Keep the crown polished. It suits a plastic set.",
};

/** The front page after beating `boss`, or the special edition for the million. */
export function frontPage(boss: BossId | "million"): FrontPage {
  return boss === "million" ? SPECIAL_EDITION : DAILY_GAMBIT[boss];
}
