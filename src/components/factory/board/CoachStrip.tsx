"use client";

// The coach boards at the bottom of the right column (SPEC §15.5, §15.9), about 110 px: one line
// ("Coaches · 12 wins / min · each plays with 20 % of your army") over a row of `CoachBoard`
// tiles, one per coach, each with its progress to the next win and a "#" pulse when a win comes
// in (`wins` rose). Before the coaches only the quiet line of `coachBoardsView`.
import { memo } from "react";
import type { CoachBoardsView } from "@/lib/factory";
import { CoachBoard, COACH_TILE } from "../art";
import { formatAmount } from "../view";
import { RIGHT_COLUMN_WIDTH } from "./layout";

/** Gap between the tiles: 8 px, less when seven coaches have to fit the column. */
export function coachGap(count: number, width = RIGHT_COLUMN_WIDTH): number {
  if (count <= 1) return 8;
  return Math.max(0, Math.min(8, Math.floor((width - count * COACH_TILE) / (count - 1))));
}

export const CoachStrip = memo(function CoachStrip({ view, quiet = true }: { view: CoachBoardsView; /** Show the quiet line (hidden while the tutorial bubble sits there). */ quiet?: boolean }) {
  const count = view.coaches.length;
  return (
    <section className="ig-bs-coaches" aria-label="Coach boards" data-testid="coach-boards" data-quiet={count === 0 ? "" : undefined}>
      {count === 0 ? (
        quiet && view.quietLine ? (
          <p className="ig-bs-coaches-quiet" data-testid="coach-quiet">
            {view.quietLine}
          </p>
        ) : null
      ) : (
        <>
          <p className="ig-bs-coaches-head">
            <span className="text-text">Coaches</span>
            <span className="text-good" data-testid="coach-rate">
              {formatAmount(view.winsPerMinute)} wins / min
            </span>
            <span className="text-muted">each plays with {Math.round(view.share * 100)} % of your army</span>
          </p>
          <ul className="ig-bs-coach-row" style={{ gap: coachGap(count) }}>
            {view.coaches.map((c) => (
              <li key={c.index}>
                <CoachBoard
                  state="active"
                  progress={c.progress}
                  winKey={c.wins}
                  label={`Coach ${c.index + 1}: ${c.wins} ${c.wins === 1 ? "win" : "wins"}`}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
});
