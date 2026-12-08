import { describe, expect, it } from "vitest";
import { BOSS_NAME, NODE_ICONS, ROOT_ID, TREE, treeView, type TreeNodeView } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { NODE_ICON_KEYS, TREE_CELL, cellToPx } from "@/components/factory/art";
import {
  PAN_KEEP_PX,
  TREE_ZOOMS,
  axialCell,
  centredCamera,
  clampCamera,
  lockBoss,
  nearestInDirection,
  nodeAriaLabel,
  nodeBuyBlock,
  nodeCostText,
  nodePx,
  revealNode,
  stepZoom,
  zoomAt,
} from "./treeLayout";

const all = treeView(makeState()).nodes;
const byId = new Map(all.map((n) => [n.id, n]));

describe("tree layout", () => {
  it("places every node where the lib's cx / cy say, through the art's cellToPx", () => {
    expect(all.length).toBe(TREE.length);
    for (const n of all) {
      const a = axialCell(n);
      expect(Number.isInteger(a.x), n.id).toBe(true);
      const p = nodePx(n);
      expect(p).toEqual(cellToPx(a.x, a.y));
      expect(Math.abs(p.x - n.cx * TREE_CELL), n.id).toBeLessThanOrEqual(0.5);
      expect(Math.abs(p.y - n.cy * TREE_CELL), n.id).toBeLessThanOrEqual(0.5);
    }
    expect(nodePx(byId.get(ROOT_ID)!)).toEqual({ x: 0, y: 0 });
  });

  it("the lib's node icons and the art's icon keys are the same set", () => {
    expect(new Set(NODE_ICONS)).toEqual(new Set(NODE_ICON_KEYS));
    expect(NODE_ICONS.length).toBe(NODE_ICON_KEYS.length);
  });

  it("zooms around a point and steps through the three zooms", () => {
    const cam = centredCamera(900, 600);
    expect(cam).toEqual({ x: 450, y: 300, zoom: 1 });
    const z = zoomAt(cam, 0.6, 100, 100);
    // The plane point under (100, 100) stays there.
    const before = { x: (100 - cam.x) / cam.zoom, y: (100 - cam.y) / cam.zoom };
    expect(z.x + before.x * z.zoom).toBeCloseTo(100);
    expect(z.y + before.y * z.zoom).toBeCloseTo(100);
    expect(stepZoom(1, 1)).toBe(1);
    expect(stepZoom(1, -1)).toBe(0.8);
    expect(stepZoom(0.8, -1)).toBe(0.6);
    expect(stepZoom(0.6, -1)).toBe(0.6);
    expect(TREE_ZOOMS).toEqual([0.6, 0.8, 1]);
  });

  it("clamps the camera so the tree cannot leave the canvas", () => {
    const bounds = treeView(makeState()).bounds;
    const far = clampCamera({ x: 99_999, y: -99_999, zoom: 1 }, bounds, 900, 600);
    // The left-most shown node is still PAN_KEEP_PX inside the right edge, the bottom-most inside the top.
    expect(far.x + bounds.minCx * TREE_CELL).toBeLessThanOrEqual(900 - PAN_KEEP_PX + 1);
    expect(far.y + bounds.maxCy * TREE_CELL).toBeGreaterThanOrEqual(PAN_KEEP_PX - 1);
    const ok = clampCamera({ x: 450, y: 300, zoom: 1 }, bounds, 900, 600);
    expect(ok).toEqual({ x: 450, y: 300, zoom: 1 });
  });

  it("reveals a node near the edge by the least move", () => {
    const n = all.find((x) => x.id !== ROOT_ID)!;
    const p = nodePx(n);
    const cam = { x: -p.x + 5, y: -p.y + 300, zoom: 1 as const };
    const moved = revealNode(cam, n, 900, 600);
    expect(moved.x + p.x).toBeGreaterThanOrEqual(72);
    expect(moved.y).toBe(cam.y);
    expect(revealNode(centredCamera(900, 600), byId.get(ROOT_ID)!, 900, 600)).toEqual(centredCamera(900, 600));
  });

  it("walks to the nearest node in a direction", () => {
    const nodes: Pick<TreeNodeView, "id" | "x" | "y">[] = [
      { id: "king", x: 0, y: 0 },
      { id: "a" as never, x: 2, y: 0 },
      { id: "b" as never, x: 4, y: 0 },
      { id: "c" as never, x: -2, y: 0 },
      { id: "d" as never, x: 1, y: 1 },
    ];
    const king = nodes[0];
    expect(nearestInDirection(king, nodes, "right")?.id).toBe("a");
    expect(nearestInDirection(king, nodes, "left")?.id).toBe("c");
    expect(nearestInDirection(king, nodes, "down")?.id).toBe("d");
    expect(nearestInDirection(king, nodes, "up")).toBeNull();
  });

  it("writes a node's price, aria-label and why it cannot be bought", () => {
    const s = makeState({ gold: 0 });
    const v = treeView(s).nodes.find((n) => n.state === "available" && n.currency === "gold")!;
    expect(nodeCostText(v)).not.toBeNull();
    expect(nodeAriaLabel(v)).toMatch(new RegExp(`^${v.name}, level 0 of ${v.maxLevel}, costs .+ gold, not enough to buy yet$`));
    expect(nodeBuyBlock(v)).toMatch(/^Not enough gold: costs /);
    const king = treeView(s).nodes.find((n) => n.id === ROOT_ID)!;
    expect(nodeCostText(king)).toBeNull();
    expect(nodeBuyBlock(king)).toBe("Every level is bought");
    const rich = treeView(makeState({ gold: 1e15 })).nodes.find((n) => n.id === v.id)!;
    expect(nodeBuyBlock(rich)).toBeNull();
  });

  it("finds the boss of a league lock for the crest", () => {
    expect(lockBoss(`Beat ${BOSS_NAME.bianca}`)).toBe("bianca");
    expect(lockBoss("Needs 10 Pawn Carvers")).toBeNull();
    expect(lockBoss(null)).toBeNull();
  });
});
