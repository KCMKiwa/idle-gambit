"use client";

// The lesson card of a chapter: rules, tip and the demo position. Shown on the first visit and
// reopened with "Rules".
import { Icon } from "@/components/art";
import { Board } from "@/components/training/Board";
import { Button } from "@/components/ui/Button";
import type { ChapterId } from "@/lib/curriculumIds";
import { CHAPTERS, OPENINGS } from "@/lib/school";
import { isOpeningChapter } from "./parts";

export interface ChapterIntroProps {
  chapterId: ChapterId;
  /** "Start" (first visit) or "Back to training" (reopened). */
  startLabel: string;
  onStart: () => void;
}

export function ChapterIntro({ chapterId, startLabel, onStart }: ChapterIntroProps) {
  const chapter = CHAPTERS[chapterId];
  const orientation = isOpeningChapter(chapterId) && OPENINGS[chapterId].playerColor === "b" ? "black" : "white";
  return (
    <div className="ig-panel ig-panel-raised flex min-h-0 flex-col gap-3 p-4" data-testid="chapter-intro">
      {/* The rules scroll only if they must; the tip and the Start button stay in view (720 p stage). */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <p className="text-[16px] leading-snug text-text">{chapter.summary}</p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="mx-auto w-full max-w-[220px] shrink-0 sm:mx-0 sm:w-[220px]">
            <Board
              position={chapter.demo.position}
              highlights={chapter.demo.highlights}
              orientation={orientation}
              label={`Diagram: ${chapter.name}`}
            />
          </div>
          <ul className="flex min-w-0 flex-1 flex-col gap-1.5 text-[15px] leading-snug text-text">
            {chapter.rules.map((rule) => (
              <li key={rule} className="flex items-start gap-2">
                <Icon name="check" scale={2} className="mt-0.5 shrink-0" />
                <span className="min-w-0">{rule}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex shrink-0 items-end gap-3">
        <p className="ig-inset flex min-w-0 flex-1 items-start gap-2 px-3 py-2 text-[15px] leading-snug text-text">
          <Icon name="insight" scale={2} className="mt-0.5 shrink-0" />
          <span className="min-w-0">
            <span className="font-semibold text-brass">Tip: </span>
            {chapter.tip}
          </span>
        </p>
        <Button variant="primary" onClick={onStart} className="shrink-0">
          {startLabel}
        </Button>
      </div>
    </div>
  );
}
