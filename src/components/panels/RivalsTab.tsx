"use client";

import { useEffect, useRef, useState } from "react";
import {
  canStartMatch,
  masteryLevel,
  matchStatus,
  rivalLadder,
  rivalRequirements,
  type GameState,
  type LessonId,
  type MatchStatus,
  type RequirementItem,
  type RivalDef,
  type RivalId,
  type RivalRow,
} from "@/lib/game";
import { LESSONS as LESSON_CONTENT } from "@/lib/puzzles";
import { Character, Icon, PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { lessonPiece } from "@/components/ui/lessonPiece";
import { TUTORIAL_ANCHOR } from "@/components/intro/anchors";
import { chapterName } from "@/components/road/format";

export interface RivalsTabProps {
  state: GameState;
  /** Current time (the last tick), for the cooldown. */
  now: number;
  onPlayMatch: (rivalId: RivalId) => void;
}

function PoolIcons({ state, pool }: { state: GameState; pool: readonly LessonId[] }) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Lessons in this match">
      {pool.map((id) => {
        const learned = masteryLevel(state, id) >= 1;
        const name = LESSON_CONTENT[id].name;
        const label = learned ? name : `${name} (not learned yet)`;
        return (
          <li key={id} title={label} aria-label={label} className="ig-tile h-7 w-7 border-2!">
            <PieceSprite type={lessonPiece(id)} color="w" scale={1} className={learned ? "" : "opacity-40 grayscale"} />
          </li>
        );
      })}
    </ul>
  );
}

function StatusChip({ row }: { row: RivalRow }) {
  if (row.status === "beaten") return <Chip tone="good" icon={<Icon name="check" scale={1} />}>Beaten</Chip>;
  if (row.status === "current") return <Chip tone="bad" icon={<Icon name="flame" scale={1} />}>Next</Chip>;
  return <Chip icon={<Icon name="lock" scale={1} />}>Locked</Chip>;
}

/** The rival as a portrait: beaten = sad and grey with a trophy, next = angry, locked = a silhouette. */
function Portrait({ row }: { row: RivalRow }) {
  const { rival, status } = row;
  const current = status === "current";
  return (
    <div
      aria-hidden="true"
      className={`ig-tile relative z-[1] ${current ? "h-[100px] w-[88px] bg-bad-dark!" : "h-[72px] w-[64px]"}`}
    >
      <Character
        character={rival.id}
        mood={status === "beaten" ? "sad" : current ? "angry" : "idle"}
        scale={current ? 3 : 2}
        blink={status !== "upcoming"}
        className={status === "beaten" ? "ig-grey" : status === "upcoming" ? "ig-silhouette" : ""}
      />
      {status === "beaten" ? (
        <span className="absolute -right-3 -bottom-3">
          <Icon name="trophy" scale={2} />
        </span>
      ) : status === "upcoming" ? (
        <span className="absolute -right-3 -bottom-3">
          <Icon name="lock" scale={2} />
        </span>
      ) : null}
    </div>
  );
}

/** "Full game · you play White · no take-backs" or "6 exercises, 1 mistake allowed". */
function matchFormat(rival: RivalDef): string {
  if (rival.kind === "game") {
    return `Full game · you play ${rival.playerColor === "black" ? "Black" : "White"} · no take-backs`;
  }
  const mistakes = rival.allowedMistakes === 1 ? "1 mistake" : `${rival.allowedMistakes} mistakes`;
  return `${rival.questions} exercises, ${mistakes} allowed`;
}

function UnmetLine({ item }: { item: RequirementItem }) {
  return (
    <li data-met="false" className="flex items-start gap-2">
      <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 bg-brass" />
      <span className="min-w-0">
        <span className="font-semibold text-text">{item.label}</span>
        {item.hint ? <span className="block leading-snug text-muted">{item.hint}</span> : null}
      </span>
    </li>
  );
}

function MetLine({ item }: { item: RequirementItem }) {
  return (
    <li data-met="true" className="flex items-start gap-2">
      <Icon name="check" scale={1} className="mt-1 shrink-0" />
      <span className="min-w-0 text-muted">
        {item.label}
        <span className="sr-only"> (done)</span>
      </span>
    </li>
  );
}

/**
 * The next rival's checklist: the open lines first with their hints (as on the Road), then one
 * collapsed `13 of 16 done` line that shows the met lines on click.
 */
