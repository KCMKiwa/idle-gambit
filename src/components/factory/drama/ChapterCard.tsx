"use client";

// The chapter card (SPEC §16.4 item 9): a curtain in the new league's colours wipes across and
// shows "LEAGUE 3 OF 8", the league's name in 48 px, its crest, "Goal: 1,000 checkmates", the boss
// with his portrait and what is new. It follows the newspaper of a league change (as the content
// of that ceremony, `FactoryCeremonies`) and the intro of a new game (`NewGameChapter`, once: it is
// keyed to the intro finishing within one boot, so loading a save never shows it). It leaves after
// `CHAPTER_MS` or on a click or a key.
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { chapterView, type ChapterView, type FactoryState } from "@/lib/factory";
import { Character, FACTORY_PALETTE, Sprite, leagueCrest } from "@/components/art";
import { prefersReducedMotion } from "@/components/fx";

/** How long the chapter card stays (a click or a key ends it sooner). */
export const CHAPTER_MS = 2200;

/** The card itself: the curtain and the panel. Presentational; the host runs the timer. */
export const ChapterCard = memo(function ChapterCard({ view, still }: { view: ChapterView; still: boolean }) {
  const vars = { "--ch-a": view.felt[0], "--ch-b": view.felt[1], "--ch-accent": view.accent } as CSSProperties;
  return (
    <div className={`ig-dr-chapter ${still ? "ig-dr-still" : ""}`} style={vars} data-testid="chapter-card" data-league={view.league}>
      <span className="ig-dr-chapter-curtain" aria-hidden="true" />
      <span className="ig-dr-chapter-edge" aria-hidden="true" />
      <div className="ig-dr-chapter-panel">
        <span className="ig-dr-chapter-tab font-display">{view.title}</span>
        <div className="ig-dr-chapter-head">
          <span className="ig-dr-chapter-crest">
            <Sprite sprite={leagueCrest(view.league)} palette={FACTORY_PALETTE} scale={5} label={`${view.name} crest`} />
          </span>
          <h2 className="ig-dr-chapter-name font-display">{view.name}</h2>
        </div>
        <p className="ig-dr-chapter-goal">{view.goal}</p>
        <div className="ig-dr-chapter-boss">
          <span className="ig-dr-chapter-portrait">
            <Character character={view.bossId} mood="angry" scale={3} blink={false} />
          </span>
          <span className="ig-dr-chapter-bossline">
            <span className="text-muted">Boss</span>
            <span className="ig-dr-chapter-bossname">{view.bossName}</span>
          </span>
        </div>
        {view.newLine ? <p className="ig-dr-chapter-new">{view.newLine}</p> : null}
      </div>
    </div>
  );
});

/**
 * Whether the intro of a new game has just finished in this boot: `introDone` went from false to
 * true without a boot, load or new game (`epoch`) in between. A save loaded with the intro done
 * never counts. Returns [pending, clear].
 */
export function useIntroFinished(introDone: boolean, epoch: number): [boolean, () => void] {
  const [track, setTrack] = useState({ epoch, introDone, pending: false });
  let current = track;
  if (track.epoch !== epoch || track.introDone !== introDone) {
    const fired = track.epoch === epoch && !track.introDone && introDone;
    current = { epoch, introDone, pending: fired || (track.epoch === epoch && track.pending) };
    setTrack(current);
  }
  const clear = useCallback(() => setTrack((t) => ({ ...t, pending: false })), []);
  return [current.pending, clear];
}

export interface NewGameChapterProps {
  state: FactoryState;
  /** `ScreenEvents.epoch` of the root: +1 per boot, load and new game. */
  epoch: number;
  /** A dialog, the title or the intro is up: the card waits. */
  paused: boolean;
}

/** The Park Bench's chapter card, once after the intro of a new game. */
export const NewGameChapter = memo(function NewGameChapter({ state, epoch, paused }: NewGameChapterProps) {
  const [pending, clear] = useIntroFinished(state.introDone, epoch);
  const view = pending ? chapterView(state.league) : null;
  const showing = view !== null && !paused && state.ceremonies.length === 0;
  const live = useRef(clear);
  useEffect(() => {
    live.current = clear;
  });
  useEffect(() => {
    if (!showing) return;
    const done = () => live.current();
    const timer = setTimeout(done, CHAPTER_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      e.preventDefault();
      e.stopPropagation();
      done();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [showing]);
  if (!showing || !view) return null;
  const still = state.settings.reducedMotion || prefersReducedMotion();
  return (
    <div
      className={`ig-cer ig-dr-chapter-host ${still ? "ig-cer-still" : ""}`}
      role="status"
      aria-live="polite"
      aria-label={`${view.title}: ${view.name}. Click or press any key to continue`}
      data-testid="new-game-chapter"
      onClick={clear}
    >
      <ChapterCard view={view} still={still} />
    </div>
  );
});
