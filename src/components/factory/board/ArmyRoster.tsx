"use client";

// The "Your set" card of the shop column (SPEC §16.2), between the shop and the coaches: the blue
// tab "YOUR SET" with "7 / 15", and on a second line the fifteen pieces of the real set (8 pawns, 2
// knights, 2 bishops, 2 rooks, 1 queen) as small sprites: an owned piece in full colour, one not
// recruited yet as a dark silhouette. A kind that is not unlocked yet carries a small lock; hovering
// or focusing it shows "after Pete". Data from `armyRosterView`; no game maths here. Anchor:
// `data-set-slot="<kind>-<n>"` on each slot (n from 1 within the kind: "pawn-1" … "queen-1").
import { memo } from "react";
import type { ArmyRosterView, PieceId, RosterSlot } from "@/lib/factory";
import { Icon, MINI_PIECE_SPRITES, Sprite, WHITE_PIECE_PALETTE } from "@/components/art";
import { StageCard } from "./StageCard";

const LETTER: Readonly<Record<PieceId, "p" | "n" | "b" | "r" | "q">> = { pawn: "p", knight: "n", bishop: "b", rook: "r", queen: "q" };
const PLURAL: Readonly<Record<PieceId, string>> = { pawn: "Pawns", knight: "Knights", bishop: "Bishops", rook: "Rooks", queen: "Queen" };

/** The slots grouped by kind, in the order of the set. */
export function rosterGroups(slots: readonly RosterSlot[]): { kind: PieceId; slots: RosterSlot[] }[] {
  const groups: { kind: PieceId; slots: RosterSlot[] }[] = [];
  for (const slot of slots) {
    const last = groups[groups.length - 1];
    if (last && last.kind === slot.kind) last.slots.push(slot);
    else groups.push({ kind: slot.kind, slots: [slot] });
  }
  return groups;
}

export const ArmyRoster = memo(function ArmyRoster({ view }: { view: ArmyRosterView }) {
  const groups = rosterGroups(view.slots);
  return (
    <StageCard
      tab="Your set"
      tone="blue"
      label={`Your set: ${view.owned} of ${view.total} pieces`}
      className="ig-st-set"
      testId="army-roster"
      aside={
        <span className="ig-st-card-aside" data-testid="roster-count">
          {view.owned} / {view.total}
        </span>
      }
    >
      <ul className="ig-st-set-row">
        {groups.map((g) => {
          const owned = g.slots.filter((s) => s.owned).length;
          const locked = g.slots[0].locked;
          const after = g.slots[0].unlockAfter;
          const label = locked ? `${PLURAL[g.kind]}: after ${after}` : `${PLURAL[g.kind]}: ${owned} of ${g.slots.length}`;
          return (
            <li
              key={g.kind}
              className="ig-st-set-group"
              data-kind={g.kind}
              data-locked={locked ? "" : undefined}
              tabIndex={locked ? 0 : undefined}
              aria-label={label}
              title={label}
              data-testid="roster-group"
            >
              {g.slots.map((s, i) => (
                <span
                  key={i}
                  className={`ig-st-set-slot ${s.owned ? "" : "ig-silhouette"}`}
                  data-owned={s.owned ? "" : undefined}
                  data-set-slot={`${s.kind}-${i + 1}`}
                  data-testid="roster-slot"
                  aria-hidden="true"
                >
                  <Sprite sprite={MINI_PIECE_SPRITES[LETTER[s.kind]]} palette={WHITE_PIECE_PALETTE} scale={2} />
                </span>
              ))}
              {locked ? (
                <>
                  <span className="ig-st-set-lock" aria-hidden="true">
                    <Icon name="lock" scale={1} />
                  </span>
                  <span className="ig-st-set-tip" aria-hidden="true">
                    after {after}
                  </span>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </StageCard>
  );
});
