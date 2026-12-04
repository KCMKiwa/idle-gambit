// Chess bots for full games (SPEC §12.4). Pure and deterministic: randomness comes in as `rng`.
export type { BotProfile } from "./profiles";
export { BOTS } from "./profiles";
export type { BotMove, BotThinking, MoveReason } from "./choose";
export { chooseMove, createBotMove } from "./choose";
export type { Search, SearchLine, SearchOptions, SearchResult } from "./search";
export { DEFAULT_NODES, MATE, createSearch, mateDistance, searchBest } from "./search";
export type { BookLine, BookMove } from "./book";
export { BOOK_LINES, bookMoves } from "./book";
export type { Analysis, AnalysisOptions, Mistake, MistakeKind } from "./analyse";
export { analyseGame, createAnalysis } from "./analyse";
export { HINT_OPTIONS, bestMoveHint } from "./hint";
export { DEFEND_DEPTH, defendEndgame } from "./defend";
