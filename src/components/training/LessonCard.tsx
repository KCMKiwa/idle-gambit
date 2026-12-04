"use client";

import { Icon, PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { TUTORIAL_ANCHOR } from "@/components/intro/anchors";
import type { LessonId } from "@/lib/lessonIds";
import { LESSONS as LESSON_CONTENT } from "@/lib/puzzles";
import { Board } from "./Board";
import { lessonPieceType } from "./exercise";

export interface LessonCardProps {
  lessonId: LessonId;
  /** Called by "Start training", the close button, Esc and a backdrop click. */
  onClose: () => void;
}

/** Lesson intro / notes: summary, demo diagram, rules and a tip. */
export function LessonCard({ lessonId, onClose }: LessonCardProps) {
  const lesson = LESSON_CONTENT[lessonId];
  return (
    <Modal
      title={lesson.name}
      icon={<PieceSprite type={lessonPieceType(lessonId)} color="w" scale={2} />}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose} data-tutorial={TUTORIAL_ANCHOR.lessonStart}>
          Start training
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-text">{lesson.summary}</p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="mx-auto w-full max-w-[260px] shrink-0 sm:mx-0 sm:w-[260px]">
            <Board
              position={lesson.demo.position}
              highlights={lesson.demo.highlights}
              label={`Diagram: ${lesson.name}`}
            />
          </div>
          <ul className="flex min-w-0 flex-1 flex-col gap-2 text-text">
            {lesson.rules.map((rule) => (
              <li key={rule} className="flex items-start gap-2">
                <Icon name="check" scale={2} className="mt-0.5" />
                <span className="min-w-0">{rule}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="ig-inset flex items-start gap-2 px-3 py-2 text-text">
          <Icon name="insight" scale={2} className="mt-0.5" />
          <span className="min-w-0">
            <span className="font-semibold text-brass">Tip: </span>
            {lesson.tip}
          </span>
        </p>
      </div>
    </Modal>
  );
}
