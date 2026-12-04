"use client";

import { Icon } from "@/components/art";
import type { CeremonyItem } from "./ceremonies";

type AchievementItem = Extract<CeremonyItem, { kind: "achievement" }>;

export interface CeremonyAchievementProps {
  item: AchievementItem;
  still: boolean;
  /** A click on the medal skips it (the rest of the window stays usable). */
  onSkip: () => void;
}

/** At most this many names are listed under "N achievements". */
const MAX_NAMES = 3;

/** An achievement medal drops in at the top; several at once share one medal. */
export function CeremonyAchievement({ item, still, onSkip }: CeremonyAchievementProps) {
  const n = item.names.length;
  const single = n === 1;
  const listed = item.names.slice(0, MAX_NAMES).join(", ") + (n > MAX_NAMES ? ` +${n - MAX_NAMES} more` : "");
  return (
    <div className={`ig-cer-medal ${still ? "" : "ig-cer-drop"}`} data-ceremony="achievement" onClick={onSkip}>
      <span className="ig-cer-medal-disc" aria-hidden="true">
        <span className="ig-cer-medal-tails" />
        <Icon name="trophy" scale={3} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="ig-cer-medal-label">{single ? "Achievement" : `${n} achievements`}</span>
        <span className="ig-cer-medal-name">{single ? item.names[0] : listed}</span>
      </span>
    </div>
  );
}
