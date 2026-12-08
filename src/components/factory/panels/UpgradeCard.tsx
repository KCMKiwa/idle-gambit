"use client";

// One upgrade of version 3.0 as a card (now a node of the Opening Tree, kept for the Coaches tab's
// Coach Training): icon, name, level, what it does now → after the next level, the price, and
// what it waits for when locked.
import { memo } from "react";
import type { UpgradeId, UpgradeRow } from "@/lib/factory";
import { FACTORY_PIECE_TYPE, Icon, PieceSprite, type IconName } from "@/components/art";
import { formatPrice } from "../view";

const ICON: Partial<Record<UpgradeId, IconName>> = {
  chisel: "chisel",
  clocks: "clock",
  tables: "tables",
  queue: "queue",
  prize: "coinPile",
  coachTraining: "whistle",
  nightShift: "moon",
};

export function UpgradeIcon({ id }: { id: UpgradeId }) {
  const icon = ICON[id];
  if (icon) return <Icon name={icon} scale={2} />;
  const piece = id.slice("tools-".length) as keyof typeof FACTORY_PIECE_TYPE;
  return <PieceSprite type={FACTORY_PIECE_TYPE[piece]} color="w" scale={1} />;
}

export interface UpgradeCardProps {
  row: UpgradeRow;
  effect: { label: string; now: string; next: string | null };
  onBuy: (id: UpgradeId) => void;
}

/** One upgrade (also used by the Coaches tab for Coach Training). */
export const UpgradeCard = memo(function UpgradeCard({ row, effect, onBuy }: UpgradeCardProps) {
  const locked = !row.maxed && !row.available;
  return (
    <li className={`ig-card flex items-center gap-2 p-1.5 ${locked ? "opacity-75" : ""}`} data-upgrade={row.id} data-affordable={row.affordable || undefined}>
      <span className={`ig-tile h-10 w-10 ${locked ? "ig-grey" : ""}`}>
        <UpgradeIcon id={row.id} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-1">
          <span className="truncate text-[15px] leading-tight font-bold text-text">{row.name}</span>
          <span className="shrink-0 text-[15px] leading-tight text-muted">
            {row.level}/{row.maxLevel}
          </span>
        </span>
        <span className="text-[15px] leading-tight text-muted" data-testid="upgrade-effect">
          {effect.label}: <span className="text-text">{effect.now}</span>
          {effect.next !== null ? (
            <>
              {" → "}
              <span className="font-bold text-good">{effect.next}</span>
            </>
          ) : null}
        </span>
        {row.requirement ? (
          <span className="flex items-center gap-1 text-[15px] leading-tight text-bad">
            <Icon name="lock" scale={1} />
            {row.requirement}
          </span>
        ) : null}
      </div>
      {row.maxed ? (
        <span className="ig-chip shrink-0">Max</span>
      ) : (
        <button
          type="button"
          className="ig-btn ig-btn-sm ig-btn-brass ig-fx3-price shrink-0"
          disabled={!row.affordable}
          aria-label={`Buy ${row.name} for ${formatPrice(row.cost ?? 0)} gold`}
          title={
            row.affordable
              ? `Buy ${row.name} for ${formatPrice(row.cost ?? 0)} gold`
              : row.requirement
                ? row.requirement
                : `Not enough gold: costs ${formatPrice(row.cost ?? 0)}`
          }
          onClick={() => onBuy(row.id)}
        >
          <Icon name="coin" scale={1} />
          {row.cost === null ? "–" : formatPrice(row.cost)}
        </button>
      )}
    </li>
  );
});
