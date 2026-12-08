"use client";

// "While you were away" (SPEC §13.3, §15.5): the time away, checkmates, gold and the games your
// army and coaches won, and a hint when the counter stopped at the gate. Adapted from the version 2
// `OfflineModal` (Insight report).
import { useEffect, useRef } from "react";
import { formatDuration, type OfflineReport } from "@/lib/factory";
import { Icon, PieceSprite } from "@/components/art";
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

  // Nothing plays on its own before the first white piece (or coach): say so in one line.
  const idle = report.armyDps <= 0 && report.coaches === 0;
  const automation = idle ? "Nothing plays on its own yet: white pieces from the tree play the board while you are away." : null;
  return (
    <Modal
      title="While you were away"
      size="sm"
      onClose={onClose}
      icon={<Icon name="moon" scale={3} />}
      footer={
        <Button variant="primary" onClick={onClose}>
          Back to the board
        </Button>
      }
    >
      <p className="text-[17px] text-muted">
        {idle ? "You were away for " : "Your army kept playing for "}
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
      {report.games >= 1 ? (
        <p className="mt-3 text-[17px] text-text" data-testid="offline-games">
          {formatWhole(report.games)} {Math.floor(report.games) === 1 ? "game" : "games"} won
          {report.coaches > 0 ? ` by your army and ${report.coaches} ${report.coaches === 1 ? "coach" : "coaches"}` : " by your army"}
        </p>
      ) : null}
      <p className="mt-3 text-[15px] text-muted">
        Counted {formatDuration(report.creditedMs)} at {Math.round(report.efficiency * 100)} % (Opposite Bishops raises it).
        {report.capped ? " Time away counts for at most 8 hours." : ""}
      </p>
      {report.fightCalledOff ? (
        <p className="mt-2 text-[15px] text-text" data-testid="offline-fight">
          The fight against {report.fightCalledOff} was called off when the game closed. It does not count as lost.
        </p>
      ) : null}
      {report.stoppedAtGate ? (
        <p className="mt-2 text-[15px] font-bold text-bad" data-testid="offline-gate">
          The counter stopped at the gate{bossName ? `: ${bossName} is waiting` : ""}. Beat the boss to go on.
        </p>
      ) : null}
    </Modal>
  );
}
