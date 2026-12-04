"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/art";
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
    <Modal title="Menu" size="sm" onClose={onResume} icon={<Icon name="hourglass" scale={3} />}>
      <p className="mb-4 text-center text-[17px] text-muted">Paused. Your students keep studying.</p>
      <div className="flex flex-col gap-3 px-6 pb-2">
        <Button ref={resumeRef} variant="primary" size="lg" onClick={onResume}>
          Resume
        </Button>
        <Button onClick={onSettings}>
          <Icon name="cog" scale={2} />
          Settings
        </Button>
        <Button onClick={onCredits}>
          <Icon name="star" scale={2} />
          Credits
        </Button>
        <Button variant="wood" onClick={onBackToTitle}>
          Back to title
        </Button>
        {onQuit ? (
          <Button variant="danger" onClick={onQuit}>
            Quit to desktop
          </Button>
        ) : null}
      </div>
    </Modal>
  );
}
