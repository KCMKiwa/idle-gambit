"use client";

import { formatNumber } from "@/lib/game";
import { Icon, PieceSprite } from "@/components/art";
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

/** Confirmation before a Promotion, in crown purple. */
export function PromoteModal({ crownsGain, onConfirm, onClose }: PromoteModalProps) {
  return (
    <Modal
      title="Promote?"
      tone="crown"
      onClose={onClose}
      icon={<Icon name="crown" scale={3} />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="crown" size="lg" onClick={onConfirm}>
            <Icon name="crown" scale={2} />
            Promote for {formatNumber(crownsGain)} Crown{crownsGain === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <div className="ig-card flex items-center gap-4 bg-crown-dark! p-3">
        <div aria-hidden="true" className="flex shrink-0 items-end gap-2">
          <PieceSprite type="p" color="w" scale={3} />
          <span className="mb-5 h-0 w-0 border-y-[8px] border-l-[10px] border-y-transparent border-l-text" />
          <span className="relative">
            <span className="absolute -top-5 left-1/2 -translate-x-1/2">
              <Icon name="crown" scale={2} />
            </span>
            <PieceSprite type="q" color="w" scale={3} />
          </span>
        </div>
        <p className="text-[17px] leading-snug text-text">
          Your pawn reaches the last rank: the academy starts a new run with{" "}
          <span className="font-bold text-brass">+{formatNumber(crownsGain)} Crowns</span>.
        </p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="ig-inset px-3 py-2">
          <h3 className="flex items-center gap-2 text-[17px] font-bold text-bad">
            <Icon name="cross" scale={1} />
            Resets
          </h3>
          <ul className="mt-1 space-y-1 text-[15px] text-text">
            {RESETS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="ig-inset px-3 py-2">
          <h3 className="flex items-center gap-2 text-[17px] font-bold text-good">
            <Icon name="check" scale={1} />
            Stays
          </h3>
          <ul className="mt-1 space-y-1 text-[15px] text-text">
            {STAYS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
