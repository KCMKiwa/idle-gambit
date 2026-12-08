"use client";

// The Opening Tree screen (SPEC §14.6): a full-stage overlay over the running game (it is not a
// pause). Top strip: title, gold with its rate, Trophies, the checkmate counter, the legend of
// the six branches, zoom and close. Under it the tree on its ground, panned by dragging (a 4 px
// threshold keeps clicks clicks), zoomed by the wheel or the buttons (0.6 / 0.8 / 1, around the
// pointer), clamped so the tree never leaves the screen; `Home` centres the king. The node card
// is docked on the right. Arrow keys walk to the nearest node in that direction, `Enter` buys one
// level, `Shift+Enter` / shift-click buy max; a click selects, a second click buys. A refused buy
// shakes the node (the root plays the "wrong" sound). Nodes are memoised on their own fields and
// pan / zoom is one transform on the plane, so a tick re-renders only what changed.
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";
import { BRANCHES, BRANCH_NAME, BRANCH_THEME, ROOT_ID, treeView, type FactoryState, type NodeId, type TreeNodeView } from "@/lib/factory";
import { Icon, PieceSprite, type NodeIconKey } from "@/components/art";
import { CardShake, NodeCard, TreeEdge, TreeGround, TreeNode, TrophyChip, nodeBox, type BossId, type TreeNodeState } from "@/components/factory/art";
import { formatAmount, formatPerSecond, formatWhole } from "../view";
import {
  DRAG_THRESHOLD_PX,
  TREE_CARD_COLUMN_PX,
  TREE_STRIP_PX,
  TREE_ZOOMS,
  axialCell,
  centredCamera,
  clampCamera,
  nearestInDirection,
  nodeAriaLabel,
  nodeBuyBlock,
  nodeCostText,
  revealNode,
  stepZoom,
  zoomAt,
  type TreeCamera,
  type TreeDirection,
} from "./treeLayout";

export interface TreeScreenProps {
  state: FactoryState;
  /** Gold per second (the top bar's rate). */
  goldRate: number;
  /** The camera of the last visit, null the first time (the king centred at zoom 1). */
  camera: TreeCamera | null;
  /** The camera after a pan or zoom (the root keeps it for the next visit). */
  onCamera: (camera: TreeCamera) => void;
  onBuy: (id: NodeId, amount: 1 | "max") => void;
  onClose: () => void;
}

export const TREE_HELP = "Drag to move · wheel to zoom · arrows to walk the tree · Enter to buy";

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
const ARROWS: Readonly<Record<string, TreeDirection>> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
/** One wheel notch per this many ms (a trackpad sends dozens of small events). */
const WHEEL_GAP_MS = 140;

