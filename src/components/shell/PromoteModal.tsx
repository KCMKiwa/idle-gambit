"use client";

import { formatNumber } from "@/lib/game";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface PromoteModalProps {
  crownsGain: number;
  onConfirm: () => void;
  onClose: () => void;
}

const RESETS = ["Insight and this run's Elo", "All students", "Insight upgrades and coaches", "Titles won this run"];
const STAYS = [
  "Mastery of every lesson",
  "Unlocked lessons",
  "Crowns and Crown upgrades",
  "Achievements, records and settings",
];

/** Confirmation before a Promotion. */
export function PromoteModal({ crownsGain, onConfirm, onClose }: PromoteModalProps) {
  return (
    <Modal
      title="Promote?"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            Promote for {formatNumber(crownsGain)} Crown{crownsGain === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">
        Your pawn reaches the last rank: the academy starts a new run with{" "}
        <span className="text-brass">+{formatNumber(crownsGain)} Crowns</span>.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="text-[11px] font-medium tracking-wider text-bad uppercase">Resets</h3>
          <ul className="mt-2 space-y-1 text-sm text-text">
            {RESETS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-[11px] font-medium tracking-wider text-good uppercase">Stays</h3>
          <ul className="mt-2 space-y-1 text-sm text-text">
            {STAYS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
