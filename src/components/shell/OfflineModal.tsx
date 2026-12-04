"use client";

import { useEffect, useRef } from "react";
import { formatDuration, formatNumber, type OfflineReport } from "@/lib/game";
import { Character, Icon } from "@/components/art";
import { useFx } from "@/components/fx";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface OfflineModalProps {
  report: OfflineReport;
  onClose: () => void;
}

/** A small heap of coins in front of the students (decoration). */
const HEAP = [0, 1, 2, 3, 4, 1.5, 2.5, 3.5, 2];

/** "While you were away": the students worked, a heap of coins and the gain. */
export function OfflineModal({ report, onClose }: OfflineModalProps) {
  const fx = useFx();
  const gainRef = useRef<HTMLParagraphElement>(null);

  // One burst of coins over the gain when the report opens (nothing with reduced motion).
  useEffect(() => {
    const el = gainRef.current;
    if (el) fx.burst(el, "coin");
  }, [fx]);

  return (
    <Modal
      title="While you were away"
      size="sm"
      onClose={onClose}
      icon={<Icon name="hourglass" scale={3} />}
      footer={
        <Button variant="primary" onClick={onClose}>
          Back to the board
        </Button>
      }
    >
      <div aria-hidden="true" className="ig-desk mx-auto mb-3 h-[86px]!">
        <div className="absolute inset-x-3 bottom-1 flex items-end justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <Character key={i} character="student" mood="happy" scale={2} blinkDelay={-i} />
          ))}
        </div>
        <div className="ig-desk-top" />
        <div className="absolute right-3 bottom-3 h-8 w-20">
          {HEAP.map((x, i) => (
            <span key={i} className="absolute" style={{ left: x * 14, bottom: i >= 5 ? (i >= 8 ? 16 : 8) : 0 }}>
              <Icon name="coin" scale={2} />
            </span>
          ))}
        </div>
      </div>
      <p className="text-[17px] text-muted">
        Your students kept studying for <span className="font-bold text-text">{formatDuration(report.elapsedMs)}</span>.
      </p>
      <p ref={gainRef} className="mt-3 flex items-center gap-2">
        <Icon name="insight" scale={3} />
        <span className="ig-text-outline text-[34px] leading-none font-bold text-brass">+{formatNumber(report.gain)}</span>
        <span className="text-[20px] font-semibold text-brass">Insight</span>
      </p>
      <p className="mt-3 text-[15px] text-muted">
        Credited {formatDuration(report.creditedMs)} at {Math.round(report.efficiency * 100)} % efficiency.
      </p>
      {report.capped ? (
        <p className="mt-2 text-[15px] text-info">
          Offline progress is capped at {formatDuration(report.creditedMs)}. The Endgame Tablebase Crown upgrade raises
          the limit.
        </p>
      ) : null}
    </Modal>
  );
}
