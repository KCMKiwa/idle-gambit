"use client";

// The army roster in the right column (task 37), between Up next and the coach strip: one line
// "Your set  7 / 15" and the fifteen pieces of the real set (8 pawns, 2 knights, 2 bishops, 2
// rooks, 1 queen) as small sprites: an owned piece in full colour, one not recruited yet as a dark
// silhouette. A kind that is not unlocked yet carries a small lock; hovering or focusing it shows
// "after Pete". Data from `armyRosterView`; no game maths here.
import { memo } from "react";
import type { ArmyRosterView, PieceId, RosterSlot } from "@/lib/factory";
import { Icon, MINI_PIECE_SPRITES, Sprite, WHITE_PIECE_PALETTE } from "@/components/art";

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
    <section className="ig-bs-roster" aria-label={`Your set: ${view.owned} of ${view.total} pieces`} data-testid="army-roster">
      <h2 className="ig-bs-roster-title">
        Your set <span className="ig-bs-roster-count" data-testid="roster-count">{view.owned} / {view.total}</span>
      </h2>
      <ul className="ig-bs-roster-row">
        {groups.map((g) => {
          const owned = g.slots.filter((s) => s.owned).length;
          const locked = g.slots[0].locked;
          const after = g.slots[0].unlockAfter;
          const label = locked ? `${PLURAL[g.kind]}: after ${after}` : `${PLURAL[g.kind]}: ${owned} of ${g.slots.length}`;
          return (
            <li
              key={g.kind}
              className="ig-bs-roster-group"
              data-kind={g.kind}
              data-locked={locked ? "" : undefined}
              tabIndex={locked ? 0 : undefined}
              aria-label={label}
              title={label}
              data-testid="roster-group"
            >
              {g.slots.map((s, i) => (
                <span key={i} className={`ig-bs-roster-slot ${s.owned ? "" : "ig-silhouette"}`} data-owned={s.owned ? "" : undefined} data-testid="roster-slot" aria-hidden="true">
                  <Sprite sprite={MINI_PIECE_SPRITES[LETTER[s.kind]]} palette={WHITE_PIECE_PALETTE} scale={3} />
                </span>
              ))}
              {locked ? (
                <>
                  <span className="ig-bs-roster-lock" aria-hidden="true">
                    <Icon name="lock" scale={1} />
                  </span>
                  <span className="ig-bs-roster-tip" aria-hidden="true">
                    after {after}
                  </span>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
});
