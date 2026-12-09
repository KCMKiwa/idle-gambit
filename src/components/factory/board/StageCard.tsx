"use client";

// A card of the Stage (SPEC §16.2, §16.3): a solid panel with the thick ink outline and the hard
// drop shadow, and a solid coloured tab at its top-left corner with dark text in the display face
// (uppercase). The tone says what the card is about, one meaning per colour: red the opponent,
// blue checkmates and the army, gold gold, green the shop, purple Trophies, orange Tempo. Something
// may sit on the tab row's right (`aside`).
import type { ReactNode } from "react";

export type StageTone = "red" | "blue" | "gold" | "green" | "purple" | "orange";

export interface StageCardProps {
  /** The tab's text (shown uppercase). */
  tab: string;
  tone: StageTone;
  /** Accessible name of the card (default the tab). */
  label?: string;
  /** Right of the tab, on the tab row. */
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
  testId?: string;
  /** Extra data attributes on the card. */
  data?: Record<`data-${string}`, string | undefined>;
}

export function StageCard({ tab, tone, label, aside, children, className = "", testId, data }: StageCardProps) {
  return (
    <section className={`ig-st-card ${className}`} data-tone={tone} aria-label={label ?? tab} data-testid={testId} {...data}>
      <div className="ig-st-card-head">
        <h2 className="ig-st-tab" data-testid={testId ? `${testId}-tab` : undefined}>
          {tab}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
