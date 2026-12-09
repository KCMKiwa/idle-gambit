"use client";

// Records as a dialog (SPEC §15.9): the Trophies chip of the top bar opens it. The content is the
// Records panel (`RecordsTab`: the league ladder, seasons, statistics, achievements); the game
// pauses while it is open, like every dialog.
import type { FactoryState } from "@/lib/factory";
import { Icon } from "@/components/art";
import { Modal } from "@/components/ui/Modal";
import { RecordsTab } from "./RecordsTab";

export interface RecordsModalProps {
  state: FactoryState;
  onClose: () => void;
}

export function RecordsModal({ state, onClose }: RecordsModalProps) {
  return (
    <Modal title="Records" size="lg" tone="plain" onClose={onClose} icon={<Icon name="trophy" scale={3} />}>
      <div data-testid="records-modal">
        <RecordsTab state={state} />
      </div>
    </Modal>
  );
}
