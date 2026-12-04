"use client";

import { formatDuration, formatNumber, type Stats } from "@/lib/game";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { glyph } from "@/components/ui/glyph";

export interface VictoryModalProps {
  stats: Stats;
  onClose: () => void;
}

/** Shown once, the first time the World Champion is beaten. */
export function VictoryModal({ stats, onClose }: VictoryModalProps) {
  return (
    <Modal
      title="World Champion"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Keep playing
        </Button>
      }
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <span aria-hidden="true" className="font-chess text-6xl leading-none text-brass">
          {glyph("♚")}
        </span>
        <p className="font-serif text-2xl text-text">You defeated the World Champion.</p>
        <p className="max-w-md text-sm text-muted">
          From your first pawn move to the highest title in chess: your academy taught you every piece, every tactic
          and every special move. The board is yours. The academy keeps running as long as you like.
        </p>
        <dl className="mt-2 grid w-full max-w-sm grid-cols-3 gap-2">
          {[
            ["Time played", formatDuration(stats.timePlayedMs)],
            ["Exercises solved", formatNumber(stats.manualSolves)],
            ["Promotions", formatNumber(stats.promotions)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-[8px] border border-line bg-raised px-2 py-2">
              <dt className="text-[11px] tracking-wider text-muted uppercase">{label}</dt>
              <dd className="text-lg font-semibold text-text">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}
