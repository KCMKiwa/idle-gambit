"use client";

import { formatDuration, formatNumber, type OfflineReport } from "@/lib/game";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface OfflineModalProps {
  report: OfflineReport;
  onClose: () => void;
}

/** "While you were away": shown after an offline catch-up. */
export function OfflineModal({ report, onClose }: OfflineModalProps) {
  return (
    <Modal
      title="While you were away"
      size="sm"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Back to the board
        </Button>
      }
    >
      <p className="text-sm text-muted">
        Your students kept studying for <span className="text-text">{formatDuration(report.elapsedMs)}</span>.
      </p>
      <p className="mt-3 font-serif text-3xl text-brass">+{formatNumber(report.gain)} Insight</p>
      <p className="mt-3 text-sm text-muted">
        Credited {formatDuration(report.creditedMs)} at {Math.round(report.efficiency * 100)} % efficiency.
      </p>
      {report.capped ? (
        <p className="mt-2 text-sm text-info">
          Offline progress is capped at {formatDuration(report.creditedMs)}. The Endgame Tablebase Crown upgrade raises
          the limit.
        </p>
      ) : null}
    </Modal>
  );
}
