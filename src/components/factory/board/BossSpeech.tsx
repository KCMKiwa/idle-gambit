"use client";

// The boss's line during a fight and right after it (SPEC §16.2): a speech bubble that hangs over
// the top edge of the board, its tail pointing left towards the opponent card; at most two lines.
// The text is `bossLine(bossId, moment, n)` of `drama/lines.ts`. Clicks go through it.
import { memo } from "react";
import type { BossCardView } from "@/lib/factory";
import { bossLine } from "../drama/lines";

/** The boss's line now: in a fight or while its result shows; null otherwise. */
export function speechLine(card: BossCardView | null): string | null {
  if (!card || (!card.fight && !card.result)) return null;
  return bossLine(card.bossId, card.line.moment, card.line.n);
}

export const BossSpeech = memo(function BossSpeech({ text }: { text: string }) {
  return (
    <p key={text} className="ig-st-speech" data-testid="boss-line" role="status">
      <span className="ig-st-speech-tail" aria-hidden="true" />
      {text}
    </p>
  );
});