/** Stable cell objects per node (the memoised edges compare them by reference). */
const CELLS = new Map<string, { x: number; y: number }>();
function cellOf(node: Pick<TreeNodeView, "id" | "x" | "y">) {
  let cell = CELLS.get(node.id);
  if (!cell) {
    cell = axialCell(node);
    CELLS.set(node.id, cell);
  }
  return cell;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

interface NodeButtonProps {
  id: NodeId;
  icon: NodeIconKey;
  branch: TreeNodeView["branch"];
  state: TreeNodeState;
  level: number;
  maxLevel: number;
  mastery: boolean;
  costText: string | undefined;
  crest: BossId | undefined;
  label: string;
  left: number;
  top: number;
  focused: boolean;
  tabbable: boolean;
  fadeIn: boolean;
  failKey: number;
  onPress: (id: NodeId, event: MouseEvent<HTMLButtonElement>) => void;
  onHover: (id: NodeId) => void;
}

/** One medallion as a button, memoised on its own fields. */
const NodeButton = memo(function NodeButton(p: NodeButtonProps) {
  return (
    <CardShake shakeKey={p.failKey} className="ig-fx3-tnode" style={{ left: p.left, top: p.top }}>
      <button
        type="button"
        className="ig-fx3-tnode-btn"
        data-node-id={p.id}
        data-state={p.state}
        aria-label={p.label}
        tabIndex={p.tabbable ? 0 : -1}
        onClick={(e) => p.onPress(p.id, e)}
        onPointerEnter={(e) => {
          if (e.pointerType !== "touch") p.onHover(p.id);
        }}
        onFocus={() => p.onHover(p.id)}
      >
        <TreeNode
          icon={p.icon}
          branch={p.branch}
          state={p.state}
          level={p.level}
          maxLevel={p.maxLevel}
          mastery={p.mastery}
          focused={p.focused}
          costText={p.costText}
          lockCrest={p.crest}
          popKey={p.level}
          fadeIn={p.fadeIn}
        />
      </button>
    </CardShake>
  );
});

function canvasSize(el: HTMLElement | null): { w: number; h: number } {
  const w = el?.clientWidth || (typeof window !== "undefined" ? window.innerWidth - TREE_CARD_COLUMN_PX : 956);
  const h = el?.clientHeight || (typeof window !== "undefined" ? window.innerHeight - TREE_STRIP_PX : 672);
  return { w, h };
}

interface Drag {
  pointer: number;
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  active: boolean;
  moved: boolean;
}

/**
 * Whether a node's price is written under it. At the smallest zoom the labels of neighbours on a
 * diagonal run into each other: only the affordable and the focused node keep theirs there.
 */
export function showCostLabel(node: Pick<TreeNodeView, "id" | "state">, zoom: number, selected: NodeId | null): boolean {
  if (zoom > TREE_ZOOMS[0]) return true;
  return node.state === "affordable" || node.id === selected;
}

export function TreeScreen({ state, goldRate, camera, onCamera, onBuy, onClose }: TreeScreenProps) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const view = useMemo(() => treeView(state), [state]);
  const shown = useMemo(() => view.nodes.filter((n) => n.state !== "hidden"), [view]);
  const byId = useMemo(() => new Map(shown.map((n) => [n.id, n])), [shown]);
  // Nodes shown when the screen opened; any other one was revealed while it is open: it fades in
  // and the edge to it sends a spark.
  const [initial] = useState(() => new Set(shown.map((n) => n.id)));
  const [cam, setCam] = useState<TreeCamera>(() => {
    const { w, h } = canvasSize(null);
    return camera ?? centredCamera(w, h);
  });
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [armed, setArmed] = useState<NodeId | null>(null);
  const [fails, setFails] = useState<Readonly<Record<string, number>>>({});
  const drag = useRef<Drag>({ pointer: -1, sx: 0, sy: 0, cx: 0, cy: 0, active: false, moved: false });
  const lastWheel = useRef(0);

  const live = useRef({ cam, view, byId, shown, selected, armed, onBuy, onCamera, onClose });
  useEffect(() => {
    live.current = { cam, view, byId, shown, selected, armed, onBuy, onCamera, onClose };
  });

  /** Clamp, show and (unless mid-drag) hand the camera to the root. */
  const moveCamera = useCallback((next: TreeCamera, commit = true) => {
    const { w, h } = canvasSize(canvasRef.current);
    const c = clampCamera(next, live.current.view.bounds, w, h);
    setCam(c);
    if (commit) live.current.onCamera(c);
  }, []);

  const buy = useCallback((id: NodeId, amount: 1 | "max") => {
    const n = live.current.byId.get(id);
    if (!n) return;
    if (!n.canBuy) setFails((f) => ({ ...f, [id]: (f[id] ?? 0) + 1 }));
    live.current.onBuy(id, amount);
  }, []);

  const press = useCallback(
    (id: NodeId, e: MouseEvent<HTMLButtonElement>) => {
      if (drag.current.moved) return;
      setSelected(id);
      if (e.shiftKey) {
        setArmed(id);
        buy(id, "max");
        return;
      }
      // Keyboard activation (Space; Enter is handled on key down): select only.
      if (e.detail === 0) {
        setArmed(id);
        return;
      }
      if (live.current.armed === id && live.current.selected === id) buy(id, 1);
      else setArmed(id);
    },
    [buy],
  );
  const hover = useCallback((id: NodeId) => setSelected(id), []);

  const focusNode = useCallback((id: NodeId) => {
    const el = rootRef.current?.querySelector<HTMLButtonElement>(`[data-node-id="${id}"]`);
    el?.focus({ preventScroll: true });
  }, []);

  // Focus moves into the dialog on open and back to where it was on close.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    rootRef.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  // Keys: Esc / T close, arrows walk, Enter buys, Home centres, Tab stays inside.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const root = rootRef.current;
      if (!root) return;
      // Another dialog above the tree (none expected) keeps its keys.
      const top = document.querySelectorAll('[aria-modal="true"]');
      if (top.length > 0 && top[top.length - 1] !== root) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const L = live.current;
      if (e.key === "Escape" || ((e.key === "t" || e.key === "T") && !isTyping(target))) {
        e.preventDefault();
        L.onClose();
        return;
      }
      if (isTyping(target)) return;
      const dir = ARROWS[e.key];
      if (dir) {
        e.preventDefault();
        const from = (L.selected && L.byId.get(L.selected)) || L.byId.get(ROOT_ID);
        if (!from) return;
        const to = L.selected ? nearestInDirection(from, L.shown, dir) : from;
        if (!to) return;
        setSelected(to.id);
        setArmed(to.id);
        const { w, h } = canvasSize(canvasRef.current);
        const next = revealNode(L.cam, to, w, h);
        if (next !== L.cam) moveCamera(next);
        focusNode(to.id);
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        const { w, h } = canvasSize(canvasRef.current);
        moveCamera(centredCamera(w, h, L.cam.zoom));
        return;
      }
      if (e.key === "Enter") {
        // Only on a node or the dialog itself: the other buttons keep their own Enter.
        const onNode = target?.closest("[data-node-id]") ?? null;
        if (!onNode && target !== root && target !== canvasRef.current) return;
        const id = (onNode?.getAttribute("data-node-id") as NodeId | null) ?? L.selected;
        if (!id) return;
        e.preventDefault();
        setSelected(id);
        buy(id, e.shiftKey ? "max" : 1);
        return;
      }
      if (e.key === "Tab") {
        const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest("[inert]"));
        if (items.length === 0) {
          e.preventDefault();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const inside = target !== null && root.contains(target);
        if (!inside || (e.shiftKey && (target === first || target === root))) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus({ preventScroll: true });
        } else if (!e.shiftKey && target === last) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [buy, focusNode, moveCamera]);

  // ---------------------------------------------------------------- pan and zoom
  const zoomTo = (zoom: (typeof TREE_ZOOMS)[number], px?: number, py?: number) => {
    const { w, h } = canvasSize(canvasRef.current);
    moveCamera(zoomAt(cam, zoom, px ?? w / 2, py ?? h / 2));
  };

  const selectedView = selected ? (byId.get(selected) ?? null) : null;
  const tabbableId = selectedView ? selectedView.id : ROOT_ID;

  return (
    <div
      ref={rootRef}
      className="ig-fx3-tree"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      data-testid="tree-screen"
    >
      <header className="ig-fx3-tree-strip" style={{ height: TREE_STRIP_PX }}>
        <h2 id={titleId} className="ig-heading ig-fx3-tree-title">
          Opening Tree
        </h2>
        <span className="ig-fx3-tree-stat" title="Gold" data-testid="tree-gold">
          <Icon name="coin" scale={2} />
          <span className="ig-text-outline text-[22px] leading-none font-bold text-brass">{formatAmount(view.gold)}</span>
          <span className="text-[15px] leading-none text-muted">{formatPerSecond(goldRate)}</span>
        </span>
        <TrophyChip count={view.trophies} label="Trophies (they buy Mastery nodes)" />
        <span className="ig-fx3-tree-stat" title="Checkmates" data-testid="tree-mates">
          <PieceSprite type="k" color="b" scale={1} />
          <span className="text-[17px] leading-none font-bold text-good">{formatWhole(state.mates)}</span>
        </span>
        <ul className="ig-fx3-tree-legend" aria-label="Branches">
          {BRANCHES.map((b) => (
            <li key={b} title={`${BRANCH_NAME[b]} branch: ${BRANCH_THEME[b]}`}>
              <span className="ig-fx3-tree-dot" style={{ backgroundColor: `var(--tree-${b})` }} aria-hidden="true" />
              <span className="sr-only">{BRANCH_NAME[b]}: </span>
              {BRANCH_THEME[b]}
            </li>
          ))}
        </ul>
        <span className="ig-fx3-tree-zoom" role="group" aria-label="Zoom">
          <button
            type="button"
            className="ig-btn ig-btn-sm ig-btn-icon"
            aria-label="Zoom out"
            title="Zoom out (wheel)"
            disabled={cam.zoom === TREE_ZOOMS[0]}
            onClick={() => zoomTo(stepZoom(cam.zoom, -1))}
          >
            <span aria-hidden="true" className="ig-fx3-tree-sign">−</span>
          </button>
          <span className="w-12 text-center text-[15px] text-muted" data-testid="tree-zoom">
            {Math.round(cam.zoom * 100)} %
          </span>
          <button
            type="button"
            className="ig-btn ig-btn-sm ig-btn-icon"
            aria-label="Zoom in"
            title="Zoom in (wheel)"
            disabled={cam.zoom === TREE_ZOOMS[TREE_ZOOMS.length - 1]}
            onClick={() => zoomTo(stepZoom(cam.zoom, 1))}
          >
            <span aria-hidden="true" className="ig-fx3-tree-sign">+</span>
          </button>
        </span>
        <button type="button" className="ig-btn ig-btn-sm ig-btn-icon" aria-label="Close the tree" title="Close (Esc or T)" onClick={onClose}>
          <Icon name="cross" scale={2} />
        </button>
      </header>

      <div className="ig-fx3-tree-body">
        <div
          ref={canvasRef}
          className="ig-fx3-tree-canvas"
          data-testid="tree-canvas"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            drag.current = { pointer: e.pointerId, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, active: true, moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d.active || e.pointerId !== d.pointer) return;
            const dx = e.clientX - d.sx;
            const dy = e.clientY - d.sy;
            if (!d.moved) {
              if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
              d.moved = true;
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }
            moveCamera({ zoom: cam.zoom, x: d.cx + dx, y: d.cy + dy }, false);
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            if (!d.active || e.pointerId !== d.pointer) return;
            d.active = false;
            if (d.moved) onCamera(cam);
          }}
          onPointerCancel={() => {
            if (drag.current.moved) onCamera(cam);
            drag.current.active = false;
          }}
          onClick={(e) => {
            // A click on the bare ground (not after a drag) clears the selection.
            if (!drag.current.moved && !(e.target instanceof Element && e.target.closest("[data-node-id]"))) {
              setSelected(null);
              setArmed(null);
            }
          }}
          onWheel={(e) => {
            if (e.deltaY === 0) return;
            const t = performance.now();
            if (t - lastWheel.current < WHEEL_GAP_MS) return;
            lastWheel.current = t;
            const next = stepZoom(cam.zoom, e.deltaY < 0 ? 1 : -1);
            const rect = e.currentTarget.getBoundingClientRect();
            zoomTo(next, e.clientX - rect.left, e.clientY - rect.top);
          }}
        >
          <TreeGround panX={cam.x} panY={cam.y} zoom={cam.zoom}>
            <div
              className="ig-fx3-tree-plane"
              style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})` }}
              data-testid="tree-plane"
              data-zoom={cam.zoom}
            >
              {view.edges.map((e) => {
                const from = byId.get(e.from);
                const to = byId.get(e.to);
                if (!from || !to) return null;
                return (
                  <TreeEdge
                    key={`${e.from}>${e.to}`}
                    from={cellOf(from)}
                    to={cellOf(to)}
                    branch={e.branch}
                    lit={e.lit}
                    sparkOnMount={!initial.has(e.to)}
                  />
                );
              })}
              {shown.map((n) => {
                const cell = cellOf(n);
                const box = nodeBox(cell.x, cell.y, n.mastery);
                const st = n.state as TreeNodeState;
                return (
                  <NodeButton
                    key={n.id}
                    id={n.id}
                    icon={n.icon as NodeIconKey}
                    branch={n.branch}
                    state={st}
                    level={n.level}
                    maxLevel={n.maxLevel}
                    mastery={n.mastery}
                    costText={showCostLabel(n, cam.zoom, selected) ? (nodeCostText(n) ?? undefined) : undefined}
                    crest={st === "locked" ? (n.lockBoss ?? undefined) : undefined}
                    label={nodeAriaLabel(n)}
                    left={box.left}
                    top={box.top}
                    focused={n.id === selected}
                    tabbable={n.id === tabbableId}
                    fadeIn={!initial.has(n.id)}
                    failKey={fails[n.id] ?? 0}
                    onPress={press}
                    onHover={hover}
                  />
                );
              })}
            </div>
          </TreeGround>
        </div>

        <aside className="ig-fx3-tree-side" style={{ width: TREE_CARD_COLUMN_PX }} aria-label="Node" aria-live="polite">
          {selectedView ? (
            <SelectedCard node={selectedView} onBuy={buy} />
          ) : (
            <p className="ig-inset px-3 py-2 text-[15px] leading-snug text-muted" data-testid="tree-help">
              {TREE_HELP}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function SelectedCard({ node, onBuy }: { node: TreeNodeView; onBuy: (id: NodeId, amount: 1 | "max") => void }) {
  const block = nodeBuyBlock(node);
  const maxed = node.state === "maxed";
  const root = node.id === ROOT_ID;
  return (
    <NodeCard
      name={node.name}
      icon={node.icon as NodeIconKey}
      branch={node.branch}
      state={node.state as TreeNodeState}
      level={node.level}
      maxLevel={node.maxLevel}
      mastery={node.mastery}
      flavour={node.flavour}
      branchLabel={root ? "The root of the tree" : undefined}
      nowText={node.effect.label ? `${node.effect.label}: ${node.effect.now}` : undefined}
      nextText={node.effect.next ?? undefined}
      costText={maxed ? undefined : (nodeCostText(node) ?? undefined)}
      currency={node.currency === "trophies" ? "trophy" : "gold"}
      lockReason={node.lockReason ?? undefined}
      lockCrest={node.lockBoss ?? undefined}
      onBuy={maxed ? undefined : () => onBuy(node.id, 1)}
      onBuyMax={maxed || node.maxLevel - node.level < 2 ? undefined : () => onBuy(node.id, "max")}
      buyDisabledReason={block ?? undefined}
      buyMaxDisabledReason={block ?? undefined}
    />
  );
}
