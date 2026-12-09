"use client";

// The shop card at the top of the shop column (SPEC §15.8, §16.2): the green tab "SHOP" with the
// Opening Tree button (key T, its badge the number of levels that can be bought now), then "Up
// next": up to four rows of 76 px, the levels that can be bought now or after a short wait
// (`upNextPanelView`). A row: the node's icon, line 1 its name and "4/20", line 2 the effect "label
// now → next" (`upNextEffect`: a short label, dropped when the line would pass 26 characters), the
// price button with its key on the right (keys 1–4 in row order). An affordable row's button is
// green; a row short of gold fills its dark button with gold like a bar (gold on hand / price), the
// price in gold (Trophies in purple). At most one locked teaser row (40 px) goes last: "After
// Pete: Golden Set +8 more" (`teaserLine`, whole names only). A bought row flashes (also when bought
// with a key or in the tree) and a new row slides in. Anchors: `data-shop-row="<index>"` (0-based,
// row order) on each row, `up-next` / `tree-button` for the tutorial.
import { memo, useState } from "react";
import { teaserLine, treeBadge, upNextEffect, upNextPanelView, type FactoryState, type NodeId, type TreeNodeView, type UpNextTeaser } from "@/lib/factory";
import { Icon, type NodeIconKey } from "@/components/art";
import { NodeIcon } from "../art";
import { nodeCostText, nodePriceWords } from "../tree/treeLayout";
import { UP_NEXT_ROWS } from "./layout";
import { StageCard } from "./StageCard";

/** Characters the teaser row may take (one line at 18 px in the 368 px column). */
export const SHOP_TEASER_CHARS = 34;

export interface UpNextRow {
  node: TreeNodeView;
  /** "buy": can be bought now; "save": short of gold, soon affordable. */
  kind: "buy" | "save";
}

/** The rows (keys 1–4 in this order) and the teaser, as the panel shows them. */
export function upNextPanel(state: FactoryState): { rows: UpNextRow[]; teaser: UpNextTeaser | null } {
  const v = upNextPanelView(state, UP_NEXT_ROWS);
  return { rows: v.rows.map((r) => ({ node: r.node, kind: r.kind })), teaser: v.teaser };
}

/** The buyable / soon-buyable rows of the panel, top to bottom (keys 1–4). */
export function upNextRows(state: FactoryState): UpNextRow[] {
  return upNextPanel(state).rows;
}

/** Share of the price on hand, 0..1 (the fill of a price button that is short). */
export function priceFill(wallet: number, cost: number | null): number {
  if (cost === null || !(cost > 0)) return 1;
  return Math.max(0, Math.min(1, wallet / cost));
}

interface RowProps {
  state: FactoryState;
  row: UpNextRow;
  index: number;
  wallet: number;
  flash: number;
  onBuy: (id: NodeId) => void;
}

const Row = memo(function Row({ state, row, index, wallet, flash, onBuy }: RowProps) {
  const { node, kind } = row;
  const price = nodeCostText(node) ?? "–";
  const words = nodePriceWords(node) ?? "";
  const fill = kind === "save" ? priceFill(wallet, node.cost) : 1;
  const trophies = node.currency === "trophies";
  const effect = upNextEffect(state, node.id);
  return (
    <li
      className={`ig-st-row ${flash > 0 ? (flash % 2 === 1 ? "ig-st-row-flash-a" : "ig-st-row-flash-b") : ""}`}
      data-kind={kind}
      data-node={node.id}
      data-shop-row={String(index)}
      data-testid="upnext-row"
    >
      <span className="ig-st-row-medal" style={{ backgroundColor: `var(--tree-${node.branch})` }} aria-hidden="true">
        <NodeIcon icon={node.icon as NodeIconKey} scale={2} />
      </span>
      <span className="ig-st-row-text">
        <span className="ig-st-row-name">
          <span data-testid="upnext-name">{node.name}</span>
          <span className="ig-st-row-level" data-testid="upnext-level">
            {node.level}/{node.maxLevel}
          </span>
        </span>
        <span className="ig-st-row-effect" data-testid="upnext-effect" title={node.effectLine}>
          {effect.label ? <span className="ig-st-row-label">{effect.label} </span> : null}
          <span className="text-text">{effect.now}</span>
          {effect.next !== null ? <span className="text-good"> → {effect.next}</span> : null}
        </span>
      </span>
      <button
        type="button"
        className={`ig-btn ig-st-price ${kind === "buy" ? "ig-btn-good" : ""}`}
        data-kind={kind}
        data-currency={node.currency}
        disabled={kind !== "buy"}
        aria-label={`Buy ${node.name} for ${words} (key ${index + 1})`}
        aria-keyshortcuts={String(index + 1)}
        onClick={() => onBuy(node.id)}
        data-testid="upnext-price"
      >
        {kind === "save" ? <span className="ig-st-price-fill" style={{ transform: `scaleX(${fill})` }} data-testid="price-fill" aria-hidden="true" /> : null}
        <span className="ig-st-price-face">
          <Icon name={trophies ? "trophy" : "coin"} scale={2} />
          <span>{price}</span>
        </span>
        <span className="ig-st-row-key" aria-hidden="true">
          {index + 1}
        </span>
      </button>
    </li>
  );
});

