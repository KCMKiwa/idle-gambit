"use client";

// One open chapter: header (back, name, stars, progress, Rules), the lesson card on the first
// visit, then the trainer of the chapter's kind. The trainer stays mounted while the card is
// reopened, so a half-finished round survives a look at the rules.
import { useState } from "react";
import { PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import type { ChapterId } from "@/lib/curriculumIds";
import { chapterStatus, type GameAction, type GameState } from "@/lib/game";
import type { Rng } from "@/lib/puzzles";
import { CHAPTERS, isDrillChapter } from "@/lib/school";
import { ChapterIntro } from "./ChapterIntro";
import { DrillTrainer } from "./DrillTrainer";
import { EndgameTrainer } from "./EndgameTrainer";
import { LineTrainer } from "./LineTrainer";
import { Stars, isOpeningChapter, kindLabel, starProgress } from "./parts";

export interface ChapterViewProps {
  chapterId: ChapterId;
  state: GameState;
  dispatch: (action: GameAction) => void;
  paused: boolean;
  rng: Rng;
  /** Start on the lesson card (first visit this session, or no progress yet). */
  startOnCard: boolean;
  learned: ReadonlySet<string>;
  onLearned: (key: string) => void;
  onBack: () => void;
}

/** A pixel arrow pointing left (no font glyph needed). */
function BackArrow() {
  return (
    <svg width="18" height="18" viewBox="0 0 6 6" shapeRendering="crispEdges" aria-hidden="true" fill="currentColor">
      <rect x="0" y="2" width="6" height="2" />
      <rect x="1" y="1" width="1" height="4" />
      <rect x="2" y="0" width="1" height="6" />
    </svg>
  );
}

export function ChapterView({ chapterId, state, dispatch, paused, rng, startOnCard, learned, onLearned, onBack }: ChapterViewProps) {
  const [cardOpen, setCardOpen] = useState(startOnCard);
  const [started, setStarted] = useState(!startOnCard);
  const chapter = CHAPTERS[chapterId];
  const status = chapterStatus(state, chapterId);
  const trainerPaused = paused || cardOpen;

  function closeCard() {
    setCardOpen(false);
    setStarted(true);
  }

  let trainer = null;
  if (started) {
    if (isDrillChapter(chapterId)) {
      trainer = <DrillTrainer chapterId={chapterId} state={state} dispatch={dispatch} paused={trainerPaused} rng={rng} />;
    } else if (isOpeningChapter(chapterId)) {
      trainer = (
        <LineTrainer
          openingId={chapterId}
          state={state}
          dispatch={dispatch}
          paused={trainerPaused}
          learned={learned}
          onLearned={onLearned}
        />
      );
    } else {
      trainer = <EndgameTrainer state={state} dispatch={dispatch} paused={trainerPaused} rng={rng} />;
    }
  }

  return (
    <section aria-label={chapter.name} className="flex h-full min-h-0 flex-col gap-2.5" data-testid="chapter-view">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
        <Button size="sm" icon onClick={onBack} aria-label="Back to the chapters" aria-keyshortcuts="Escape" title="Back to the chapters (Esc)">
          <BackArrow />
        </Button>
        <span className="ig-tile h-11 w-11" aria-hidden="true">
          <PieceSprite type={chapter.icon} color="w" scale={2} />
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="ig-heading text-[22px] leading-tight">{chapter.name}</h2>
          <span className="text-[15px] text-info">{kindLabel(chapterId)}</span>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <Stars count={status.stars} />
          <span className="text-[15px] text-muted tabular-nums" data-testid="chapter-view-progress">
            {starProgress(status)}
          </span>
          <Button size="sm" onClick={() => setCardOpen(true)} disabled={cardOpen}>
            Rules
          </Button>
        </div>
      </header>

      {cardOpen ? (
        <ChapterIntro chapterId={chapterId} startLabel={started ? "Back to training" : "Start"} onStart={closeCard} />
      ) : null}
      {trainer ? (
        <div hidden={cardOpen} className={cardOpen ? "hidden" : "flex min-h-0 flex-1 flex-col"} data-testid="trainer">
          {trainer}
        </div>
      ) : null}
    </section>
  );
}
