// The five bot levels (ids from `src/lib/curriculumIds.ts`). Each level is the same search made
// human-like by how deep it looks and by its weaknesses. The numbers were tuned with the self-play
// and Stockfish matches in `tools/bot` (results in `tools/bot/README.md`); the ratings are estimates.

import { BOT_ELO, BOT_IDS } from "../curriculumIds";
import type { BotId } from "../curriculumIds";

export interface BotProfile {
  id: BotId;
  /** The rating the level is tuned towards (an estimate, see `tools/bot/README.md`). */
  elo: number;
  /** Deepest search iteration in plies (checks and captures are followed further). */
  depth: number;
  /** Node budget of the search per move. */
  nodes: number;
  /** Book moves are played only during the first `bookPlies` plies of the game. */
  bookPlies: number;
  /** Chance per move to leave the book although a book move exists. */
  leaveBook: number;
  /** Chance to play a random plausible move (no reasoning at all). */
  random: number;
  /** Chance to overlook that a move hangs a piece: the move is judged without any reply. */
  hang: number;
  /** Chance to miss the opponent's threat: only the own move and the captures after it are seen. */
  missThreat: number;
  /** Chance to choose among the best `topCount` moves within `topWindow` centipawns. */
  topN: number;
  topCount: number;
  topWindow: number;
  /** Chance to notice that a piece is offered for free (else the free capture is overlooked). */
  takeFree: number;
  /** Chance to notice a mate in one. */
  seeMate: number;
}

const profile = (id: BotId, p: Omit<BotProfile, "id" | "elo">): BotProfile => ({ id, elo: BOT_ELO[id], ...p });

export const BOTS: Record<BotId, BotProfile> = {
  b400: profile("b400", {
    depth: 1,
    nodes: 5_000,
    bookPlies: 4,
    leaveBook: 0.35,
    random: 0.13,
    hang: 0.23,
    missThreat: 0,
    topN: 0.7,
    topCount: 4,
    topWindow: 240,
    takeFree: 0.58,
    seeMate: 0.48,
  }),
  b600: profile("b600", {
    depth: 1,
    nodes: 5_000,
    bookPlies: 6,
    leaveBook: 0.2,
    random: 0.07,
    hang: 0.2,
    missThreat: 0,
    topN: 0.6,
    topCount: 4,
    topWindow: 180,
    takeFree: 0.7,
    seeMate: 0.65,
  }),
  b800: profile("b800", {
    depth: 2,
    nodes: 20_000,
    bookPlies: 8,
    leaveBook: 0.1,
    random: 0.04,
    hang: 0.18,
    missThreat: 0.95,
    topN: 0.5,
    topCount: 3,
    topWindow: 160,
    takeFree: 0.85,
    seeMate: 0.85,
  }),
  b900: profile("b900", {
    depth: 2,
    nodes: 20_000,
    bookPlies: 10,
    leaveBook: 0.06,
    random: 0.02,
    hang: 0.14,
    missThreat: 0.85,
    topN: 0.45,
    topCount: 3,
    topWindow: 130,
    takeFree: 0.93,
    seeMate: 0.95,
  }),
  b1000: profile("b1000", {
    depth: 2,
    nodes: 20_000,
    bookPlies: 12,
    leaveBook: 0.03,
    random: 0,
    hang: 0.1,
    missThreat: 0.7,
    topN: 0.4,
    topCount: 2,
    topWindow: 100,
    takeFree: 0.98,
    seeMate: 1,
  }),
};

export { BOT_IDS };
