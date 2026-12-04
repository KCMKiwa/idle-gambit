// The sparring hint: the move a full-strength search suggests (no human weaknesses).

import type { Game, Move } from "../chess";
import { DEFAULT_NODES, searchBest } from "./search";
import type { SearchOptions } from "./search";

/** Search settings of the hint; pass them to `createSearch` for a time-sliced hint. */
export const HINT_OPTIONS: SearchOptions = { maxNodes: DEFAULT_NODES, maxDepth: 8 };

/** The suggested move, or null when the side to move has no legal move. */
export function bestMoveHint(game: Game): Move | null {
  return searchBest(game, HINT_OPTIONS).move;
}
