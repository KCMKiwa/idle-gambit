// View helpers for the two goals (SPEC §12.6, §12.7): the checkmate counter, its rate and the bar
// between milestones, and the chapter namer the selectors take. Formatting only, no game maths.
import { formatNumber, type ChapterId, type MissionStatus } from "@/lib/game";
import { CHAPTERS } from "@/lib/school";

/** Chapter id → display name, for every selector that takes a `ChapterNamer`. */
export const chapterName = (id: ChapterId): string => CHAPTERS[id].name;

/** Whole checkmates with thousands separators: 1 → "1", 12345 → "12,345". */
export function formatCheckmates(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  const whole = Math.floor(n);
  return whole < 1e6 ? String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : formatNumber(whole);
}

/** Two significant digits, no trailing zeros: 0.4 → "0.4", 12.3 → "12", 0.0123 → "0.012". */
function twoSignificant(value: number): string {
  return String(Number(value.toPrecision(2)));
}

/**
 * The academy's checkmate rate: `+0.4/s` (two significant digits), `+1,234/s` from 100 on, and per
 * minute below 0.01/s (`+0.36/min`). Empty for a rate of zero.
 */
export function formatMateRate(perSecond: number): string {
  if (!Number.isFinite(perSecond) || perSecond <= 0) return "";
  if (perSecond >= 100) return `+${formatNumber(perSecond)}/s`;
  if (perSecond >= 0.01) return `+${twoSignificant(perSecond)}/s`;
  return `+${twoSignificant(perSecond * 60)}/min`;
}

/** 0..1 between the last milestone reached and the next one (1 once the mission is done). */
export function milestoneFraction(m: Pick<MissionStatus, "checkmates" | "previousMilestone" | "nextMilestone">): number {
  if (m.nextMilestone === null) return 1;
  const span = m.nextMilestone - m.previousMilestone;
  if (!(span > 0)) return 0;
  return Math.min(1, Math.max(0, (m.checkmates - m.previousMilestone) / span));
}

/** "+10 %" from a bonus fraction such as 0.1. */
export function percent(fraction: number): string {
  return `+${Math.round(fraction * 100)} %`;
}
