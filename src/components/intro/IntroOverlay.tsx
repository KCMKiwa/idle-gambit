"use client";

// The intro on the first start (SPEC §12.5): three pages with the coach, then the guided first
// checkmate (SPEC §12.6). Also opened from "How to play": then the intro is already seen and the
// checkmate already counted, and nothing is dispatched again.
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { Character } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";
import { useBeats } from "@/components/training/beats";
import { describeMove } from "@/components/training/motion";
import { showMove } from "@/components/training/moveShow";
import { Button } from "@/components/ui/Button";
import { missionStatus, type GameAction, type GameState } from "@/lib/game";
import { playSfx } from "@/lib/sfx";
import { INTRO_MATE_MOVE, INTRO_MATE_PIECE, INTRO_MATE_POSITION } from "./introMate";
import {
  INTRO_PAGES,
  LoopPage,
  MatePage,
  MissionPage,
  PAGE_TITLES,
  WelcomePage,
  pageMood,
  type MateBoardView,
} from "./IntroPages";

export interface IntroOverlayProps {
  state: GameState;
  /** The overlay dispatches `introSeen` (finished or skipped) and `introCheckmate` itself. */
  dispatch: (action: GameAction) => void;
  /** Called when the intro is finished or skipped. */
  onClose: () => void;
}

const NO_DOTS: readonly number[] = [];
const MATE_DOTS: readonly number[] = [INTRO_MATE_MOVE.to];
const LAST_PAGE = INTRO_PAGES.length - 1;

interface MateState {
  selected: number | null;
  mated: boolean;
  nudged: boolean;
  /** The square of the last wrong click (red ring) and a counter that wobbles the rook again. */
  bad: number | null;
  wobbles: number;
}

const MATE_START: MateState = { selected: null, mated: false, nudged: false, bad: null, wobbles: 0 };

