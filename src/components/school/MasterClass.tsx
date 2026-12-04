"use client";

// Master Class (SPEC §12.3, §12.7): the centre stage in "Master Class" mode. The chapter list,
// and one open chapter with its lesson card and trainer. Session memory (chapters seen, lines
// learned) lives here; the economy lives in the reducer.
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { isTypingTarget } from "@/components/training/exercise";
import { CHAPTER_IDS, type ChapterId } from "@/lib/curriculumIds";
import { chapterStatus, type GameAction, type GameState } from "@/lib/game";
import { mulberry32, type Rng } from "@/lib/puzzles";
import { ChapterList } from "./ChapterList";
import { ChapterView } from "./ChapterView";

export interface MasterClassProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** True while a modal or another overlay is open: no keyboard shortcuts, no timers that pay out. */
  paused: boolean;
  /** RNG seed for drills and endgames (tests). Default: the clock, read once after mount. */
  seed?: number;
}

const NO_KEYS: ReadonlySet<string> = new Set();

export function MasterClass({ state, dispatch, paused, seed }: MasterClassProps) {
  const [open, setOpen] = useState<{ id: ChapterId; card: boolean } | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<ChapterId>>(() => new Set());
  const [learned, setLearned] = useState<ReadonlySet<string>>(NO_KEYS);
  const [rng, setRng] = useState<Rng | null>(null);

  const statusKey = CHAPTER_IDS.map((id) => {
    const s = chapterStatus(state, id);
    return `${s.unlocked ? 1 : 0}:${s.progress}:${s.requirement}`;
  }).join("|");
  // Recomputed only when a chapter's lock or progress changes (not on every game tick).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- statusKey stands for the chapter part of the state
  const statuses = useMemo(() => CHAPTER_IDS.map((id) => chapterStatus(state, id)), [statusKey]);

  function openChapter(id: ChapterId) {
    const status = chapterStatus(state, id);
    if (!status.unlocked) return;
    // The clock is read once, on the first chapter opened (never during render).
    // The RNG is a function: stored through an updater so React does not call it.
    if (!rng) {
      const made = mulberry32(seed ?? Date.now());
      setRng(() => made);
    }
    setOpen({ id, card: !seen.has(id) || status.progress === 0 });
    setSeen((s) => new Set(s).add(id));
  }

  function back() {
    setOpen(null);
  }

  function markLearned(key: string) {
    setLearned((s) => (s.has(key) ? s : new Set(s).add(key)));
  }

  // Esc: back to the chapter list. Captured before the game's own Esc (pause menu), which then
  // sees `defaultPrevented`; on the list Esc is left to the game.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open || e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
    if (document.querySelector('[aria-modal="true"]')) return;
    e.preventDefault();
    back();
  });
  useEffect(() => {
    if (paused) return;
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, [paused]);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="master-class">
      {open && rng ? (
        <ChapterView
          key={open.id}
          chapterId={open.id}
          state={state}
          dispatch={dispatch}
          paused={paused}
          rng={rng}
          startOnCard={open.card}
          learned={learned}
          onLearned={markLearned}
          onBack={back}
        />
      ) : (
        <ChapterList statuses={statuses} onOpen={openChapter} />
      )}
    </div>
  );
}
