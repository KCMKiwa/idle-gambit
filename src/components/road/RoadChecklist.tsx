"use client";

import type { GameState, RequirementItem, RoadStage } from "@/lib/game";
import { Character, Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { jumpFor, type RoadJump } from "./jump";

export interface RoadChecklistProps {
  state: GameState;
  /** The current stage, null once every rival is beaten. */
  stage: RoadStage | null;
  onGo: (jump: RoadJump) => void;
}

function Line({ state, item, onGo }: { state: GameState; item: RequirementItem; onGo: (jump: RoadJump) => void }) {
  if (item.met) {
    return (
      <li data-met="true" className="flex items-center gap-2 py-1 text-[15px] leading-snug text-muted">
        <Icon name="check" scale={2} className="shrink-0" />
        <span className="min-w-0">{item.label}</span>
        <span className="sr-only">(done)</span>
      </li>
    );
  }
  const jump = jumpFor(state, item);
  return (
    <li data-met="false" className="flex items-start gap-2 py-1.5">
      <span aria-hidden="true" className="mt-1.5 h-3 w-3 shrink-0 border-2 border-ink bg-brass" />
      <div className="min-w-0 flex-1">
        <div className="text-[17px] leading-tight font-bold text-text">{item.label}</div>
        {item.hint ? <div className="text-[15px] leading-snug text-muted">{item.hint}</div> : null}
      </div>
      {jump ? (
        <Button size="sm" variant="primary" className="shrink-0" aria-label={`Go: ${item.label}`} onClick={() => onGo(jump)}>
          Go
        </Button>
      ) : null}
    </li>
  );
}

/** The current stage's checklist (`rivalRequirements`): met lines ticked, unmet ones with a hint and `Go`. */
export function RoadChecklist({ state, stage, onGo }: RoadChecklistProps) {
  if (!stage) {
    return (
      <section aria-label="Checklist" className="ig-inset flex flex-col items-center gap-2 px-4 py-6 text-center">
        <Icon name="trophy" scale={4} />
        <p className="ig-heading text-[20px]">Every rival is beaten</p>
        <p className="text-[15px] text-muted">You are the Club Champion. The road is behind you.</p>
      </section>
    );
  }
  const items = stage.requirements;
  const unmet = items.filter((i) => !i.met);
  const met = items.filter((i) => i.met);
  return (
    <section aria-label="Checklist" className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="ig-tile h-[82px] w-[76px] shrink-0 bg-bad-dark!">
          <Character character={stage.rivalId} mood="angry" scale={3} />
        </span>
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-wider text-muted uppercase">Next rival</div>
          <h3 className="ig-heading text-[22px] leading-tight">{stage.name}</h3>
          <div className="flex flex-wrap items-center gap-2 text-[15px] text-muted">
            <span className="font-bold text-brass">{stage.elo} Elo</span>
            <span>· Title: {stage.title}</span>
            <Chip tone={stage.kind === "game" ? "bad" : "muted"}>{stage.kind === "game" ? "Full game" : "Exam"}</Chip>
          </div>
        </div>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-[17px] font-bold text-text">To face {stage.name}</h4>
        <span className="text-[15px] text-muted tabular-nums">
          {met.length} / {items.length} done
        </span>
      </div>
      {unmet.length === 0 ? (
        <div className="ig-inset flex items-center gap-3 px-3 py-2">
          <Icon name="flame" scale={2} />
          <span className="min-w-0 flex-1 text-[17px] font-bold text-good">Ready: challenge {stage.name}</span>
          <Button size="sm" variant="danger" className="shrink-0" onClick={() => onGo({ kind: "rivals" })}>
            Go
          </Button>
        </div>
      ) : null}
      <ul aria-label="Requirements" className="ig-inset flex flex-col px-3 py-1">
        {[...unmet, ...met].map((item) => (
          <Line key={item.id} state={state} item={item} onGo={onGo} />
        ))}
      </ul>
    </section>
  );
}
