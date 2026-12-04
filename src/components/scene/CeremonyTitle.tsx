"use client";

import { Character, Icon } from "@/components/art";
import type { CeremonyItem } from "./ceremonies";

type TitleItem = Extract<CeremonyItem, { kind: "title" | "champion" }>;

export interface CeremonyTitleProps {
  item: TitleItem;
  /** Reduced motion: the finished card, nothing moves. */
  still: boolean;
}

/**
 * Title won: a ribbon unrolls with the new title while the beaten rival bows out, sad. The World
 * Champion gets the big version: a crown drops onto the ribbon and the label reads "You are".
 */
export function CeremonyTitle({ item, still }: CeremonyTitleProps) {
  const champion = item.kind === "champion";
  const caption = champion
    ? `${item.rivalName} bows to the new champion`
    : item.kind === "title" && item.conceded
      ? `${item.rivalName} concedes`
      : `${item.rivalName} bows out`;
  return (
    <div className={`ig-cer-title ${champion ? "ig-cer-title-champion" : ""}`} data-ceremony={item.kind}>
      {champion ? (
        <span className={still ? "" : "ig-cer-crown-drop"}>
          <Icon name="crown" scale={6} />
        </span>
      ) : null}
      <div className={`ig-cer-ribbon ${still ? "" : "ig-cer-unroll"}`}>
        <span className="ig-cer-roller ig-cer-roller-left" aria-hidden="true" />
        <div className="ig-cer-ribbon-face">
          <span className="ig-cer-ribbon-label">{champion ? "You are the" : "Title won"}</span>
          <span className="ig-cer-ribbon-title">{item.title}</span>
          {champion ? null : <span className="ig-cer-ribbon-label">All production ×2</span>}
        </div>
        <span className="ig-cer-roller ig-cer-roller-right" aria-hidden="true" />
      </div>
      <div className="ig-cer-rival">
        <span className={still ? "" : "ig-cer-bow"}>
          <Character character={item.rivalId} mood="sad" scale={champion ? 5 : 4} blink={false} />
        </span>
        <span className="ig-cer-caption">{caption}</span>
      </div>
    </div>
  );
}
