// Presentation helpers of the tree screen (SPEC §14.6): where a node sits on the screen, the
// camera (pan and zoom) with its clamp and zoom-around-a-point, the arrow-key walk to the nearest
// node in a direction, and the texts of a node (price, aria-label). No game maths: every number
// comes from the lib's `treeView`.
import { BOSS_NAME, type BossId, type TreeBounds, type TreeNodeView } from "@/lib/factory";
import { TREE_CELL, cellToPx } from "@/components/factory/art";
import { formatPrice, formatWhole } from "../view";

/** The three zoom steps of the tree (SPEC §14.6). */
export const TREE_ZOOMS = [0.6, 0.8, 1] as const;
export type TreeZoom = (typeof TREE_ZOOMS)[number];

/** Height of the tree screen's top strip and width of the docked node-card column (px). */
export const TREE_STRIP_PX = 48;
export const TREE_CARD_COLUMN_PX = 324;
/** A pointer must move this far before a press becomes a drag (a click on a node stays a click). */
export const DRAG_THRESHOLD_PX = 4;
/** At least this much of the tree's outer nodes stays inside the canvas while panning (px). */
export const PAN_KEEP_PX = 96;
/** Arrow-key focus keeps the node this far from the canvas edge (px). */
export const FOCUS_MARGIN_PX = 72;

/**
 * The pan and zoom of the tree plane: (`x`, `y`) is where the king's centre sits in the canvas
 * (px), `zoom` one of `TREE_ZOOMS`. Kept by the factory root so it survives closing the tree.
 */
export interface TreeCamera {
  x: number;
  y: number;
  zoom: TreeZoom;
}

/** The lib's doubled hex cell (`tree.ts`) as the art's axial cell (`cellToPx`, `TreeEdge`). */
export function axialCell(node: Pick<TreeNodeView, "x" | "y">): { x: number; y: number } {
  return { x: (node.x - node.y) / 2, y: node.y };
}

/** Centre of a node in the tree plane at zoom 1 (px, king at 0,0): the art's `cellToPx`. */
export function nodePx(node: Pick<TreeNodeView, "x" | "y">): { x: number; y: number } {
  const a = axialCell(node);
  return cellToPx(a.x, a.y);
}

/** The camera with the king in the middle of a `width` × `height` canvas at zoom 1. */
export function centredCamera(width: number, height: number, zoom: TreeZoom = 1): TreeCamera {
  return { x: Math.round(width / 2), y: Math.round(height / 2), zoom };
}

/**
 * Keeps the shown tree on screen: the plane may move only so far that at least `PAN_KEEP_PX` of
 * the outermost nodes stays inside the canvas on every side.
 */
export function clampCamera(camera: TreeCamera, bounds: TreeBounds, width: number, height: number): TreeCamera {
  const z = camera.zoom;
  const minX = bounds.minCx * TREE_CELL * z;
  const maxX = bounds.maxCx * TREE_CELL * z;
  const minY = bounds.minCy * TREE_CELL * z;
  const maxY = bounds.maxCy * TREE_CELL * z;
  const keep = Math.min(PAN_KEEP_PX, width / 2, height / 2);
  // King's x: the right-most node must stay right of `keep`, the left-most left of `width - keep`.
  const loX = keep - maxX;
  const hiX = width - keep - minX;
  const loY = keep - maxY;
  const hiY = height - keep - minY;
  const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  return { zoom: z, x: Math.round(clamp(camera.x, loX, hiX)), y: Math.round(clamp(camera.y, loY, hiY)) };
}

/** Zoom to `zoom` keeping the plane point under (`px`, `py`) (canvas px) where it is. */
export function zoomAt(camera: TreeCamera, zoom: TreeZoom, px: number, py: number): TreeCamera {
  if (zoom === camera.zoom) return camera;
  const f = zoom / camera.zoom;
  return { zoom, x: px - (px - camera.x) * f, y: py - (py - camera.y) * f };
}

/** The next zoom step in (`+1`) or out (`-1`), or the same at the ends. */
export function stepZoom(zoom: TreeZoom, dir: 1 | -1): TreeZoom {
  const i = TREE_ZOOMS.indexOf(zoom);
  return TREE_ZOOMS[Math.max(0, Math.min(TREE_ZOOMS.length - 1, (i < 0 ? TREE_ZOOMS.length - 1 : i) + dir))];
}

