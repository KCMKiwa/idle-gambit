"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface PauseMenuProps {
  onResume: () => void;
  onSettings: () => void;
  onCredits: () => void;
  onBackToTitle: () => void;
  /** Null in a browser (no "Quit to desktop"). */
  onQuit: (() => void) | null;
}

/** The `Esc` menu over the game. Esc or Resume closes it; it pauses training like any modal. */
export function PauseMenu({ onResume, onSettings, onCredits, onBackToTitle, onQuit }: PauseMenuProps) {
  const resumeRef = useRef<HTMLButtonElement>(null);
  // Opened from the keyboard: start on Resume (Modal keeps focus that is already inside it).
  useEffect(() => {
    resumeRef.current?.focus();
  }, []);

  return (
    <Modal title="Menu" size="sm" onClose={onResume}>
      <div className="flex flex-col gap-2">
        <Button ref={resumeRef} variant="primary" onClick={onResume}>
          Resume
        </Button>
        <Button onClick={onSettings}>Settings</Button>
        <Button onClick={onCredits}>Credits</Button>
        <Button onClick={onBackToTitle}>Back to title</Button>
        {onQuit ? <Button onClick={onQuit}>Quit to desktop</Button> : null}
      </div>
    </Modal>
  );
}
