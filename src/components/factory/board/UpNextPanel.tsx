"use client";

// "Up next" in the right column (SPEC §15.8, §15.9): the Opening Tree button (key T, with the
// number of levels that can be bought now) and exactly four rows of 72 px: the node's icon, its
// name, the effect "now → next" and a price button (keys 1–4). An affordable row has a gold button;
// a row short of gold fills its price button like a bar (gold on hand / price) so the player watches
// it come closer; a row that waits for a boss is grey with the lock reason. A bought row flashes
// (also when bought with a key or in the tree) and a new row slides in. The rows are `upNext`
// (buyable now first, then the cheapest to save for), topped up with the next locked levels
// (`lockedNext`); with nothing to buy at all, only the locked rows ("Coming up next").
import { memo, useState } from "react";
import { lockedNext, treeBadge, upNext, type FactoryState, type NodeId, type TreeNodeView } from "@/lib/factory";
import { Icon, type NodeIconKey } from "@/components/art";
import { NodeIcon } from "../art";
import { nodeCostText, nodePriceWords } from "../tree/treeLayout";
import { UP_NEXT_ROWS } from "./layout";

export interface UpNextRow {
  node: TreeNodeView;
  /** "buy": can be bought now; "save": short of gold (or Trophies); "locked": waits for a boss. */
  kind: "buy" | "save" | "locked";
}

/** The four rows: what `upNext` offers first, then the next locked levels. */
export function upNextRows(state: FactoryState, max = UP_NEXT_ROWS): UpNextRow[] {
  const rows: UpNextRow[] = upNext(state)
    .slice(0, max)
    .map((node) => ({ node, kind: node.canBuy ? "buy" : "save" }));
  if (rows.length < max) {
    for (const node of lockedNext(state, max)) {
      if (rows.length >= max) break;
      if (!rows.some((r) => r.node.id === node.id)) rows.push({ node, kind: "locked" });
    }
  }
  return rows;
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
      <span className="ig-bs-row-medal" style={kind === "locked" ? undefined : { backgroundColor: `var(--tree-${node.branch})` }} aria-hidden="true">
        <NodeIcon icon={node.icon as NodeIconKey} scale={2} className={kind === "locked" ? "ig-grey" : undefined} />
      </span>
      <span className="ig-bs-row-text">
        <span className="ig-bs-row-name">
          <span className="truncate">{node.name}</span>
          <span className="ig-bs-row-level">
            {node.level}/{node.maxLevel}
          </span>
        </span>
        {kind === "locked" ? (
          <span className="ig-bs-row-effect flex items-center gap-1.5" data-testid="upnext-lock">
            <Icon name="lock" scale={2} className="shrink-0" />
            <span className="truncate">{node.lockReason}</span>
          </span>
        ) : (
          <span className="ig-bs-row-effect truncate" data-testid="upnext-effect" title={node.effectLine}>
            {node.effect.next !== null ? (
              <>
                {node.effect.label}: {node.effect.now} <span className="text-good">→ {node.effect.next}</span>
              </>
            ) : (
              node.effectLine
            )}
          </span>
        )}
      </span>
      <span className="ig-bs-row-key" aria-hidden="true">
        {index + 1}
      </span>
      <button
        type="button"
        className={`ig-btn ig-bs-price ${kind === "buy" ? "ig-btn-brass" : ""}`}
        data-kind={kind}
        disabled={kind !== "buy"}
        aria-label={kind === "locked" ? `${node.name}: ${node.lockReason ?? "locked"}, ${words}` : `Buy ${node.name} for ${words} (key ${index + 1})`}
        aria-keyshortcuts={String(index + 1)}
        onClick={() => onBuy(node.id)}
        data-testid="upnext-price"
      >
        {kind === "save" ? <span className="ig-bs-price-fill" style={{ transform: `scaleX(${fill})` }} data-testid="price-fill" aria-hidden="true" /> : null}
        <span className="ig-bs-price-face">
          {kind === "locked" ? <Icon name="lock" scale={2} /> : <Icon name={coin} scale={2} />}
          <span>{price}</span>
        </span>
      </button>
    </li>
  );
});

export interface UpNextPanelProps {
  state: FactoryState;
  onBuy: (id: NodeId) => void;
  onOpenTree: () => void;
  /** Why the tree cannot open now (a fight, a ceremony …), null when it can. */
  treeBlocked: string | null;
}

export function UpNextPanel({ state, onBuy, onOpenTree, treeBlocked }: UpNextPanelProps) {
  const rows = upNextRows(state);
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
  const onlyLocked = rows.length > 0 && rows.every((r) => r.kind === "locked");
  return (
    <section className="ig-bs-upnext" aria-label="Up next">
      <div className="ig-bs-upnext-head">
        <h2 className="ig-heading text-[24px] leading-none">{onlyLocked ? "Coming up next" : "Up next"}</h2>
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
      {rows.length > 0 ? (
        <ol className="ig-bs-rows" data-factory-tutorial="up-next" aria-label={onlyLocked ? "Coming up next" : "Up next"}>
          {rows.map((r, i) => (
            <Row key={r.node.id} row={r} index={i} wallet={wallet(r)} flash={flashes.n[r.node.id] ?? 0} onBuy={onBuy} />
          ))}
        </ol>
      ) : (
        <p className="ig-bs-upnext-empty" data-testid="upnext-empty">
          Nothing to buy right now.
        </p>
      )}
    </section>
  );
}
