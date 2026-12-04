"use client";

import { useEffect, useRef } from "react";
import { MISSION_TARGET, formatDuration, formatNumber, type Stats } from "@/lib/game";
import { Character, Icon, PieceSprite } from "@/components/art";
import { useFx } from "@/components/fx";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatCheckmates } from "@/components/road/format";

export interface VictoryModalProps {
  stats: Stats;
  /** The mission (100,000 checkmates) is still open: the text names it as the goal left. */
  missionOpen?: boolean;
  onClose: () => void;
}

/** Shown once, the first time the Club Champion is beaten. */
export function VictoryModal({ stats, missionOpen = false, onClose }: VictoryModalProps) {
  const fx = useFx();
  const crownRef = useRef<HTMLDivElement>(null);

  // Confetti over the trophy when it opens (nothing with reduced motion).
  useEffect(() => {
    const el = crownRef.current;
    if (el) fx.burst(el, "confetti");
  }, [fx]);

  return (
    <Modal
      title="Club Champion"
      onClose={onClose}
      icon={<Icon name="trophy" scale={3} />}
      footer={
        <Button variant="primary" size="lg" onClick={onClose}>
          Keep playing
        </Button>
      }
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <div ref={crownRef} aria-hidden="true" className="flex items-end gap-3">
          <Character character="student" mood="happy" scale={2} />
          <span className="relative">
            <span className="absolute -top-8 left-1/2 -translate-x-1/2">
              <Icon name="crown" scale={3} />
            </span>
            <PieceSprite type="k" color="w" scale={5} halo="#0f0a14" />
          </span>
          <Icon name="trophy" scale={4} />
        </div>
        <p className="ig-heading text-[26px]">You defeated the Club Champion.</p>
        <p className="max-w-md text-[17px] leading-normal text-muted">
          From your first pawn move to the highest title in the club: your academy taught you every piece, every tactic
          and every special move. The board is yours. The academy keeps running as long as you like.
        </p>
        {missionOpen ? (
          <p className="ig-inset flex items-center gap-2 px-3 py-1.5 text-[17px] font-bold text-good" data-testid="victory-mission">
            <PieceSprite type="k" color="b" scale={1} />
            One goal left: {formatCheckmates(MISSION_TARGET)} checkmates
          </p>
        ) : null}
        <dl className="mt-2 grid w-full max-w-md grid-cols-3 gap-2">
          {[
            ["Time played", formatDuration(stats.timePlayedMs)],
            ["Exercises solved", formatNumber(stats.manualSolves)],
            ["Promotions", formatNumber(stats.promotions)],
          ].map(([label, value]) => (
            <div key={label} className="ig-inset px-2 py-2">
              <dt className="text-[15px] leading-tight text-muted">{label}</dt>
              <dd className="mt-1 text-[22px] leading-none font-bold text-brass">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}
