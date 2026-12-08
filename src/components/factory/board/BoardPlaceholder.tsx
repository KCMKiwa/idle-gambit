"use client";

// A placeholder of the Board screen of version 4 (SPEC §15.9), so the game can be played until
// task 36 builds the real screen on the same view models (`boardView`, `bossCardView`,
// `coachBoardsView`; the UI contract at the top of `src/lib/factory/boardView.ts`). Plain kit
// classes and Tailwind utilities, no art: an 8×8 grid of buttons with the piece letters and their
// guard points, the gold and checkmates, the boss card with CHALLENGE and the clock, the coaches
// as text. Input: a press on a square hits it, and with the button held every square the pointer
// enters is hit (a sweep); a held button on a piece repeats the hit `holdRate` times a second.
// Keyboard activation of a square (Enter) hits it too. No game maths here.
import { memo, useEffect, useRef } from "react";
import {
  PIECE_LETTER,
  PIECE_NAME,
  HALL_OF_FAME_NAME,
  boardView,
  bossCardView,
  canStartSeason,
  coachBoardsView,
  counterView,
  type BoardView,
  type BossCardView,
  type CoachBoardsView,
  type FactoryAction,
  type FactoryState,
} from "@/lib/factory";
import { Button } from "@/components/ui/Button";
import { formatAmount, formatWhole } from "../view";

const FILES = "abcdefgh";

export function squareLabel(square: number): string {
  return `${FILES[square & 7]}${(square >> 3) + 1}`;
}

/** Whole seconds left, rounded up. */
function seconds(ms: number): number {
  return Math.max(0, Math.ceil(ms / 1000));
}

export interface BoardPlaceholderProps {
  state: FactoryState;
  /** Game clock of the latest tick. */
  now: number;
  /** Current game clock for dispatching actions. */
  clock: () => number;
  dispatch: (action: FactoryAction) => void;
  /** A dialog or the title screen is up: no input. */
  paused: boolean;
  /** In the Hall of Fame: opens the "Start season N" dialog. */
  onStartSeason: () => void;
}

interface SquareInfo {
  label: string;
  text: string;
  tone: "black" | "white" | "marker" | "empty";
}

function squareInfo(view: BoardView, square: number): SquareInfo {
  const name = squareLabel(square);
  const b = view.black.find((p) => p.square === square);
  if (b) {
    const flags = [b.golden ? "golden" : "", b.guarded ? "guarded" : "", b.exposed ? "exposed: MATE!" : "", b.check ? "gives CHECK!" : ""]
      .filter((f) => f !== "")
      .join(", ");
    return {
      label: `${name}: black ${PIECE_NAME[b.kind].toLowerCase()}, guard ${formatAmount(b.hp)} of ${formatAmount(b.maxHp)}${flags ? `, ${flags}` : ""}`,
      text: PIECE_LETTER[b.kind],
      tone: "black",
    };
  }
  if (view.marker && view.marker.square === square) {
    const kind = view.marker.kind === "goldenKnight" ? "Golden Knight" : view.marker.kind === "blunder" ? "Blunder" : "Brilliancy";
    return { label: `${name}: ${kind}`, text: view.marker.kind === "goldenKnight" ? "GK" : view.marker.kind === "blunder" ? "??" : "!!", tone: "marker" };
  }
  const w = view.white.find((p) => p.square === square);
  if (w) return { label: `${name}: white ${PIECE_NAME[w.kind].toLowerCase()}`, text: PIECE_LETTER[w.kind].toLowerCase(), tone: "white" };
  return { label: `${name}: empty`, text: "", tone: "empty" };
}

const TONE: Record<SquareInfo["tone"], string> = {
  black: "text-ink font-bold",
  white: "text-text",
  marker: "text-brass font-bold",
  empty: "",
};

