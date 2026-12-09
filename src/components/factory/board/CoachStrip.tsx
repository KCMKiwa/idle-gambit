"use client";

// The coaches card at the bottom of the shop column (SPEC §15.5, §16.2): the blue tab "COACHES"
// with "35 wins / min" beside it, then up to seven small coach boards in one row (`CoachBoard` at
// half size), each with its progress to the next win and a "#" stamp when a win comes in (`wins`
// rose). Before the first coach only the quiet line of `coachBoardsView`.
import { memo } from "react";
import type { CoachBoardsView } from "@/lib/factory";
import { CoachBoard, COACH_TILE } from "../art";
import { formatAmount } from "../view";
import { SHOP_COLUMN } from "./layout";
import { StageCard } from "./StageCard";

/** A coach board is drawn at this share of its size (seven fit the shop column). */
export const COACH_ZOOM = 0.5;

/** Width of the coach row inside the card (the column less the card's border and padding). */
export const COACH_ROW_WIDTH = SHOP_COLUMN.width - 18;

/** Gap between the small boards: 8 px, less when seven have to fit the row. */
export function coachGap(count: number, width = COACH_ROW_WIDTH): number {
  if (count <= 1) return 8;
  const tile = COACH_TILE * COACH_ZOOM;
  return Math.max(0, Math.min(8, Math.floor((width - count * tile) / (count - 1))));
}

export const CoachStrip = memo(function CoachStrip({ view }: { view: CoachBoardsView }) {
  const count = view.coaches.length;
  const aside =
    count > 0 ? (
      <span className="ig-st-card-aside" data-testid="coach-rate">
        {formatAmount(view.winsPerMinute)} wins / min
      </span>
    ) : null;
  return (
    <StageCard tab="Coaches" tone="blue" label="Coach boards" aside={aside} className="ig-st-coaches" testId="coach-boards" data={{ "data-quiet": count === 0 ? "" : undefined }}>
      {count === 0 ? (
        view.quietLine ? (
          <p className="ig-st-quiet" data-testid="coach-quiet">
            {view.quietLine}
          </p>
        ) : null
      ) : (
        <>
          <ul className="ig-st-coach-row" style={{ gap: coachGap(count) }}>
            {view.coaches.map((c) => (
              <li key={c.index} className="ig-st-coach-slot">
                <CoachBoard
                  state="active"
                  progress={c.progress}
                  winKey={c.wins}
                  label={`Coach ${c.index + 1}: ${c.wins} ${c.wins === 1 ? "win" : "wins"}`}
                />
              </li>
            ))}
          </ul>
          <p className="ig-st-coach-share">Each plays with {Math.round(view.share * 100)} % of your army</p>
        </>
      )}
    </StageCard>
  );
});
