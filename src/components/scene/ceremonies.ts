// The ceremony queue (SPEC §9a): which celebrations new toasts start, and how a batch joins the
// queue. Pure view logic: no game maths, only names looked up in the game tables.
import {
  MISSION_TARGET,
  achievementById,
  isAchievementId,
  rivalById,
  type AchievementId,
  type RivalId,
  type Toast,
} from "@/lib/game";

/** How long each ceremony stays (a click or any key skips it earlier). */
export const CEREMONY_MS = {
  title: 2800,
  champion: 3600,
  promotion: 3000,
  achievement: 1900,
  /** A checkmate milestone below the target: a medal like an achievement. */
  mission: 1900,
  /** 100,000 checkmates: the full MISSION COMPLETE ceremony. */
  missionComplete: 3600,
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
  | (Base & { kind: "achievement"; names: string[] })
  | (Base & { kind: "mission"; milestone: number; text: string; detail: string })
  | (Base & { kind: "missionComplete" });

/** Ceremonies that cover the window and take the pointer; the medals (achievement, mission milestone) do not. */
export function isBlocking(item: CeremonyItem): boolean {
  return item.kind !== "achievement" && item.kind !== "mission";
}

/** The achievement that repeats a checkmate milestone (its medal is left to the toast). */
const MILESTONE_ACHIEVEMENTS: Partial<Record<number, AchievementId>> = {
  1: "first-checkmate",
  1000: "checkmates-1000",
  [MISSION_TARGET]: "checkmates-100000",
};

export function ceremonyMs(item: CeremonyItem): number {
  return CEREMONY_MS[item.kind];
}

/**
 * The ceremonies for one batch of new toasts (those of one state change), in the order they play:
 * the title (or the Club Champion), then Promotion, then the checkmate milestone (MISSION COMPLETE
 * at 100,000, a medal below), then one medal for all achievements. Several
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

  // Checkmate milestones: 100,000 is the full ceremony, a lower one a medal (the highest of the batch).
  let milestone: { toast: Toast; value: number } | null = null;
  for (const t of ordered) {
    if (t.kind !== "mission") continue;
    const value = Number(t.refId);
    if (Number.isFinite(value) && (!milestone || value > milestone.value)) milestone = { toast: t, value };
  }
  if (milestone) {
    for (const [at, id] of Object.entries(MILESTONE_ACHIEVEMENTS)) {
      if (id && Number(at) <= milestone.value) skipAchievements.add(id);
    }
    const { toast, value } = milestone;
    out.push(
      value >= MISSION_TARGET
        ? { kind: "missionComplete", key: `t${toast.id}` }
        : { kind: "mission", key: `t${toast.id}`, milestone: value, text: toast.text, detail: toast.detail ?? "" },
    );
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
