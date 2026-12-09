"use client";

// The league ladder of the run column (SPEC §16.2): the eight league crests in a row and the crown
// at the end. Leagues done are filled and ticked, the current one is raised and glows in its league
// colour (`--felt-accent` of the stage), later ones are dark. Under it "League 2 of 8 · Chess Café".
// Hover or focus on a crest names the league and its boss. A crest that becomes current pops
// (`ig-st-rung-pop`). Data from `ladderView`. Anchor: `data-ladder`.
import { memo, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "@/components/fx";
import type { LadderRung, LadderView } from "@/lib/factory";
import { FACTORY_PALETTE, Icon, Sprite, leagueCrest } from "@/components/art";

const STATUS_WORDS: Readonly<Record<LadderRung["status"], string>> = { done: "won", current: "now", later: "ahead" };

/** "Chess Café · Sir Knightley": what hovering a crest shows. */
export function rungTip(rung: Pick<LadderRung, "name" | "bossName">): string {
  return `${rung.name} · ${rung.bossName}`;
}

function Rung({ rung }: { rung: LadderRung }) {
  const current = rung.status === "current";
  const label = `League ${rung.index + 1}: ${rung.name}, boss ${rung.bossName} (${STATUS_WORDS[rung.status]})`;
  // The tips of the first and the last crests open inwards, so they stay on the stage.
  const side = rung.index < 3 ? "start" : rung.index > 4 ? "end" : "middle";
  return (
    <li className="ig-st-rung" data-status={rung.status} data-side={side} tabIndex={0} aria-label={label} data-testid="ladder-rung">
      <span className="ig-st-rung-crest" aria-hidden="true">
        <Sprite sprite={leagueCrest(rung.index)} palette={FACTORY_PALETTE} scale={current ? 2 : 1} />
      </span>
      {rung.status === "done" ? (
        <span className="ig-st-rung-tick" aria-hidden="true">
          <Icon name="check" scale={1} />
        </span>
      ) : null}
      <span className="ig-st-rung-tip" aria-hidden="true">
        {rungTip(rung)}
      </span>
    </li>
  );
}

/** Which rung is current: a league index, 8 for the crown. */
function currentRung(view: LadderView): number {
  const i = view.rungs.findIndex((r) => r.status === "current");
  return i >= 0 ? i : view.crown.status === "current" ? view.rungs.length : -1;
}

export const LeagueLadder = memo(function LeagueLadder({ view }: { view: LadderView }) {
  const list = useRef<HTMLOListElement>(null);
  const current = currentRung(view);
  const prev = useRef(current);
  // A new current crest fills with a pop (SPEC §16.4 item 9); not on mount, not with reduced motion.
  useLayoutEffect(() => {
    if (prev.current === current) return;
    prev.current = current;
    const el = list.current?.children[current];
    if (!(el instanceof HTMLElement) || prefersReducedMotion()) return;
    el.classList.remove("ig-st-rung-pop");
    void el.offsetWidth;
    el.classList.add("ig-st-rung-pop");
  }, [current]);
  return (
    <section className="ig-st-ladder" aria-label="League ladder" data-ladder="" data-testid="league-ladder">
      <ol className="ig-st-rungs" ref={list}>
        {view.rungs.map((r) => (
          <Rung key={r.index} rung={r} />
        ))}
        <li
          className="ig-st-rung ig-st-crown"
          data-status={view.crown.status}
          data-side="end"
          tabIndex={0}
          aria-label={`The crown: ${view.crown.name}`}
          data-testid="ladder-crown"
        >
          <span className="ig-st-rung-crest" aria-hidden="true">
            <Icon name="crown" scale={view.crown.status === "current" ? 3 : 2} />
          </span>
          <span className="ig-st-rung-tip" aria-hidden="true">
            {view.crown.name}
          </span>
        </li>
      </ol>
      <p className="ig-st-ladder-line" data-testid="ladder-line">
        {view.line}
      </p>
    </section>
  );
});