/** Moves the camera the least so that the node is at least `FOCUS_MARGIN_PX` inside the canvas. */
export function revealNode(camera: TreeCamera, node: Pick<TreeNodeView, "x" | "y">, width: number, height: number): TreeCamera {
  const p = nodePx(node);
  const sx = camera.x + p.x * camera.zoom;
  const sy = camera.y + p.y * camera.zoom;
  const m = Math.min(FOCUS_MARGIN_PX, width / 2, height / 2);
  let { x, y } = camera;
  if (sx < m) x += m - sx;
  else if (sx > width - m) x -= sx - (width - m);
  if (sy < m) y += m - sy;
  else if (sy > height - m) y -= sy - (height - m);
  return x === camera.x && y === camera.y ? camera : { ...camera, x: Math.round(x), y: Math.round(y) };
}

export type TreeDirection = "left" | "right" | "up" | "down";

const DIRS: Readonly<Record<TreeDirection, { x: number; y: number }>> = {
  right: { x: 1, y: 0 },
  left: { x: -1, y: 0 },
  down: { x: 0, y: 1 },
  up: { x: 0, y: -1 },
};

/**
 * The shown node nearest to `from` in a screen direction: among the nodes ahead of it (within a
 * 60° cone on each side first, any node ahead otherwise) the one with the smallest distance, a
 * sideways offset counting double. Null when there is none.
 */
export function nearestInDirection<N extends Pick<TreeNodeView, "id" | "x" | "y">>(from: N, nodes: readonly N[], dir: TreeDirection): N | null {
  const d = DIRS[dir];
  const o = nodePx(from);
  let best: N | null = null;
  let bestScore = Infinity;
  let bestWide: N | null = null;
  let bestWideScore = Infinity;
  for (const n of nodes) {
    if (n.id === from.id) continue;
    const p = nodePx(n);
    const dx = p.x - o.x;
    const dy = p.y - o.y;
    const ahead = dx * d.x + dy * d.y;
    if (ahead <= 1) continue;
    const side = Math.abs(dx * d.y - dy * d.x);
    const score = ahead + 2 * side;
    if (side <= ahead * Math.sqrt(3)) {
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    } else if (score < bestWideScore) {
      bestWideScore = score;
      bestWide = n;
    }
  }
  return best ?? bestWide;
}

/** The price of the next level as shown: `1.2K` gold, `4` Trophies; null when maxed. */
export function nodeCostText(node: Pick<TreeNodeView, "cost" | "currency">): string | null {
  if (node.cost === null) return null;
  return node.currency === "trophies" ? formatWhole(node.cost) : formatPrice(node.cost);
}

/** "1.2K gold", "4 Trophies". */
export function nodePriceWords(node: Pick<TreeNodeView, "cost" | "currency">): string | null {
  const text = nodeCostText(node);
  if (text === null) return null;
  return node.currency === "trophies" ? `${text} ${node.cost === 1 ? "Trophy" : "Trophies"}` : `${text} gold`;
}

const STATE_WORDS: Readonly<Record<TreeNodeView["state"], string>> = {
  hidden: "hidden",
  locked: "locked",
  available: "not enough to buy yet",
  affordable: "can buy",
  owned: "owned",
  maxed: "maxed",
};

/** The node button's accessible name: "Fork, level 1 of 3, costs 48 gold, owned". */
export function nodeAriaLabel(node: TreeNodeView): string {
  const price = nodePriceWords(node);
  const state = node.state === "owned" ? (node.canBuy ? "owned, can buy the next level" : "owned") : STATE_WORDS[node.state];
  const lock = node.lockReason ? `, ${node.lockReason}` : "";
  return `${node.name}, level ${node.level} of ${node.maxLevel}${price ? `, costs ${price}` : ""}, ${state}${lock}`;
}

/** Why a node cannot be bought right now (a disabled button's tooltip), null when it can. */
export function nodeBuyBlock(node: TreeNodeView): string | null {
  if (node.canBuy) return null;
  if (node.state === "maxed") return "Every level is bought";
  if (node.lockReason) return node.lockReason;
  const price = nodePriceWords(node);
  return node.currency === "trophies" ? `Not enough Trophies: costs ${price}` : `Not enough gold: costs ${price}`;
}

/**
 * The boss named by a league lock ("Beat Bianca Bishop" → bianca) for the crest on a locked
 * medallion; null for other locks. (The tree view gives the reason as text only.)
 */
export function lockBoss(reason: string | null): BossId | null {
  if (!reason || !reason.startsWith("Beat ")) return null;
  const name = reason.slice("Beat ".length);
  for (const [id, n] of Object.entries(BOSS_NAME) as [BossId, string][]) if (n === name) return id;
  return null;
}