function Checklist({ items }: { items: RequirementItem[] }) {
  const [open, setOpen] = useState(false);
  const unmet = items.filter((i) => !i.met);
  const met = items.filter((i) => i.met);
  return (
    <ul className="ig-inset mt-2 flex flex-col gap-1 px-3 py-2 text-[15px]" aria-label="Checklist">
      {unmet.map((item) => (
        <UnmetLine key={item.id} item={item} />
      ))}
      {met.length > 0 ? (
        <li data-summary="true">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex cursor-pointer items-center gap-2 text-left text-muted hover:text-text"
          >
            <Icon name="check" scale={1} className="shrink-0" />
            <span className="tabular-nums">
              {met.length} of {items.length} done
            </span>
            <span aria-hidden="true" className="text-[13px]">
              {open ? "▲" : "▼"}
            </span>
          </button>
        </li>
      ) : null}
      {open ? met.map((item) => <MetLine key={item.id} item={item} />) : null}
    </ul>
  );
}

function CurrentAction({
  state,
  now,
  match,
  rival,
  onPlayMatch,
}: {
  state: GameState;
  now: number;
  match: MatchStatus;
  rival: RivalDef;
  onPlayMatch: (id: RivalId) => void;
}) {
  if (canStartMatch(state, rival.id, now)) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          variant="danger"
          size="lg"
          data-tutorial={TUTORIAL_ANCHOR.challenge}
          onClick={() => onPlayMatch(rival.id)}
        >
          <Icon name="flame" scale={2} />
          Play match
        </Button>
        {rival.kind === "exam" ? (
          <span className="flex items-center gap-1 text-[15px] text-muted">
            <Icon name="hourglass" scale={1} />
            {match.timerSeconds} s per exercise
          </span>
        ) : null}
      </div>
    );
  }
  const items = rivalRequirements(state, rival.id, chapterName);
  return (
    <>
      {items.some((i) => !i.met) ? <Checklist items={items} /> : null}
      {match.cooldownMs > 0 ? (
        <p className="ig-inset mt-2 flex items-center gap-2 px-3 py-2 text-[15px] text-muted">
          <Icon name="hourglass" scale={1} />
          {`Rematch in ${Math.ceil(match.cooldownMs / 1000)}s`}
        </p>
      ) : null}
    </>
  );
}

/** Space left above the next rival's card when the tab scrolls to it (the panel's padding). */
const CARD_MARGIN_PX = 12;

/** The nearest ancestor that scrolls vertically (the side panel), or null. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

/** The rival ladder, rival 1 at the top: portraits on a wooden rail. */
export function RivalsTab({ state, now, onPlayMatch }: RivalsTabProps) {
  const ladder = rivalLadder(state);
  const match = matchStatus(state, now, chapterName);
  // When the tab opens, the next rival's card (and its Play match button) is brought into view,
  // at once and only then: later the player's own scrolling is left alone.
  const currentRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const card = currentRef.current;
    const box = card ? scrollParent(card) : null;
    if (!card || !box) return;
    const view = box.getBoundingClientRect();
    const r = card.getBoundingClientRect();
    if (r.top >= view.top && r.bottom <= view.bottom) return;
    box.scrollTop = Math.max(0, box.scrollTop + r.top - view.top - CARD_MARGIN_PX);
  }, []);
  return (
    <ol className="relative flex flex-col gap-3 pb-1">
      <span
        aria-hidden="true"
        className="absolute top-4 bottom-4 left-[51px] w-3 border-x-[3px] border-ink bg-wood"
      />
      {ladder.map((row) => {
        const { rival } = row;
        const current = row.status === "current";
        const upcoming = row.status === "upcoming";
        return (
          <li
            key={rival.id}
            ref={current ? currentRef : undefined}
            aria-label={rival.name}
            className={`ig-card flex items-start gap-3 p-2.5 ${current ? "ig-card-active" : ""} ${upcoming ? "bg-panel!" : ""}`}
          >
            <div className="flex w-[88px] shrink-0 justify-center">
              <Portrait row={row} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className={`min-w-0 text-[17px] leading-tight font-bold ${upcoming ? "text-muted" : "text-text"}`}>
                  {rival.name}
                </h3>
                <StatusChip row={row} />
              </div>
              <p className="mt-0.5 text-[15px] leading-snug text-muted">
                <span className="font-bold text-brass">{rival.elo} Elo</span> · Title:{" "}
                <span className="text-text">{rival.title}</span>
              </p>
              <p className="text-[15px] leading-snug text-muted">{matchFormat(rival)}</p>
              {row.concedes ? <p className="mt-1 text-[15px] text-info">Concedes when you reach {rival.elo} Elo</p> : null}
              {rival.pool.length > 0 ? <PoolIcons state={state} pool={rival.pool} /> : null}
              {current ? (
                <CurrentAction state={state} now={now} match={match} rival={rival} onPlayMatch={onPlayMatch} />
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
