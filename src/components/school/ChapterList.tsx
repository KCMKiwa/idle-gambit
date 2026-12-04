"use client";

// The eight chapters of the Master Class as cards: piece, name, summary, stars, progress, kind.
import { memo } from "react";
import { Icon, PieceSprite } from "@/components/art";
import { CHAPTER_IDS, type ChapterId } from "@/lib/curriculumIds";
import type { ChapterStatus } from "@/lib/game";
import { CHAPTERS } from "@/lib/school";
import { Stars, kindLabel, starProgress } from "./parts";

export interface ChapterListProps {
  /** One status per chapter, in `CHAPTER_IDS` order. */
  statuses: readonly ChapterStatus[];
  onOpen: (id: ChapterId) => void;
}

export const ChapterList = memo(function ChapterList({ statuses, onOpen }: ChapterListProps) {
  return (
    <section aria-label="Master Class chapters" className="flex h-full min-h-0 flex-col gap-3">
      <h2 className="ig-heading text-[22px]">Master Class</h2>
      <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-3 overflow-y-auto pr-1 pb-2 xl:grid-cols-2">
        {CHAPTER_IDS.map((id, i) => {
          const status = statuses[i];
          const content = CHAPTERS[id];
          const locked = !status.unlocked;
          return (
            // A row's two cards share its height; the kind line sits at the bottom of each.
            <li key={id} className="flex" data-testid={`chapter-cell-${id}`}>
              <button
                type="button"
                className={`ig-card flex w-full items-start gap-3 self-stretch p-3 text-left ${locked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:outline-3 hover:outline-brass"}`}
                aria-disabled={locked ? true : undefined}
                aria-label={locked ? `${content.name}, locked: ${status.requirement}` : content.name}
                data-testid={`chapter-${id}`}
                onClick={() => {
                  if (!locked) onOpen(id);
                }}
              >
                <span className={`ig-tile relative h-14 w-14 ${locked ? "ig-grey" : ""}`} aria-hidden="true">
                  <PieceSprite type={content.icon} color="w" scale={2} />
                  {locked ? <Icon name="lock" scale={2} className="absolute -right-2 -bottom-2" /> : null}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1 self-stretch">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="text-[17px] font-semibold text-text">{content.name}</span>
                    <span className="flex items-center gap-2">
                      <Stars count={status.stars} />
                      <span className="text-[15px] text-muted tabular-nums" data-testid="chapter-progress">
                        {starProgress(status)}
                      </span>
                    </span>
                  </span>
                  <span className="text-[15px] leading-snug text-muted">{content.summary}</span>
                  <span className="mt-auto flex flex-wrap items-center gap-2 text-[15px]" data-testid="chapter-kind">
                    <span className="text-info">{kindLabel(id)}</span>
                    {locked ? (
                      <span className="flex items-center gap-1 text-bad" data-testid="chapter-lock">
                        <Icon name="lock" scale={1} />
                        {status.requirement}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
});
