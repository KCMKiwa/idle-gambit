"use client";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import type { LessonId } from "@/lib/lessonIds";
import { LESSONS as LESSON_CONTENT } from "@/lib/puzzles";
import { Board } from "./Board";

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
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Start training
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-text">{lesson.summary}</p>
        <div className="mx-auto w-full max-w-60">
          <Board
            position={lesson.demo.position}
            highlights={lesson.demo.highlights}
            label={`Diagram: ${lesson.name}`}
          />
        </div>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-text marker:text-brass">
          {lesson.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <p className="rounded-r-[8px] border-l-2 border-brass bg-raised px-3 py-2 text-sm text-text">
          <span className="font-semibold text-brass">Tip: </span>
          {lesson.tip}
        </p>
      </div>
    </Modal>
  );
}
