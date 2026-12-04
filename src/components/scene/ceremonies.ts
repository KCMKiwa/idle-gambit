// The ceremony queue (SPEC §9a): which celebrations new toasts start, and how a batch joins the
// queue. Pure view logic: no game maths, only names looked up in the game tables.
import { achievementById, isAchievementId, rivalById, type RivalId, type Toast } from "@/lib/game";

/** How long each ceremony stays (a click or any key skips it earlier). */
export const CEREMONY_MS = {
  title: 2800,
  champion: 3600,
  promotion: 3000,
  achievement: 1900,
} as const;

export type CeremonyKind = keyof typeof CEREMONY_MS;

interface Base {
  /** Unique per ceremony (the id of the toast that started it). */
  key: string;
}

export type CeremonyItem =
  | (Base & { kind: "title"; rivalId: RivalId; title: string; rivalName: string; conceded: boolean })
  | (Base & { kind: "champion"; rivalId: RivalId; title: string; rivalName: string })
  | (Base & { kind: "promotion"; text: string })
  | (Base & { kind: "achievement"; names: string[] });

/** Ceremonies that cover the window and take the pointer; the achievement medal does not. */
export function isBlocking(item: CeremonyItem): boolean {
  return item.kind !== "achievement";
}

export function ceremonyMs(item: CeremonyItem): number {
  return CEREMONY_MS[item.kind];
}

/**
 * The ceremonies for one batch of new toasts (those of one state change), in the order they play:
 * the title (or the World Champion), then Promotion, then one medal for all achievements. Several
 * titles at once (rivals conceding) become one ceremony for the highest; the achievement that
 * repeats a title shown in the same batch is left to its toast.
 */
export function ceremoniesFromToasts(toasts: readonly Toast[]): CeremonyItem[] {
  const out: CeremonyItem[] = [];
  const ordered = [...toasts].sort((a, b) => a.id - b.id);
  const victory = ordered.find((t) => t.kind === "victory");

  let best: { toast: Toast; index: number } | null = null;
  for (const t of ordered) {
    if (t.kind !== "title") continue;
    const rival = rivalById(t.refId as RivalId);
    if (rival && (!best || rival.index > best.index)) best = { toast: t, index: rival.index };
  }
  const skipAchievements = new Set<string>();
  if (best) {
    const rival = rivalById(best.toast.refId as RivalId)!;
    skipAchievements.add(`title-${rival.index}`);
    if (victory && victory.refId === rival.id) {
      skipAchievements.add("world-champion");
      out.push({ kind: "champion", key: `t${best.toast.id}`, rivalId: rival.id, title: rival.title, rivalName: rival.name });
    } else {
      out.push({
        kind: "title",
        key: `t${best.toast.id}`,
        rivalId: rival.id,
        title: rival.title,
        rivalName: rival.name,
        conceded: (best.toast.detail ?? "").includes("conceded"),
      });
    }
  }

  for (const t of ordered) {
    if (t.kind === "promotion") out.push({ kind: "promotion", key: `t${t.id}`, text: t.text });
  }

  const medals = ordered.filter((t) => t.kind === "achievement" && !skipAchievements.has(t.refId));
  if (medals.length > 0) {
    out.push({
      kind: "achievement",
      key: `t${medals[0].id}`,
      names: medals.map((t) => (isAchievementId(t.refId) ? (achievementById(t.refId)?.name ?? t.text) : t.text)),
    });
  }
  return out;
}

/**
 * Adds a batch to the queue. Ceremonies never stack: they wait their turn. Achievements collapse:
 * new names join an achievement medal that is still waiting (not the one on screen, index 0).
 */
export function enqueue(queue: readonly CeremonyItem[], items: readonly CeremonyItem[]): CeremonyItem[] {
  const next = [...queue];
  for (const item of items) {
    if (item.kind === "achievement") {
      const waiting = next.findIndex((q, i) => i > 0 && q.kind === "achievement");
      if (waiting > 0) {
        const w = next[waiting] as Extract<CeremonyItem, { kind: "achievement" }>;
        next[waiting] = { ...w, names: [...w.names, ...item.names] };
        continue;
      }
    }
    next.push(item);
  }
  return next;
}
