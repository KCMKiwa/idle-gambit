"use client";

// The four pages of the intro (SPEC §12.5, §12.6): the goal with the Elo ladder, the loop, the
// mission and the guided first checkmate. Pure views: `IntroOverlay` owns the state.
import { Fragment, type ReactNode, type RefObject } from "react";
import { Character, Icon, PieceSprite, type Mood } from "@/components/art";
import { Board, type BoardRing, type BoardWobble } from "@/components/training/Board";
import type { BoardMotion } from "@/components/training/motion";
import type { Position } from "@/lib/chess";
import { ELO_BASE, MISSION_TARGET, RIVALS, formatNumber } from "@/lib/game";

export const INTRO_PAGES = ["welcome", "loop", "mission", "mate"] as const;
export type IntroPage = (typeof INTRO_PAGES)[number];

export const PAGE_TITLES: Record<IntroPage, string> = {
  welcome: "Welcome to the academy",
  loop: "How it works",
  mission: "Your mission",
  mate: "Your first checkmate",
};

/** The nudge after a wrong move on the mate board. */
export const MATE_NUDGE = "Slide the rook all the way up.";

/** The coach's mood on each page (the mate page turns happy after the mate, sad on a nudge). */
export function pageMood(page: IntroPage, mated: boolean, nudged: boolean): Mood {
  if (page === "mate") return mated ? "happy" : nudged ? "sad" : "idle";
  return page === "mission" ? "angry" : page === "welcome" ? "happy" : "idle";
}

