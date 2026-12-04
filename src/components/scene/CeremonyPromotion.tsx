"use client";

import { Icon, PieceSprite } from "@/components/art";
import type { CeremonyItem } from "./ceremonies";

type PromotionItem = Extract<CeremonyItem, { kind: "promotion" }>;

export interface CeremonyPromotionProps {
  item: PromotionItem;
  still: boolean;
}

/** Squares of the file the pawn marches up (rank 1 at the bottom). */
const RANKS = 8;

/**
 * Promotion: a white pawn marches up a file of board squares, reaches the eighth rank and turns
 * into a queen under a falling crown, while Crowns rain (the rain is the layer's FX).
 */
export function CeremonyPromotion({ item, still }: CeremonyPromotionProps) {
  return (
    <div className="ig-cer-promo ig-panel" data-ceremony="promotion">
      <div className="ig-cer-file ig-panel-wood" aria-hidden="true">
        {Array.from({ length: RANKS }, (_, i) => (
          <span key={i} className={`ig-cer-square ${i % 2 === 0 ? "ig-cer-square-light" : "ig-cer-square-dark"}`} />
        ))}
        {still ? null : (
          <span className="ig-cer-pawn ig-cer-march">
            <PieceSprite type="p" color="w" scale={2} />
          </span>
        )}
        <span className={`ig-cer-queen ${still ? "" : "ig-cer-crowned"}`}>
          <PieceSprite type="q" color="w" scale={2} />
        </span>
        <span className={`ig-cer-file-crown ${still ? "" : "ig-cer-crown-fall"}`}>
          <Icon name="crown" scale={2} />
        </span>
      </div>
      <div className="flex flex-col items-start gap-2">
        <span className="ig-cer-promo-head ig-text-outline">Promotion!</span>
        <span className="ig-cer-promo-text">{item.text.replace(/^Promotion!\s*/, "")}</span>
        <span className="ig-cer-caption">A new run begins. Crowns stay forever.</span>
      </div>
    </div>
  );
}
