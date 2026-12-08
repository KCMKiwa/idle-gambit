import { describe, expect, it } from "vitest";
import {
  BRANCHES,
  BRANCH_DIRECTION,
  EFFECTS,
  EFFECT_KINDS,
  PRICE_END,
  PRICE_START,
  NODE_ICONS,
  NODE_IDS,
  RECRUIT_NODE,
  ROOT_ID,
  TREE,
  childrenOf,
  hexDistance,
  isNodeId,
  nodeById,
  nodeCentre,
  rotate60,
  type NodeDef,
} from "./tree";

const CROWN = new Set(["coronation", "royalTreasury", "divineRight"]);
const gold = (n: NodeDef) => !n.mastery && n.id !== ROOT_ID;

/** A node's cell in its branch's own frame (pointing right). */
function local(n: NodeDef): [number, number] {
  let [x, y] = [n.x, n.y];
  for (let i = 0; i < (6 - BRANCH_DIRECTION[n.branch]) % 6; i++) [x, y] = rotate60(x, y);
  return [x + 0, y + 0];
}

/** Do two segments cross (touching at a shared end point does not count)? */
function crosses(a: [number, number], b: [number, number], c: [number, number], d: [number, number]): boolean {
  const orient = (p: [number, number], q: [number, number], r: [number, number]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const same = (p: [number, number], q: [number, number]) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
  if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) return false;
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 !== o2 && o3 !== o4 && o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0;
}