/** The one locked row: what the next boss unlocks (whole names, "+n more"). */
function TeaserRow({ teaser }: { teaser: UpNextTeaser }) {
  const line = teaserLine(teaser, SHOP_TEASER_CHARS);
  return (
    <li className="ig-st-teaser" data-kind="locked" data-testid="upnext-teaser" title={`After ${teaser.bossShortName}: ${teaser.names.join(", ")}`}>
      <Icon name="lock" scale={2} />
      <span className="ig-st-teaser-text">{line}</span>
    </li>
  );
}

export interface UpNextPanelProps {
  state: FactoryState;
  onBuy: (id: NodeId) => void;
  onOpenTree: () => void;
  /** Why the tree cannot open now (a fight, a ceremony …), null when it can. */
  treeBlocked: string | null;
}

export function UpNextPanel({ state, onBuy, onOpenTree, treeBlocked }: UpNextPanelProps) {
  const { rows, teaser } = upNextPanel(state);
  const badge = treeBadge(state);
  // A row flashes when its node gains a level (bought here, with a key, or in the tree).
  const [flashes, setFlashes] = useState<{ seen: Record<string, number>; n: Record<string, number> }>({ seen: {}, n: {} });
  const seen: Record<string, number> = {};
  for (const r of rows) seen[r.node.id] = r.node.level;
  let changed = false;
  const n = { ...flashes.n };
  for (const r of rows) {
    const before = flashes.seen[r.node.id];
    if (before !== undefined && r.node.level > before) {
      n[r.node.id] = (n[r.node.id] ?? 0) + 1;
      changed = true;
    }
    if (before !== r.node.level) changed = true;
  }
  if (changed || Object.keys(flashes.seen).length !== rows.length) setFlashes({ seen, n });

  const wallet = (r: UpNextRow) => (r.node.currency === "trophies" ? state.trophies : state.gold);
  const empty = rows.length === 0 && teaser === null;
  const treeButton = (
    <span title={treeBlocked ?? "Open the Opening Tree (T)"} className="ig-st-treebtn-wrap">
      <button
        type="button"
        className="ig-btn ig-st-treebtn"
        disabled={treeBlocked !== null}
        onClick={onOpenTree}
        data-factory-tutorial="tree-button"
        aria-keyshortcuts="T"
        aria-label={badge > 0 ? `Opening Tree (T): ${badge} to buy` : "Opening Tree (T)"}
        data-testid="tree-button"
      >
        <NodeIcon icon="king" scale={2} />
        <span>Opening Tree</span>
        {badge > 0 ? (
          <span className="ig-st-badge" data-testid="tree-badge">
            {badge}
          </span>
        ) : null}
        <span className="ig-st-key">T</span>
      </button>
    </span>
  );
  return (
    <StageCard tab="Shop" tone="green" label="Shop" aside={treeButton} className="ig-st-shop" testId="shop-card">
      {empty ? (
        <p className="ig-st-quiet" data-testid="upnext-empty">
          Nothing to buy right now.
        </p>
      ) : (
        <ol className="ig-st-rows" data-factory-tutorial="up-next" aria-label="Up next">
          {rows.map((r, i) => (
            <Row key={r.node.id} state={state} row={r} index={i} wallet={wallet(r)} flash={flashes.n[r.node.id] ?? 0} onBuy={onBuy} />
          ))}
          {teaser ? <TeaserRow teaser={teaser} /> : null}
        </ol>
      )}
    </StageCard>
  );
}