function Lines({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 text-[17px] leading-normal text-text">{children}</div>;
}

/** A small arrow between two tiles (pure CSS, the pixel font has no arrows). */
function Arrow() {
  return <span className="ig-intro-arrow" aria-hidden="true" />;
}

// ---------------------------------------------------------------- 1 welcome

/** Bar heights of the ladder: the player's step, and how much the eight rival steps climb. */
const RUNG_MIN_PX = 8;
const RUNG_RISE_PX = 64;

/** The Elo ladder: the player at 400, then the eight rivals up to the Club Champion at 1000. */
function EloLadder() {
  const top = RIVALS[RIVALS.length - 1].elo;
  const steps = RIVALS.length;
  return (
    <div
      className="ig-inset ig-intro-ladder"
      role="img"
      aria-label={`Elo ladder: you at ${ELO_BASE}, eight rivals up to the ${RIVALS[RIVALS.length - 1].name} at ${top}`}
    >
      <div className="ig-intro-rung">
        <span className="ig-intro-rung-art">
          <PieceSprite type="p" color="w" scale={2} />
        </span>
        <span className="ig-intro-rung-bar ig-intro-rung-you" style={{ height: RUNG_MIN_PX }} />
        <span className="ig-intro-rung-elo text-brass">{ELO_BASE}</span>
      </div>
      {RIVALS.map((r, i) => {
        const last = i === steps - 1;
        return (
          <div key={r.id} className="ig-intro-rung" title={`${r.name}, ${r.elo}`}>
            <span className="ig-intro-rung-art">
              {last ? <Icon name="crown" scale={2} className="ig-intro-rung-crown" /> : null}
              <Character character={r.id} scale={1} blink={false} />
            </span>
            <span
              className={`ig-intro-rung-bar ${last ? "ig-intro-rung-top" : ""}`}
              style={{ height: Math.round(RUNG_MIN_PX + ((i + 1) / steps) * RUNG_RISE_PX) }}
            />
            <span className={`ig-intro-rung-elo ${last ? "text-brass" : "text-muted"}`}>{r.elo}</span>
          </div>
        );
      })}
    </div>
  );
}

export function WelcomePage() {
  const champion = RIVALS[RIVALS.length - 1];
  return (
    <Lines>
      <p className="text-[20px] font-semibold text-brass">You are about to learn chess for real.</p>
      <p>
        You start as a beginner with {ELO_BASE} Elo. Climb to {champion.elo} and beat {champion.name} in a real game.
      </p>
      <EloLadder />
      <p className="text-muted">Eight rivals stand on the way. Each one tests what you have learned.</p>
    </Lines>
  );
}

// ---------------------------------------------------------------- 2 the loop

interface Tile {
  art: ReactNode;
  text: string;
}

function TileRow({ tiles, label }: { tiles: readonly Tile[]; label: string }) {
  return (
    <ol className="ig-intro-tiles" aria-label={label}>
      {tiles.map((t, i) => (
        <Fragment key={t.text}>
          {i > 0 ? <Arrow /> : null}
          <li className="ig-intro-tile">
            <span className="ig-intro-tile-art" aria-hidden="true">
              {t.art}
            </span>
            <span>{t.text}</span>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

const LOOP_TILES: readonly Tile[] = [
  { art: <PieceSprite type="p" color="w" scale={3} />, text: "Solve an exercise" },
  { art: <Icon name="insight" scale={3} />, text: "Earn Insight" },
  { art: <Character character="student" scale={2} blink={false} />, text: "Hire students who solve for you" },
  { art: <Character character={RIVALS[0].id} scale={2} blink={false} />, text: "Your Elo rises, a rival tests you" },
];

export function LoopPage() {
  return (
    <Lines>
      <p>Every exercise you solve teaches you a little more chess.</p>
      <TileRow tiles={LOOP_TILES} label="The loop" />
      <p className="font-semibold text-brass">First you do everything by hand. Later your academy does it for you.</p>
    </Lines>
  );
}

// ---------------------------------------------------------------- 3 the mission

const MISSION_TILES: readonly Tile[] = [
  { art: <PieceSprite type="r" color="w" scale={3} />, text: "By hand" },
  { art: <Character character="student" scale={2} blink={false} />, text: "Your students" },
  { art: <Character character="coach" scale={2} blink={false} />, text: "Your coaches" },
];

export function MissionPage({ checkmates }: { checkmates: number }) {
  return (
    <Lines>
      <p className="text-[20px] font-semibold text-brass">Deliver {formatNumber(MISSION_TARGET)} checkmates.</p>
      <p>First you checkmate by hand. Later your students and coaches checkmate for you.</p>
      <TileRow tiles={MISSION_TILES} label="Who checkmates" />
      <p className="ig-inset flex items-center gap-2 px-3 py-2">
        <Icon name="crown" scale={2} />
        <span>
          <span className="font-semibold text-brass">Checkmate: </span>
          the king is attacked and has no way out.
        </span>
      </p>
      <p className="text-muted tabular-nums" data-testid="intro-mission-count">
        Checkmates so far: {formatNumber(Math.floor(checkmates))} / {formatNumber(MISSION_TARGET)}
      </p>
    </Lines>
  );
}

// ---------------------------------------------------------------- 4 the first checkmate

export interface MateBoardView {
  position: Position;
  selected: number | null;
  pulse: number | null;
  dots: readonly number[];
  ring: BoardRing | null;
  lastMove: { from: number; to: number } | null;
  motion: BoardMotion | null;
  wobble: BoardWobble | null;
  shake: number;
}

export interface MatePageProps {
  view: MateBoardView;
  mated: boolean;
  nudged: boolean;
  boardRef: RefObject<HTMLDivElement | null>;
  onSquare: (sq: number) => void;
}

export function MatePage({ view, mated, nudged, boardRef, onSquare }: MatePageProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div ref={boardRef} className="ig-intro-board" data-testid="intro-board">
        <Board
          position={view.position}
          selected={view.selected}
          pulse={view.pulse}
          dots={view.dots}
          ring={view.ring}
          lastMove={view.lastMove}
          motion={view.motion}
          wobble={view.wobble}
          shake={view.shake}
          setKey="intro-mate"
          onSquareClick={onSquare}
          label="First checkmate board"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 text-[17px] leading-normal text-text" aria-live="polite">
        {mated ? (
          <>
            <p className="ig-heading text-[26px]">CHECKMATE!</p>
            <p className="text-[20px] font-semibold text-brass tabular-nums" data-testid="intro-mate-count">
              Checkmate 1 of {formatNumber(MISSION_TARGET)}
            </p>
            <p>The king is attacked and has no way out. Your mission has begun.</p>
          </>
        ) : (
          <>
            <p>White to move. The black king is trapped behind its own pawns.</p>
            <p className="font-semibold text-brass">Click the rook, then slide it all the way up.</p>
            <p
              className={`min-h-[1.5em] font-semibold text-bad ${nudged ? "" : "invisible"}`}
              data-testid="intro-nudge"
            >
              {nudged ? MATE_NUDGE : " "}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
