"use client";

// The Tree tab of the right column (SPEC §14.6): the big `Opening Tree [T]` button with the number
// of nodes that can be bought now, the Trophies with a line about Mastery once the player has
// earned one, and "Up next": at most seven levels (`upNext`) to buy without opening the tree,
// each with its icon in a small medallion in the branch colour, name, level, effect line and a
// price button (coin or trophy). A buy from the list flashes the row.
import { memo, useState } from "react";
import { HALL_OF_FAME, trophyView, treeBadge, upNext, type FactoryState, type NodeId, type TreeNodeView } from "@/lib/factory";
import { Icon, type NodeIconKey } from "@/components/art";
import { NodeIcon, TrophyChip } from "@/components/factory/art";
import { nodeBuyBlock, nodeCostText, nodePriceWords } from "../tree/treeLayout";

export interface TreeTabProps {
  state: FactoryState;
  onBuy: (id: NodeId, amount: 1 | "max") => void;
  onOpenTree: () => void;
  /** Why the tree cannot open right now (a fight, a ceremony …), null when it can. */
  treeBlocked?: string | null;
}

export const MASTERY_LINE = "Trophies buy Mastery nodes: they stay forever.";

interface RowProps {
  node: TreeNodeView;
  flash: number;
  onBuy: (id: NodeId) => void;
}

const UpNextRow = memo(function UpNextRow({ node, flash, onBuy }: RowProps) {
  const block = nodeBuyBlock(node);
  const price = nodeCostText(node) ?? "–";
  const words = nodePriceWords(node) ?? "";
  return (
    <li
      key={flash > 0 ? `f${flash}` : "row"}
      className={`ig-card ig-fx3-upnext ${flash > 0 ? "ig-fx3-upnext-flash" : ""}`}
      data-node={node.id}
      data-can-buy={node.canBuy || undefined}
    >
      <span className="ig-fx3-upnext-medal" style={{ backgroundColor: `var(--tree-${node.branch})` }} aria-hidden="true">
        <NodeIcon icon={node.icon as NodeIconKey} scale={1} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-1">
          <span className="truncate text-[15px] leading-tight font-bold text-text">{node.name}</span>
          <span className="shrink-0 text-[15px] leading-tight text-muted" data-testid="upnext-level">
            {node.level}/{node.maxLevel}
          </span>
        </span>
        <span className="text-[15px] leading-tight text-muted" data-testid="upnext-effect">
          {node.effectLine}
        </span>
      </span>
      <span className="shrink-0" title={block ?? `Buy ${node.name} for ${words}`}>
        <button
          type="button"
          className="ig-btn ig-btn-sm ig-btn-brass ig-fx3-price"
          disabled={!node.canBuy}
          aria-label={`Buy ${node.name} for ${words}`}
          onClick={() => onBuy(node.id)}
        >
          <Icon name={node.currency === "trophies" ? "trophy" : "coin"} scale={1} />
          {price}
        </button>
      </span>
    </li>
  );
});

export function TreeTab({ state, onBuy, onOpenTree, treeBlocked = null }: TreeTabProps) {
  const badge = treeBadge(state);
  const trophies = trophyView(state);
  const rows = upNext(state);
  const [flash, setFlash] = useState<{ id: NodeId | null; n: number }>({ id: null, n: 0 });
  const everHadTrophy = trophies.trophies > 0 || trophies.fromAchievements + trophies.fromSeasons > 0;

  const buyRow = (id: NodeId) => {
    setFlash((f) => ({ id, n: f.n + 1 }));
    onBuy(id, 1);
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="block" title={treeBlocked ?? "Open the Opening Tree (T)"}>
        <button
          type="button"
          className="ig-btn ig-btn-lg ig-btn-brass ig-fx3-treebtn"
          disabled={treeBlocked !== null}
          onClick={onOpenTree}
          data-factory-tutorial="tree-button"
          aria-label={badge > 0 ? `Opening Tree (T): ${badge} to buy` : "Opening Tree (T)"}
        >
          <NodeIcon icon="king" scale={2} />
          <span>Opening Tree</span>
          <span className="ig-fx3-key">T</span>
          {badge > 0 ? (
            <span className="ig-fx3-badge" data-testid="tree-badge">
              {badge}
            </span>
          ) : null}
        </button>
      </span>

      {everHadTrophy ? (
        <div className="ig-inset flex items-center gap-2 px-2 py-1.5" data-testid="tree-tab-trophies">
          <TrophyChip count={trophies.trophies} />
          <span className="min-w-0 text-[15px] leading-tight text-muted">{MASTERY_LINE}</span>
        </div>
      ) : null}

      <h2 className="ig-heading mt-1 text-[20px] leading-none">Up next</h2>
      {rows.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label="Up next">
          {rows.map((node) => (
            <UpNextRow key={node.id} node={node} flash={flash.id === node.id ? flash.n : 0} onBuy={buyRow} />
          ))}
        </ul>
      ) : (
        <p className="text-[15px] leading-tight text-muted" data-testid="upnext-empty">
          {state.league >= HALL_OF_FAME
            ? "Nothing to buy right now."
            : "Nothing to buy right now. Beat the next boss to open more of the tree."}
        </p>
      )}
    </div>
  );
}
