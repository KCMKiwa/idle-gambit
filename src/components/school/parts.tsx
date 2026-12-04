"use client";

// Small pieces shared by the Master Class views: stars, labels, the coach with its speech bubble,
// the reward effects.
import { Fragment, memo } from "react";
import { Character, Icon } from "@/components/art";
import type { FxApi } from "@/components/fx";
import type { Beats } from "@/components/training/beats";
import { boardEdgePoint, squarePoint } from "@/components/training/Board";
import { INSIGHT_TARGET } from "@/components/training/TrainingPanel";
import type { ChapterId } from "@/lib/curriculumIds";
import { formatNumber, type ChapterStatus } from "@/lib/game";
import { OPENINGS, OPENING_IDS, isDrillChapter, type OpeningId } from "@/lib/school";
import { playSfx, type SfxSettings } from "@/lib/sfx";

export type Tone = "good" | "bad" | "info";

export interface FeedbackTag {
  text: string;
  tone: "brass" | "good" | "bad" | "info";
}

/** What the coach says under the board. */
export interface Feedback {
  tone: Tone;
  text: string;
  tags?: readonly FeedbackTag[];
}

const TAG_CLASSES: Record<FeedbackTag["tone"], string> = {
  brass: "bg-brass text-on-brass",
  good: "bg-good text-[#0b2a10]",
  bad: "bg-bad text-[#2c0709]",
  info: "bg-info text-[#06213a]",
};

const TEXT_TONE: Record<Tone, string> = { good: "text-good", bad: "text-bad", info: "text-text" };

/** Three stars, the first `count` lit. */
export const Stars = memo(function Stars({ count, scale = 2 }: { count: number; scale?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${count} of 3 stars`} data-testid="stars">
      {[0, 1, 2].map((i) => (
        <Icon
          key={i}
          name="star"
          scale={scale}
          className={i < count ? "" : "opacity-30 ig-grey"}
          style={{ display: "block" }}
        />
      ))}
    </span>
  );
});

/** Progress to the next star ("3 / 5"), or "3 stars" when all are won. */
export function starProgress(status: Pick<ChapterStatus, "progress" | "nextStarAt">): string {
  if (status.nextStarAt === null) return "3 stars";
  return `${formatNumber(status.progress)} / ${formatNumber(status.nextStarAt)}`;
}

/** True for the three line-trainer chapters. */
export function isOpeningChapter(id: ChapterId): id is OpeningId {
  return (OPENING_IDS as readonly string[]).includes(id);
}

/** How a chapter is trained, for the list. */
export function kindLabel(id: ChapterId): string {
  if (isDrillChapter(id)) return "Drills";
  if (!isOpeningChapter(id)) return "Endgames";
  return `Opening lines · you play ${OPENINGS[id].playerColor === "w" ? "White" : "Black"}`;
}

export interface CoachProps {
  feedback: Feedback | null;
  /** Shown when there is no feedback. */
  tip: string;
  /** Changes with every new answer: the coach hops or shakes again. */
  beat: string | number;
  /** A busy info column: the coach character only shows on wide screens. */
  compact?: boolean;
}

/** The coach character and the speech bubble with the last message (or the chapter's tip). */
export const Coach = memo(function Coach({ feedback, tip, beat, compact = false }: CoachProps) {
  const mood = feedback ? (feedback.tone === "good" ? "happy" : feedback.tone === "bad" ? "sad" : "idle") : "idle";
  const anim = feedback?.tone === "good" ? "ig-tr-coach-yes" : feedback?.tone === "bad" ? "ig-tr-coach-no" : "";
  return (
    <div className="flex flex-col gap-3">
      <span className={`self-end ${compact ? "hidden min-[1440px]:block" : "block"}`} aria-hidden="true">
        <span key={`${beat}-${feedback?.tone ?? "idle"}`} className={`ig-tr-anim ig-tr-coach ${anim}`}>
          <Character character="coach" mood={mood} scale={2} />
        </span>
      </span>
      <div className="ig-tr-bubble">
        <p aria-live="polite" className={`ig-tr-feedback ${feedback ? TEXT_TONE[feedback.tone] : ""}`} data-testid="school-feedback">
          {feedback?.tags?.map((tag) => (
            <Fragment key={tag.text}>
              <span className={`ig-tr-tag ${TAG_CLASSES[tag.tone]}`} data-testid="feedback-tag">
                {tag.text}
              </span>{" "}
            </Fragment>
          ))}
          {feedback?.text ?? ""}
        </p>
        {feedback ? null : (
          <p className="ig-tr-tip">
            <span className="font-semibold text-brass">Tip: </span>
            {tip}
          </p>
        )}
      </div>
    </div>
  );
});

export interface PayoutOptions {
  fx: FxApi;
  beats: Beats;
  /** An element that contains the board. */
  root: Element | null;
  /** Where the coins start. */
  square: number;
  amount: number;
  coins: number;
  settings: SfxSettings;
  /** When the coins leave (ms from now). */
  at: number;
  /** Semitone of the first coin sound. */
  pitch?: number;
}

/** Coins fly from a square to the Insight counter with a floating "+N". Kept when the beats are skipped. */
export function payout({ fx, beats, root, square, amount, coins, settings, at, pitch = 0 }: PayoutOptions): void {
  beats.at(
    at,
    () => {
      const from = squarePoint(root, square);
      if (!from) return;
      fx.floatText(from, `+${formatNumber(amount)}`, "brass");
      fx.coins(from, INSIGHT_TARGET, coins, { onLand: (i) => playSfx("coin", settings, { step: pitch + i }) });
    },
    true,
  );
}

/** A clean round: sound, stamp on the board's rim, confetti and the round's coins. */
export function celebrateRound(opts: Omit<PayoutOptions, "coins" | "pitch"> & { reduced: boolean; text: string }): void {
  const { fx, beats, root, settings, at, reduced, text } = opts;
  beats.at(
    at,
    () => {
      playSfx("ceremony", settings);
      const rim = boardEdgePoint(root, "top", 0.5);
      if (rim && !reduced) fx.stamp(rim, text, "brass");
      const centre = squarePoint(root, 27);
      if (centre) fx.burst(centre, "confetti");
    },
    true,
  );
  payout({ ...opts, coins: 10, at: at + 120 });
}