/** The move event of the mate (for the board animation and the effects); fixed, so computed once. */
const MATE_EVENT = describeMove(INTRO_MATE_POSITION, INTRO_MATE_MOVE);

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function IntroOverlay({ state, dispatch, onClose }: IntroOverlayProps) {
  const fx = useFx();
  const beats = useBeats();
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  /** Dispatched once per opening, whatever the reducer would do with repeats. */
  const sent = useRef({ seen: false, mate: false, closed: false });
  const [page, setPage] = useState(0);
  const [mate, setMate] = useState<MateState>(MATE_START);

  const pageId = INTRO_PAGES[page];
  const canNext = page < LAST_PAGE || mate.mated;
  const checkmates = missionStatus(state).checkmates;

  function close() {
    if (sent.current.closed) return;
    sent.current.closed = true;
    if (!state.tutorial.introSeen && !sent.current.seen) {
      sent.current.seen = true;
      dispatch({ type: "introSeen" });
    }
    fx.clearStamps();
    onClose();
  }

  function next() {
    if (page < LAST_PAGE) {
      playSfx("click", state.settings);
      setPage(page + 1);
    } else if (mate.mated) {
      close();
    }
  }

  function back() {
    if (page > 0) {
      playSfx("click", state.settings);
      setPage(page - 1);
    }
  }

  function onSquare(sq: number) {
    if (mate.mated) return;
    if (sq === INTRO_MATE_PIECE) {
      setMate((m) => ({ ...m, selected: m.selected === sq ? null : sq, bad: null }));
      return;
    }
    if (mate.selected === INTRO_MATE_PIECE && sq === INTRO_MATE_MOVE.to) {
      deliverMate();
      return;
    }
    // Anything else snaps back: the rook shakes its head and the coach nudges.
    playSfx("wrong", state.settings);
    setMate((m) => ({ ...m, nudged: true, bad: m.selected !== null ? sq : null, wobbles: m.wobbles + 1 }));
  }

  function deliverMate() {
    setMate((m) => ({ ...m, selected: null, mated: true, nudged: false, bad: null }));
    if (!state.tutorial.introCheckmate && !sent.current.mate) {
      sent.current.mate = true;
      dispatch({ type: "introCheckmate" });
    }
    if (MATE_EVENT) {
      const reduced = state.settings.reducedMotion || prefersReducedMotion();
      showMove({ fx, beats, root: boardRef.current, event: MATE_EVENT, settings: state.settings, reduced });
    }
  }

  const view = useMemo<MateBoardView>(() => {
    if (mate.mated) {
      return {
        position: MATE_EVENT ? MATE_EVENT.after : INTRO_MATE_POSITION,
        selected: null,
        pulse: null,
        dots: NO_DOTS,
        ring: { square: INTRO_MATE_MOVE.to, tone: "good" },
        lastMove: { from: INTRO_MATE_MOVE.from, to: INTRO_MATE_MOVE.to },
        motion: MATE_EVENT ? { id: 1, event: MATE_EVENT } : null,
        wobble: null,
        shake: 0,
      };
    }
    const selected = mate.selected;
    return {
      position: INTRO_MATE_POSITION,
      selected,
      // The rook pulses until it is picked up; then its target square is marked.
      pulse: selected === null ? INTRO_MATE_PIECE : null,
      dots: selected === INTRO_MATE_PIECE ? MATE_DOTS : NO_DOTS,
      ring: mate.bad !== null ? { square: mate.bad, tone: "bad" } : null,
      lastMove: null,
      motion: null,
      wobble: mate.wobbles > 0 ? { square: INTRO_MATE_PIECE, n: mate.wobbles } : null,
      shake: 0,
    };
  }, [mate]);

  // Focus moves into the overlay and comes back to where it was when the overlay closes.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    rootRef.current?.focus();
    return () => before?.focus?.();
  }, []);

  // Keyboard: Left / Right or Enter turn the pages, Esc skips, Tab stays inside. Listened to in
  // the capture phase so the game's own shortcuts (Esc = pause) do not fire under the overlay.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const root = rootRef.current;
    if (!root || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    const onBoard = !!target?.closest(".ig-board");
    const onButton = !!target?.closest("button, a");
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowRight" && !onBoard) {
      e.preventDefault();
      e.stopPropagation();
      if (canNext) next();
    } else if (e.key === "ArrowLeft" && !onBoard) {
      e.preventDefault();
      e.stopPropagation();
      back();
    } else if (e.key === "Enter" && !onButton && !e.repeat) {
      e.preventDefault();
      e.stopPropagation();
      if (canNext) next();
    } else if (e.key === "Tab") {
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest("[inert]"));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const inside = target !== null && root.contains(target);
      if (!inside || (e.shiftKey && (target === first || target === root))) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (!e.shiftKey && target === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  const mood = pageMood(pageId, mate.mated, mate.nudged);

  return (
    <div
      className="ig-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      data-testid="intro-overlay"
    >
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="ig-panel ig-pop ig-intro flex max-h-[calc(100dvh-2rem)] w-full max-w-[980px] flex-col overflow-hidden outline-none"
      >
        <header className="flex shrink-0 items-center justify-between gap-4 border-b-[3px] border-ink bg-raised py-3 pr-3 pl-5 shadow-[inset_0_3px_0_rgb(255_255_255/0.1)]">
          <h2 id={titleId} className="ig-heading min-w-0 text-[26px] leading-tight">
            {PAGE_TITLES[pageId]}
          </h2>
          <Button size="sm" variant="ghost" onClick={close} title="Skip the intro (Esc)" aria-keyshortcuts="Escape">
            Skip
          </Button>
        </header>

        {/* One height for every page (when the window allows), so the buttons stay put. */}
        <div className="flex min-h-0 flex-1 gap-6 overflow-y-auto px-6 py-5 sm:min-h-[min(370px,calc(100dvh-12rem))]">
          <div className="ig-intro-coach hidden shrink-0 sm:block" aria-hidden="true">
            <span key={`${pageId}-${mood}`} className="ig-intro-coach-art">
              <Character character="coach" mood={mood} scale={6} />
            </span>
          </div>
          <div className="min-w-0 flex-1" data-testid={`intro-page-${pageId}`}>
            {pageId === "welcome" ? (
              <WelcomePage />
            ) : pageId === "loop" ? (
              <LoopPage />
            ) : pageId === "mission" ? (
              <MissionPage checkmates={checkmates} />
            ) : (
              <MatePage view={view} mated={mate.mated} nudged={mate.nudged} boardRef={boardRef} onSquare={onSquare} />
            )}
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t-[3px] border-ink bg-bg/60 px-5 pt-3 pb-4">
          <Button onClick={back} disabled={page === 0} aria-keyshortcuts="ArrowLeft">
            Back
          </Button>
          <div className="flex items-center gap-2">
            <span className="sr-only">
              Page {page + 1} of {INTRO_PAGES.length}
            </span>
            {INTRO_PAGES.map((p, i) => (
              <span key={p} aria-hidden="true" className="ig-intro-dot" data-on={i === page ? "" : undefined} />
            ))}
          </div>
          <Button
            variant="primary"
            onClick={next}
            disabled={!canNext}
            aria-keyshortcuts="ArrowRight Enter"
            title={canNext ? undefined : "Checkmate first, or skip"}
          >
            {page === LAST_PAGE && mate.mated ? "Start playing" : "Next"}
          </Button>
        </footer>
      </div>
    </div>
  );
}
