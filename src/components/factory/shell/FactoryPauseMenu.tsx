"use client";

// The Esc menu of version 3 (adapted from the version 2 `PauseMenu`, whose text and "How to play"
// belong to version 2). The game clock stands still while it is open (see `FactoryGame`).
import { useEffect, useRef } from "react";
import { Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface FactoryPauseMenuProps {
  onResume: () => void;
  onSettings: () => void;
  onCredits: () => void;
  onBackToTitle: () => void;
  /** Null in a browser (no "Quit to desktop"). */
  onQuit: (() => void) | null;
}

export function FactoryPauseMenu({ onResume, onSettings, onCredits, onBackToTitle, onQuit }: FactoryPauseMenuProps) {
  const resumeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    resumeRef.current?.focus();
  }, []);
  return (
    <Modal title="Menu" size="sm" onClose={onResume} icon={<Icon name="hourglass" scale={3} />}>
      <p className="mb-4 text-center text-[20px] text-muted">Paused. The factory waits for you.</p>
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
