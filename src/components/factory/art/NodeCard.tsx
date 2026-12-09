"use client";

import type { CSSProperties, MouseEvent } from "react";
import { Icon, type NodeIconKey } from "@/components/art";
import { TreeNode, type BossId, type TreeBranch, type TreeNodeState } from "./TreeNode";

/** The branch names under a node's name. */
export const BRANCH_LABELS: Readonly<Record<TreeBranch, string>> = {
  pawn: "Pawn branch",
  knight: "Knight branch",
  bishop: "Bishop branch",
  rook: "Rook branch",
  queen: "Queen branch",
  king: "King branch",
};

export const NODE_CARD_WIDTH = 300;

export interface NodeCardProps {
  name: string;
  icon: NodeIconKey;
  branch: TreeBranch;
  state: TreeNodeState;
  level: number;
  maxLevel: number;
  mastery?: boolean;
  /** One line of flavour, shown in italics. */
  flavour: string;
  /** The branch line under the name (default "Knight branch"). */
  branchLabel?: string;
  /** The effect now ("+2 strokes per click"). */
  nowText?: string;
  /** The effect after the next level; left out when maxed. */
  nextText?: string;
  /** Price of the next level ("1.2K"); left out when maxed. */
  costText?: string;
  /** What the price is paid in. Default gold (Mastery nodes: trophies). */
  currency?: "gold" | "trophy";
  /** Why the node cannot be bought yet ("Beat Bianca Bishop"). */
  lockReason?: string;
  lockCrest?: BossId;
  /** Buy one level. Without it there is no Buy button. */
  onBuy?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Buy as many levels as the gold allows. Without it there is no Buy max button. */
  onBuyMax?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Set when Buy is greyed out: why (shown as its tooltip). */
  buyDisabledReason?: string;
  /** Set when Buy max is greyed out: why (shown as its tooltip). */
  buyMaxDisabledReason?: string;
  /** Text of the Buy max button (default "Buy max"; e.g. "Buy max ×4"). */
  buyMaxText?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * The node card of the tree screen (SPEC §14.6), 300 px wide: the medallion, name, branch in the
 * branch colour, flavour in italics, level, the "now → next" effect, the price with a coin or a
 * trophy, the lock reason and the Buy / Buy max buttons. Every text comes in as a prop; a greyed
 * button names its reason in a tooltip (on a wrapper, because a disabled button gets no hover).
 */
export function NodeCard({
  name,
  icon,
  branch,
  state,
  level,
  maxLevel,
  mastery = false,
  flavour,
  branchLabel,
  nowText,
  nextText,
  costText,
  currency,
  lockReason,
  lockCrest,
  onBuy,
  onBuyMax,
  buyDisabledReason,
  buyMaxDisabledReason,
  buyMaxText = "Buy max",
  className = "",
  style,
}: NodeCardProps) {
  const maxed = state === "maxed";
  const pay = currency ?? (mastery ? "trophy" : "gold");
  const affordable = state === "affordable";
  return (
    <div
      className={`ig-panel ig-tr-card ${mastery ? "ig-tr-card-mastery" : ""} ${className}`}
      style={{ width: NODE_CARD_WIDTH, ...style }}
      data-branch={branch}
      data-state={state}
      data-testid="node-card"
    >
      <div className="ig-tr-card-head">
        <TreeNode icon={icon} branch={branch} state={state} level={level} maxLevel={maxLevel} lockCrest={lockCrest} labels={false} />
        <div className="ig-tr-card-title">
          <h3 className="ig-tr-card-name">{name}</h3>
          <span className="ig-tr-card-branch">
            {branchLabel ?? BRANCH_LABELS[branch]}
            {mastery ? " · Mastery" : ""}
          </span>
          <span className="ig-tr-card-level" data-testid="node-card-level">
            {maxed ? `Level ${maxLevel} · max` : `Level ${level} / ${maxLevel}`}
          </span>
        </div>
      </div>
      <p className="ig-tr-card-flavour">{flavour}</p>
      {nowText || nextText ? (
        <p className="ig-inset ig-tr-card-effect" data-testid="node-card-effect">
          {nowText ? <span>{nowText}</span> : null}
          {nextText && !maxed ? (
            <>
              <span className="ig-tr-card-arrow" aria-label="then">
                →
              </span>
              <span className="ig-tr-card-next">{nextText}</span>
            </>
          ) : null}
        </p>
      ) : null}
      {lockReason ? (
        <p className="ig-tr-card-lock" data-testid="node-card-lock">
          <Icon name="lock" scale={1} />
          {lockReason}
        </p>
      ) : null}
      {!maxed && (costText || onBuy || onBuyMax) ? (
        <div className="ig-tr-card-buy">
          {costText ? (
            <span className={`ig-tr-card-cost ${affordable ? "ig-tr-card-cost-ok" : ""}`} data-pay={pay === "trophy" ? "trophy" : "gold"} data-testid="node-card-cost">
              <Icon name={pay === "trophy" ? "trophy" : "coin"} scale={2} label={pay === "trophy" ? "Trophies" : "Gold"} />
              {costText}
            </span>
          ) : null}
          <span className="ig-tr-card-buttons">
            {onBuy ? (
              <span title={buyDisabledReason ?? "Buy one level (Enter)"}>
                <button type="button" className="ig-btn ig-btn-sm ig-btn-good" disabled={!!buyDisabledReason} onClick={onBuy}>
                  Buy
                </button>
              </span>
            ) : null}
            {onBuyMax ? (
              <span title={buyMaxDisabledReason ?? "Buy as many levels as you can (Shift+Enter)"}>
                <button type="button" className="ig-btn ig-btn-sm" disabled={!!buyMaxDisabledReason} onClick={onBuyMax}>
                  {buyMaxText}
                </button>
              </span>
            ) : null}
          </span>
        </div>
      ) : null}
    </div>
  );
}