describe("the Opening Tree (SPEC §14.3)", () => {
  it("has 90–110 nodes and at least 350 levels; six branches; the king at 0,0 owns no effect", () => {
    expect(TREE.length).toBeGreaterThanOrEqual(90);
    expect(TREE.length).toBeLessThanOrEqual(110);
    const levels = TREE.reduce((n, node) => n + (node.id === ROOT_ID ? 0 : node.levels.length), 0);
    expect(levels).toBeGreaterThanOrEqual(350);
    expect(new Set(TREE.map((n) => n.branch))).toEqual(new Set(BRANCHES));
    const root = nodeById(ROOT_ID);
    expect(TREE[0]).toBe(root);
    expect(root).toMatchObject({ x: 0, y: 0, parents: [], effect: null });
    for (const b of BRANCHES) expect(TREE.filter((n) => n.branch === b && !CROWN.has(n.id) && n.id !== ROOT_ID).length).toBeGreaterThanOrEqual(13);
  });

  it("unique ids and cells; every parent exists; every node is reachable from the king", () => {
    expect(new Set(NODE_IDS).size).toBe(TREE.length);
    expect(new Set(TREE.map((n) => `${n.x},${n.y}`)).size).toBe(TREE.length);
    for (const n of TREE) {
      expect(Math.abs(n.x + n.y) % 2).toBe(0);
      for (const p of n.parents) expect(isNodeId(p)).toBe(true);
      if (n.id !== ROOT_ID) expect(n.parents.length).toBeGreaterThanOrEqual(1);
    }
    const seen = new Set<string>([ROOT_ID]);
    const queue = [ROOT_ID as string];
    while (queue.length > 0) {
      const id = queue.shift()!;
      for (const c of childrenOf(id as never)) {
        if (!seen.has(c.id)) {
          seen.add(c.id);
          queue.push(c.id);
        }
      }
    }
    expect(seen.size).toBe(TREE.length);
  });

  it("edges join neighbouring cells (the crown: two cells), never cross, and stay in the branch's 60° sector", () => {
    const edges: [NodeDef, NodeDef][] = [];
    for (const n of TREE) for (const p of n.parents) edges.push([nodeById(p), n]);
    for (const [p, c] of edges) {
      expect(hexDistance(p, c)).toBe(CROWN.has(c.id) ? 2 : 1);
      // A child's branch is its parent's, except the first node of each branch (parent: the king).
      if (p.id !== ROOT_ID) expect(c.branch).toBe(p.branch);
    }
    const pos = (n: NodeDef): [number, number] => {
      const { cx, cy } = nodeCentre(n);
      return [cx, cy];
    };
    for (let i = 0; i < edges.length; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        expect(crosses(pos(edges[i][0]), pos(edges[i][1]), pos(edges[j][0]), pos(edges[j][1]))).toBe(false);
      }
    }
    for (const n of TREE) {
      if (n.id === ROOT_ID) continue;
      const [x, y] = local(n);
      if (CROWN.has(n.id)) continue;
      // Strictly inside the sector.
      expect(Math.abs(y)).toBeLessThan(x / 3);
    }
    // The crown sits on the borders between two sectors, two cells from the king.
    for (const id of CROWN) {
      let [x, y] = [nodeById(id as never).x, nodeById(id as never).y];
      let onBorder = false;
      for (let r = 0; r < 6; r++) {
        if (x > 0 && Math.abs(Math.abs(y) - x / 3) < 1e-9) onBorder = true;
        [x, y] = rotate60(x, y);
      }
      expect(onBorder).toBe(true);
    }
  });

  it("uses only the node icons of §14.6 and has text everywhere (no emojis)", () => {
    expect(new Set(NODE_ICONS).size).toBe(NODE_ICONS.length);
    for (const n of TREE) {
      expect(NODE_ICONS).toContain(n.icon);
      expect(n.name.length).toBeGreaterThan(2);
      expect(n.flavour.length).toBeGreaterThan(10);
      expect(n.flavour).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(n.name).not.toMatch(/\p{Extended_Pictographic}/u);
    }
    expect(new Set(TREE.map((n) => n.name)).size).toBe(TREE.length);
  });

  it("levels: 1–20 per node, one effect value per level, prices growing, league locks never going back", () => {
    for (const n of TREE) {
      if (n.id === ROOT_ID) continue;
      expect(n.levels.length).toBeGreaterThanOrEqual(1);
      expect(n.levels.length).toBeLessThanOrEqual(20);
      expect(n.effect).not.toBeNull();
      expect(n.effect!.values).toHaveLength(n.levels.length);
      expect(n.league).toBe(n.levels[0].league);
      for (let i = 1; i < n.levels.length; i++) {
        expect(n.levels[i].league).toBeGreaterThanOrEqual(n.levels[i - 1].league);
        expect(n.levels[i].cost).toBeGreaterThan(n.levels[i - 1].cost);
        expect(n.levels[i].currency).toBe(n.levels[0].currency);
      }
      for (const l of n.levels) expect(l.cost).toBeGreaterThan(0);
      // A gold child never opens before its parents' first level could have been bought.
      if (!n.mastery) for (const p of n.parents) expect(n.league).toBeGreaterThanOrEqual(nodeById(p).league);
      // Effects improve with every level.
      const v = n.effect!.values;
      const spec = EFFECTS[n.effect!.kind];
      for (let i = 1; i < v.length; i++) {
        if (spec.mode === "mult" && v[i] < 1) expect(v[i]).toBeLessThan(v[i - 1]);
        else expect(v[i]).toBeGreaterThan(v[i - 1]);
      }
      if (spec.perPiece) expect(n.effect!.piece).toBeDefined();
      else expect(n.effect!.piece).toBeUndefined();
    }
    expect(PRICE_START).toHaveLength(8);
    expect(PRICE_END).toHaveLength(8);
  });

  it("no orphan effect kinds: every kind of the closed list is used by a node", () => {
    const used = new Set(TREE.filter((n) => n.effect).map((n) => n.effect!.kind));
    for (const k of EFFECT_KINDS) expect(used.has(k)).toBe(true);
  });

  it("Mastery nodes cost Trophies: 2–3 at the tip of every branch, a crown of 3 next to the king", () => {
    for (const b of BRANCHES) {
      const tips = TREE.filter((n) => n.mastery && n.branch === b && !CROWN.has(n.id));
      expect(tips.length).toBeGreaterThanOrEqual(2);
      expect(tips.length).toBeLessThanOrEqual(3);
      // At the tip: no gold node hangs below a Mastery node, and it sits far out.
      for (const t of tips) {
        expect(childrenOf(t.id)).toHaveLength(0);
        expect(hexDistance(t, nodeById(ROOT_ID))).toBeGreaterThanOrEqual(4);
      }
    }
    for (const id of CROWN) {
      const n = nodeById(id as never);
      expect(n.mastery).toBe(true);
      expect(n.parents).toEqual([ROOT_ID]);
      expect(hexDistance(n, nodeById(ROOT_ID))).toBe(2);
    }
    for (const n of TREE) {
      if (n.id === ROOT_ID) continue;
      expect(n.levels.every((l) => l.currency === (n.mastery ? "trophies" : "gold"))).toBe(true);
    }
  });

  it("names the version 4 nodes of SPEC §15.8 in the right branches", () => {
    const has = (id: string, branch: string, kind: string) => {
      expect(isNodeId(id)).toBe(true);
      const n = nodeById(id as never);
      expect(n.branch).toBe(branch);
      expect(n.effect!.kind).toBe(kind);
    };
    has("chisel", "pawn", "handPower");
    has("touchMove", "pawn", "holdRate");
    has("doubledPawns", "pawn", "reach");
    has("passedPawn", "pawn", "mastersHand");
    has("second", "pawn", "ghostHand");
    has("fork", "knight", "fork");
    has("skewer", "knight", "skewer");
    has("discovered", "knight", "discovered");
    has("zwischenzug", "knight", "zwischenzug");
    has("immortalGame", "knight", "immortalChance");
    has("goldenSet", "knight", "goldenChance");
    has("bounty", "bishop", "captureGold");
    has("bishopPair", "bishop", "prizeMult");
    has("sponsors", "bishop", "sponsors");
    has("oppositeBishops", "bishop", "offlineRate");
    has("queue", "rook", "simul");
    has("backRank", "rook", "exposeAt");
    has("tables", "rook", "gambit");
    has("coaches", "rook", "coaches");
    has("headCoach", "rook", "coachShare");
    has("promotion", "queen", "promotion");
    has("teamwork", "queen", "teamwork");
    has("castling", "king", "castling");
    has("sharpAttack", "king", "bossDamage");
    expect(nodeById("headCoach").league).toBe(5);
    expect(nodeById("queue").league).toBe(1);
    expect(nodeById("coaches").league).toBe(3);
  });

  it("one recruit node per piece kind: levels 8, 2, 2, 2, 1, unlocked league by league", () => {
    const want = { pawn: [8, 0], knight: [2, 1], bishop: [2, 2], rook: [2, 3], queen: [1, 4] } as const;
    for (const [piece, [levels, league]] of Object.entries(want)) {
      const n = nodeById(`recruit-${piece}` as never);
      expect(n.branch).toBe("queen");
      expect(n.effect).toMatchObject({ kind: "recruit", piece });
      expect(n.levels).toHaveLength(levels);
      expect(n.league).toBe(league);
      expect(n.effect!.values).toEqual(Array.from({ length: levels }, (_, i) => i + 1));
      expect(RECRUIT_NODE[piece as keyof typeof RECRUIT_NODE]).toBe(n.id);
    }
  });

  it("the Park Bench offers a first ring of 6–8 cheap nodes (4–8 gold)", () => {
    const ring = TREE.filter((n) => gold(n) && n.league === 0);
    expect(ring.length).toBeGreaterThanOrEqual(6);
    expect(ring.length).toBeLessThanOrEqual(8);
    for (const n of ring) {
      expect(n.levels[0].cost).toBeGreaterThanOrEqual(4);
      expect(n.levels[0].cost).toBeLessThanOrEqual(8);
    }
    // Six of them hang straight off the king (shown from the start), the rest one step further.
    expect(ring.filter((n) => n.parents.includes(ROOT_ID)).length).toBeGreaterThanOrEqual(6);
    for (const n of ring) for (const p of n.parents) expect(p === ROOT_ID || ring.some((r) => r.id === p)).toBe(true);
  });
});
