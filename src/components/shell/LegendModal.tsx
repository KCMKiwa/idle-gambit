"use client";

import { useEffect, useRef } from "react";
import { formatDuration, formatNumber, type Stats } from "@/lib/game";
import { Character, Icon, PieceSprite } from "@/components/art";
import { useFx } from "@/components/fx";
import { formatCheckmates } from "@/components/road/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface LegendModalProps {
  stats: Stats;
  /** Master Class stars over all chapters (`totalStars`). */
  stars: number;
  onClose: () => void;
}

/**
 * The final screen (SPEC §12.6): both endings reached, the Club Champion beaten and 100,000
 * checkmates delivered. Shown after the ceremony of whichever came second. The game continues.
 */
export function LegendModal({ stats, stars, onClose }: LegendModalProps) {
  const fx = useFx();
  const artRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = artRef.current;
    if (el) fx.burst(el, "confetti");
  }, [fx]);

  const totals: [string, string][] = [
    ["Time played", formatDuration(stats.timePlayedMs)],
    ["Games won", formatNumber(stats.gamesWon)],
    ["Checkmates", formatCheckmates(stats.checkmates)],
    ["Master Class stars", formatNumber(stars)],
    ["Promotions", formatNumber(stats.promotions)],
  ];

  return (
    <Modal
      title="Chess Legend"
      size="lg"
      onClose={onClose}
      icon={<Icon name="crown" scale={3} />}
      footer={
        <Button variant="primary" size="lg" onClick={onClose}>
          Keep playing
        </Button>
      }
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <div ref={artRef} aria-hidden="true" className="flex items-end gap-3">
          <Character character="coach" mood="happy" scale={2} />
          <span className="relative">
            <span className="absolute -top-8 left-1/2 -translate-x-1/2">
              <Icon name="crown" scale={3} />
            </span>
            <PieceSprite type="k" color="w" scale={5} halo="#0f0a14" />
          </span>
          <PieceSprite type="k" color="b" scale={3} halo="#d9c2ff" className="rotate-90" />
        </div>
        <p className="ig-heading text-[26px]">You are a Chess Legend.</p>
        <p className="max-w-md text-[17px] leading-normal text-muted">
          You beat the Club Champion over the board, and your academy delivered 100,000 checkmates. Both goals are
          done. The club is yours; keep playing as long as you like.
        </p>
        <dl className="mt-2 grid w-full grid-cols-2 gap-2 sm:grid-cols-5">
          {totals.map(([label, value]) => (
            <div key={label} className="ig-inset px-2 py-2">
              <dt className="text-[15px] leading-tight text-muted">{label}</dt>
              <dd className="mt-1 text-[22px] leading-none font-bold text-brass tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}
