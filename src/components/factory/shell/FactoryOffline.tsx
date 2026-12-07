"use client";

// "While you were away" (SPEC §13.3): the time away, checkmates, gold and pieces made, and a hint
// when the boards stopped at the gate. Adapted from the version 2 `OfflineModal` (Insight report).
import { useEffect, useRef } from "react";
import { PIECE_PLURAL, PIECES, formatDuration, type OfflineReport } from "@/lib/factory";
import { FACTORY_PIECE_TYPE, Icon, PieceSprite } from "@/components/art";
import { useFx } from "@/components/fx";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatAmount, formatWhole } from "../view";

export interface FactoryOfflineProps {
  report: OfflineReport;
  /** The boss at the gate ("Pete the Pawn-Pusher"), for the hint. */
  bossName: string | null;
  onClose: () => void;
}

export function FactoryOffline({ report, bossName, onClose }: FactoryOfflineProps) {
  const fx = useFx();
  const gainRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = gainRef.current;
    if (el && report.gold > 0) fx.burst(el, "coin");
  }, [fx, report.gold]);

  const made = PIECES.filter((p) => Math.floor(report.made[p]) > 0);
  const idle = report.workshops === 0 && report.coachedBoards === 0;
  // What ran on its own, in one line, while nothing (or only the workshops) was automated.
  const automation = idle
    ? "Nothing works on its own yet: workshops make pieces and, later, coaches play the boards while you are away."
    : report.coachedBoards === 0
      ? "No coaches yet: the workshops kept producing, the boards waited for you."
      : null;
  return (
    <Modal
      title="While you were away"
      size="sm"
      onClose={onClose}
      icon={<Icon name="moon" scale={3} />}
      footer={
        <Button variant="primary" onClick={onClose}>
          Back to the factory
        </Button>
      }
    >
      <p className="text-[17px] text-muted">
        {idle ? "You were away for " : "The factory kept working for "}
        <span className="font-bold text-text">{formatDuration(report.elapsedMs)}</span>.
      </p>
      {automation ? (
        <p className="mt-1 text-[15px] text-brass" data-testid="offline-automation">
          {automation}
        </p>
      ) : null}
      <div ref={gainRef} className="mt-3 grid grid-cols-2 gap-2">
        <div className="ig-inset flex items-center gap-2 px-2 py-1.5">
          <PieceSprite type="k" color="b" scale={2} className="rotate-90" />
          <span className="flex flex-col">
            <span className="ig-text-outline text-[26px] leading-none font-bold text-good" data-testid="offline-mates">
              +{formatWhole(report.mates)}
            </span>
            <span className="text-[15px] text-muted">checkmates</span>
          </span>
        </div>
        <div className="ig-inset flex items-center gap-2 px-2 py-1.5">
          <Icon name="coinStack" scale={2} />
          <span className="flex flex-col">
            <span className="ig-text-outline text-[26px] leading-none font-bold text-brass" data-testid="offline-gold">
              +{formatAmount(report.gold)}
            </span>
            <span className="text-[15px] text-muted">gold</span>
          </span>
        </div>
      </div>
      {made.length > 0 ? (
        <div className="mt-3">
          <p className="text-[15px] text-muted">Pieces made</p>
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1" aria-label="Pieces made">
            {made.map((p) => (
              <li key={p} className="flex items-center gap-1 text-[17px] text-text">
                <PieceSprite type={FACTORY_PIECE_TYPE[p]} color="w" scale={1} />
                {formatWhole(report.made[p])} {PIECE_PLURAL[p]}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-3 text-[15px] text-muted">
        Counted {formatDuration(report.creditedMs)} at {Math.round(report.efficiency * 100)} % (Night Shift raises it).
        {report.capped ? " Time away counts for at most 8 hours." : ""}
      </p>
      {report.fightCalledOff ? (
        <p className="mt-2 text-[15px] text-text" data-testid="offline-fight">
          The fight against {report.fightCalledOff} was called off when the game closed. It does not count as lost, and
          the pieces are back in stock.
        </p>
      ) : null}
      {report.stoppedAtGate ? (
        <p className="mt-2 text-[15px] font-bold text-bad" data-testid="offline-gate">
          The boards stopped at the gate{bossName ? `: ${bossName} is waiting` : ""}. Beat the boss to go on.
        </p>
      ) : null}
    </Modal>
  );
}
