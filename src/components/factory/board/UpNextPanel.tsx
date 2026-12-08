"use client";

// "Up next" in the right column (SPEC §15.8, §15.9, task 37): the Opening Tree button (key T, with
// the number of levels that can be bought now) and up to four rows of 72 px. The rows are the
// levels that can be bought now or after a short wait (`upNextPanelView`): the node's icon, its
// name, the effect "now → next" and a price button (keys 1–4 in row order). An affordable row has
// a gold button; a row short of gold fills its price button like a bar (gold on hand / price) so
// the player watches it come closer. At most one locked teaser row goes last: "After Pete: Golden
// Set, Sponsors +4 more" (`teaserLine`, whole names only). Rows not needed stay empty (the army
// roster sits below). With coach boards on the stage the panel keeps three rows, so the roster and
// the coach strip still fit the 720 px stage. A bought row flashes (also when bought with a key or
// in the tree) and a new row slides in.
import { memo, useState } from "react";
import { coachBoardsView, teaserLine, treeBadge, upNextPanelView, type FactoryState, type NodeId, type TreeNodeView, type UpNextTeaser } from "@/lib/factory";
import { Icon, type NodeIconKey } from "@/components/art";
import { NodeIcon } from "../art";
import { nodeCostText, nodePriceWords } from "../tree/treeLayout";
import { UP_NEXT_ROWS } from "./layout";

export interface UpNextRow {
  node: TreeNodeView;
  /** "buy": can be bought now; "save": short of gold, soon affordable. */
  kind: "buy" | "save";
}

/** Rows the panel may show: four, or three while coach boards take the bottom of the column. */
export function upNextLimit(state: FactoryState): number {
  return coachBoardsView(state).coaches.length > 0 ? UP_NEXT_ROWS - 1 : UP_NEXT_ROWS;
}

/** The rows (keys 1–4 in this order) and the teaser, as the panel shows them. */
export function upNextPanel(state: FactoryState): { rows: UpNextRow[]; teaser: UpNextTeaser | null } {
  const v = upNextPanelView(state, upNextLimit(state));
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
  row: UpNextRow;
  index: number;
  wallet: number;
  flash: number;
  onBuy: (id: NodeId) => void;
}

const Row = memo(function Row({ row, index, wallet, flash, onBuy }: RowProps) {
  const { node, kind } = row;
  const price = nodeCostText(node) ?? "–";
  const words = nodePriceWords(node) ?? "";
  const fill = kind === "save" ? priceFill(wallet, node.cost) : 1;
  const coin = node.currency === "trophies" ? "trophy" : "coin";
  return (
    <li
      className={`ig-bs-row ${flash > 0 ? (flash % 2 === 1 ? "ig-bs-row-flash-a" : "ig-bs-row-flash-b") : ""}`}
      data-kind={kind}
      data-node={node.id}
      data-testid="upnext-row"
    >
      <span className="ig-bs-row-medal" style={{ backgroundColor: `var(--tree-${node.branch})` }} aria-hidden="true">
        <NodeIcon icon={node.icon as NodeIconKey} scale={2} />
      </span>
      <span className="ig-bs-row-text">
        <span className="ig-bs-row-name">
          <span className="truncate">{node.name}</span>
          <span className="ig-bs-row-level">
            {node.level}/{node.maxLevel}
          </span>
        </span>
        <span className="ig-bs-row-effect truncate" data-testid="upnext-effect" title={node.effectLine}>
          {node.effect.next !== null ? (
            <>
              {node.effect.label}: {node.effect.now} <span className="text-good">→ {node.effect.next}</span>
            </>
          ) : (
            node.effectLine
          )}
        </span>
      </span>
      <span className="ig-bs-row-key" aria-hidden="true">
        {index + 1}
      </span>
      <button
        type="button"
        className={`ig-btn ig-bs-price ${kind === "buy" ? "ig-btn-brass" : ""}`}
        data-kind={kind}
        disabled={kind !== "buy"}
        aria-label={`Buy ${node.name} for ${words} (key ${index + 1})`}
        aria-keyshortcuts={String(index + 1)}
        onClick={() => onBuy(node.id)}
        data-testid="upnext-price"
      >
        {kind === "save" ? <span className="ig-bs-price-fill" style={{ transform: `scaleX(${fill})` }} data-testid="price-fill" aria-hidden="true" /> : null}
        <span className="ig-bs-price-face">
          <Icon name={coin} scale={2} />
          <span>{price}</span>
        </span>
      </button>
    </li>
  );
});

/** The one locked row: what the next boss unlocks (whole names, "+n more"). */
function TeaserRow({ teaser }: { teaser: UpNextTeaser }) {
  const line = teaserLine(teaser);
  return (
    <li className="ig-bs-row ig-bs-teaser" data-kind="locked" data-testid="upnext-teaser" title={`After ${teaser.bossShortName}: ${teaser.names.join(", ")}`}>
      <span className="ig-bs-row-medal" aria-hidden="true">
        <Icon name="lock" scale={2} />
      </span>
      <span className="ig-bs-teaser-text">{line}</span>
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
  return (
    <section className="ig-bs-upnext" aria-label="Up next">
      <div className="ig-bs-upnext-head">
        <h2 className="ig-heading text-[24px] leading-none">Up next</h2>
        <span title={treeBlocked ?? "Open the Opening Tree (T)"}>
          <button
            type="button"
            className="ig-btn ig-btn-brass ig-bs-treebtn"
            disabled={treeBlocked !== null}
            onClick={onOpenTree}
            data-factory-tutorial="tree-button"
            aria-keyshortcuts="T"
            aria-label={badge > 0 ? `Opening Tree (T): ${badge} to buy` : "Opening Tree (T)"}
            data-testid="tree-button"
          >
            <NodeIcon icon="king" scale={2} />
            <span>Opening Tree</span>
            <span className="ig-bs-key">T</span>
            {badge > 0 ? (
              <span className="ig-bs-badge" data-testid="tree-badge">
                {badge}
              </span>
            ) : null}
          </button>
        </span>
      </div>
      {empty ? (
        <p className="ig-bs-upnext-empty" data-testid="upnext-empty">
          Nothing to buy right now.
        </p>
      ) : (
        <ol className="ig-bs-rows" data-factory-tutorial="up-next" aria-label="Up next">
          {rows.map((r, i) => (
            <Row key={r.node.id} row={r} index={i} wallet={wallet(r)} flash={flashes.n[r.node.id] ?? 0} onBuy={onBuy} />
          ))}
          {teaser ? <TeaserRow teaser={teaser} /> : null}
        </ol>
      )}
    </section>
  );
}