function BossCard({ card, onChallenge, paused }: { card: BossCardView; onChallenge: () => void; paused: boolean }) {
  return (
    <section className="ig-panel flex flex-col gap-1 p-2" aria-label="Boss" data-testid="boss-card">
      <p className="text-[18px] leading-tight font-bold text-text">{card.name}</p>
      {card.fight ? (
        <>
          <p className="text-[20px] text-bad" data-testid="boss-clock">
            {seconds(card.fight.msLeft)} s left
          </p>
          <p className="text-[18px] text-muted">
            CHECK! parried {card.fight.checksParried}, missed {card.fight.checksMissed} of {card.fight.checksTotal}
            {card.fight.wavesLeft > 0 ? ` · ${card.fight.wavesLeft} more army to come` : ""}
          </p>
        </>
      ) : (
        <>
          <p className="text-[18px] text-muted" data-testid="boss-progress">
            {formatWhole(card.mates)} / {formatWhole(card.gate)} checkmates
          </p>
          <p className="text-[18px] text-brass">{card.unlockLine}</p>
          {card.result ? (
            <p className={`text-[18px] ${card.result.won ? "text-good" : "text-bad"}`} data-testid="boss-result">
              {card.result.won ? `Won with ${seconds(card.result.clockLeftMs)} s on the clock` : "The flag fell"}
            </p>
          ) : null}
          {card.cooldownMs > 0 ? <p className="text-[18px] text-muted">Again in {seconds(card.cooldownMs)} s</p> : null}
          {card.canChallenge ? (
            <Button variant="primary" onClick={onChallenge} disabled={paused} data-testid="boss-challenge">
              CHALLENGE
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

function CoachLine({ view }: { view: CoachBoardsView }) {
  return (
    <section className="ig-panel flex flex-col gap-0.5 p-2" aria-label="Coaches" data-testid="coach-boards">
      {view.quietLine ? <p className="text-[18px] text-muted">{view.quietLine}</p> : null}
      {view.coaches.length > 0 ? (
        <>
          <ul className="flex flex-wrap gap-x-3 text-[18px] text-text">
            {view.coaches.map((c) => (
              <li key={c.index}>
                Coach {c.index + 1}: {Math.floor(c.progress * 100)} % · {formatWhole(c.wins)} {c.wins === 1 ? "win" : "wins"}
              </li>
            ))}
          </ul>
          <p className="text-[18px] text-muted">{formatAmount(view.winsPerMinute)} wins a minute</p>
        </>
      ) : null}
    </section>
  );
}

export const BoardPlaceholder = memo(function BoardPlaceholder({ state, now, clock, dispatch, paused, onStartSeason }: BoardPlaceholderProps) {
  const view = boardView(state, now);
  const card = bossCardView(state, now);
  const coaches = coachBoardsView(state, now);
  const counter = counterView(state);

  // The held button and the square under the pointer (sweeps and the hold repeat).
  const held = useRef(false);
  const over = useRef<number | null>(null);
  const live = useRef({ dispatch, clock, paused });
  useEffect(() => {
    live.current = { dispatch, clock, paused };
  });
  useEffect(() => {
    const up = () => {
      held.current = false;
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);
  const holdRate = view.holdRate;
  useEffect(() => {
    if (!(holdRate > 0)) return;
    const id = window.setInterval(() => {
      const { dispatch: send, clock: time, paused: still } = live.current;
      if (held.current && over.current !== null && !still) send({ type: "hit", square: over.current, now: time() });
    }, 1000 / holdRate);
    return () => window.clearInterval(id);
  }, [holdRate]);

  const hit = (square: number) => {
    if (!paused) dispatch({ type: "hit", square, now: clock() });
  };

  const rows = [7, 6, 5, 4, 3, 2, 1, 0];
  const next = `Next game in ${(Math.max(0, view.rematch?.msLeft ?? 0) / 1000).toFixed(1)} s`;
  const phaseLine =
    view.phase === "won"
      ? `Checkmate! ${next}`
      : view.phase === "bossWon"
        ? `Boss beaten! ${next}`
        : view.phase === "bossLost"
          ? `The flag fell. ${next}`
          : view.phase === "boss"
            ? "Boss fight: mate his king before the flag falls. Space parries a CHECK!"
            : null;

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-2" data-testid="board-placeholder">
      <div className="flex items-baseline justify-between gap-2 text-[18px]">
        <span className="text-text">
          Game {formatWhole(view.gameNo)}
          {view.simul > 1 ? ` · Simul ×${view.simul}` : ""}
        </span>
        <span className="text-brass" data-testid="board-gold">
          Gold {formatAmount(state.gold)}
        </span>
        <span className="text-text" data-testid="board-mates">
          Checkmates {formatWhole(counter.mates)}
        </span>
      </div>
      <div className="flex gap-3">
        <div
          role="grid"
          aria-label="Board"
          data-factory-tutorial="board"
          className="grid shrink-0 grid-cols-8 border-[3px] border-ink select-none"
          style={{ width: 8 * 64 + 6, touchAction: "none" }}
          onPointerLeave={() => {
            over.current = null;
          }}
        >
          {rows.map((rank) => (
            <div key={rank} role="row" className="contents">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((file) => {
                const square = rank * 8 + file;
                const info = squareInfo(view, square);
                const dark = (rank + file) % 2 === 0;
                const black = view.black.find((p) => p.square === square);
                return (
                  <button
                    key={square}
                    type="button"
                    role="gridcell"
                    aria-label={info.label}
                    data-testid="board-square"
                    data-square={squareLabel(square)}
                    data-tone={info.tone}
                    data-factory-tutorial={black?.kind === "king" ? "king" : undefined}
                    className={`relative flex h-16 w-16 flex-col items-center justify-center leading-none ${dark ? "bg-wood-dark" : "bg-wood"} ${TONE[info.tone]} ${
                      black?.check ? "outline-[3px] -outline-offset-[3px] outline-bad" : black?.exposed ? "outline-[3px] -outline-offset-[3px] outline-crown" : ""
                    }`}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      held.current = true;
                      over.current = square;
                      hit(square);
                    }}
                    onPointerEnter={(e) => {
                      over.current = square;
                      if (held.current && (e.buttons & 1) === 1) hit(square);
                    }}
                    onClick={(e) => {
                      // Keyboard activation (a pointer press already hit on pointerdown).
                      if (e.detail === 0) hit(square);
                    }}
                  >
                    <span className="text-[24px]">{info.text}</span>
                    {black ? (
                      <span className="text-[18px] text-ink" aria-hidden="true">
                        {formatAmount(black.hp)}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {card ? (
            <BossCard card={card} paused={paused} onChallenge={() => dispatch({ type: "challengeBoss", now: clock() })} />
          ) : (
            <section className="ig-panel flex flex-col gap-1 p-2" aria-label="Hall of Fame" data-testid="hall-of-fame">
              <p className="text-[18px] font-bold text-crown">{HALL_OF_FAME_NAME}: no gates, the counter runs on.</p>
              {canStartSeason(state) ? (
                <Button variant="crown" onClick={onStartSeason} disabled={paused} data-testid="start-season">
                  Start season {state.season.number + 1}
                </Button>
              ) : null}
            </section>
          )}
          <CoachLine view={coaches} />
        </div>
      </div>
      <p className="text-[18px] text-muted" data-testid="board-power">
        Hand {formatAmount(view.handPower)} · Army {formatAmount(view.armyDps)}/s
        {view.blitz ? ` · Blitz ${seconds(view.blitz.msLeft)} s` : ""}
      </p>
      {phaseLine ? (
        <p className="text-[18px] text-text" data-testid="board-phase">
          {phaseLine}
        </p>
      ) : null}
    </div>
  );
});
