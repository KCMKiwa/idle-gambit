// Shared ids of version 2 ("Road to 1000", SPEC §12). Change only together with the spec.

/** Master Class chapters, in teaching order. */
export const CHAPTER_IDS = ["safety", "tactics", "mates", "principles", "italian", "e4e5", "qgd", "endgames"] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];

/** Bots, weakest first. The number is the playing strength they are tuned towards (an estimate). */
export const BOT_IDS = ["b400", "b600", "b800", "b900", "b1000"] as const;
export type BotId = (typeof BOT_IDS)[number];

export const BOT_ELO: Record<BotId, number> = { b400: 400, b600: 600, b800: 800, b900: 900, b1000: 1000 };

export function isChapterId(value: unknown): value is ChapterId {
  return typeof value === "string" && (CHAPTER_IDS as readonly string[]).includes(value);
}

export function isBotId(value: unknown): value is BotId {
  return typeof value === "string" && (BOT_IDS as readonly string[]).includes(value);
}
