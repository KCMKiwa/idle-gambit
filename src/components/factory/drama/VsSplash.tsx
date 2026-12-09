"use client";

// The VS splash of a boss fight (SPEC §16.4 item 6): 0.9 s over the stage on CHALLENGE. Your white
// king comes in from the left on a blue band, the boss's portrait (three times the card's) and
// name from the right on a red band, and "VS" is stamped in the middle. It takes no pointer
// events: hits on the board already count. Reduced motion: the finished splash stands still.
import { memo } from "react";
import type { BossId } from "@/lib/factory";
import { Character } from "@/components/art";
import { WhiteKing } from "../art";

/** How long the splash plays. */
export const VS_MS = 900;

export const VsSplash = memo(function VsSplash({ bossId, bossName, still = false }: { bossId: BossId; bossName: string; still?: boolean }) {
  return (
    <div className={`ig-dr-vs ${still ? "ig-dr-still" : ""}`} data-testid="vs-splash" role="status" aria-label={`You versus ${bossName}`}>
      <span className="ig-dr-vs-band ig-dr-vs-left" aria-hidden="true">
        <span className="ig-dr-vs-king">
          <WhiteKing scale={10} />
        </span>
      </span>
      <span className="ig-dr-vs-band ig-dr-vs-right" aria-hidden="true">
        <span className="ig-dr-vs-name font-display">{bossName}</span>
        <span className="ig-dr-vs-boss">
          <Character character={bossId} mood="angry" scale={8} blink={false} />
        </span>
      </span>
      <span className="ig-dr-vs-word font-display" aria-hidden="true">
        VS
      </span>
    </div>
  );
});
