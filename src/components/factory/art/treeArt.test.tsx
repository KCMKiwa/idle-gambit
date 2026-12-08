import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BACKDROP_HEIGHT,
  FIRE_EDGE,
  FLAME_PALETTE,
  LEAGUE_BACKDROPS,
  NODE_ICON_KEYS,
  NODE_ICON_PALETTE,
  NODE_ICON_SIZE,
  NODE_ICONS,
  TEMPO_FLAMES,
  isNodeIconKey,
  leagueBackdrop,
  spriteKeys,
  type Palette,
  type SpriteData,
} from "@/components/art";
import type { FxApi } from "@/components/fx";
import {
  BrilliantStamp,
  CardShake,
  DailyGambit,
  HEX_DIRECTIONS,
  INTRO_PANEL_COUNT,
  ImmortalStamp,
  IntroPanel,
  LeagueBackdrop,
  MASTERY_NODE_SIZE,
  NODE_CARD_WIDTH,
  NODE_SIZE,
  NodeCard,
  NodeIcon,
  OnFireOverlay,
  PerfectCutSpark,
  TREE_BRANCHES,
  TREE_CELL,
  TREE_GROUND_TILE,
  TREE_NODE_STATES,
  TempoMeter,
  TreeEdge,
  TreeGround,
  TreeNode,
  TrophyChip,
  brilliantFountain,
  cellToPx,
  hexDistance,
  immortalFx,
  nodeBox,
  perfectCutFx,
  tempoLabel,
} from "@/components/factory/art";
import { Gallery } from "./Gallery";
import { pixelDisc, pixelLine, pixelPath } from "./treeGeometry";

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.classList.remove("reduced-motion");
});

function reduceMotion() {
  document.documentElement.classList.add("reduced-motion");
}

function expectWellFormed(name: string, data: SpriteData, palette: Palette, w: number, h: number) {
  expect(data.w, `${name} width`).toBe(w);
  expect(data.h, `${name} height`).toBe(h);
  expect(data.rows, `${name} rows`).toHaveLength(h);
  for (const row of data.rows) expect(row, `${name} row`).toHaveLength(w);
  for (const key of spriteKeys(data)) expect(palette[key], `${name} key "${key}"`).toMatch(/^#[0-9a-f]{6}$/);
}

function fakeFx() {
  return {
    burst: vi.fn<FxApi["burst"]>(),
    shatter: vi.fn<FxApi["shatter"]>(),
    coins: vi.fn<FxApi["coins"]>(),
    floatText: vi.fn<FxApi["floatText"]>(),
    stamp: vi.fn<FxApi["stamp"]>(),
    clearStamps: vi.fn<FxApi["clearStamps"]>(),
    banner: vi.fn<FxApi["banner"]>(),
    shake: vi.fn<FxApi["shake"]>(),
    flash: vi.fn<FxApi["flash"]>(),
  } satisfies FxApi;
}

describe("node icons", () => {
  it("has a well-formed 16×16 icon for every §14.6 key", () => {
    expect(NODE_ICON_KEYS).toHaveLength(38);
    expect(new Set(NODE_ICON_KEYS).size).toBe(NODE_ICON_KEYS.length);
    for (const key of NODE_ICON_KEYS) {
      expect(isNodeIconKey(key)).toBe(true);
      expectWellFormed(key, NODE_ICONS[key], NODE_ICON_PALETTE, NODE_ICON_SIZE, NODE_ICON_SIZE);
      expect(spriteKeys(NODE_ICONS[key]).length, `${key} is not empty`).toBeGreaterThan(1);
    }
    expect(isNodeIconKey("nope")).toBe(false);
  });

  it("renders every key through NodeIcon and TreeNode", () => {
    for (const key of NODE_ICON_KEYS) {
      const { container, unmount } = render(
        <>
          <NodeIcon icon={key} label={key} />
          <TreeNode icon={key} branch="pawn" state="owned" level={1} maxLevel={3} />
        </>,
      );
      expect(screen.getByRole("img", { name: key })).toBeInTheDocument();
      expect(container.querySelectorAll("svg").length, key).toBeGreaterThanOrEqual(3);
      unmount();
    }
  });

  it("falls back to the star for an unknown key", () => {
    const { container } = render(<NodeIcon icon={"nope" as never} />);
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("flame sprites are well formed", () => {
    for (const f of TEMPO_FLAMES) expectWellFormed("tempo flame", f, FLAME_PALETTE, 8, 6);
    for (const f of FIRE_EDGE) expectWellFormed("fire edge", f, FLAME_PALETTE, 12, 8);
  });
});

describe("tree geometry", () => {
  it("puts the king at the origin and every neighbour one cell away", () => {
    expect(cellToPx(0, 0)).toEqual({ x: 0, y: 0 });
    expect(cellToPx(1, 0)).toEqual({ x: TREE_CELL, y: 0 });
    expect(cellToPx(0, 1)).toEqual({ x: 48, y: 83 });
    expect(cellToPx(-1, 1)).toEqual({ x: -48, y: 83 });
    for (const d of HEX_DIRECTIONS) {
      const p = cellToPx(d.dx, d.dy);
      expect(Math.hypot(p.x, p.y), d.name).toBeCloseTo(TREE_CELL, -1);
      const angle = (Math.round((Math.atan2(p.y, p.x) * 180) / Math.PI) + 360) % 360;
      expect(angle, d.name).toBe(d.angle);
      expect(hexDistance(0, 0, d.dx, d.dy)).toBe(1);
    }
    expect(hexDistance(0, 0, 2, -1)).toBe(2);
    expect(hexDistance(-3, 0, 3, 0)).toBe(6);
  });

  it("centres the medallion box on the cell", () => {
    expect(nodeBox(0, 0)).toEqual({ left: -NODE_SIZE / 2, top: -NODE_SIZE / 2, size: NODE_SIZE });
    expect(nodeBox(1, 0, true)).toEqual({ left: TREE_CELL - MASTERY_NODE_SIZE / 2, top: -MASTERY_NODE_SIZE / 2, size: MASTERY_NODE_SIZE });
  });

  it("builds pixel discs, lines and paths", () => {
    const disc = pixelDisc(10, 4);
    expect(disc.has("5,5")).toBe(true);
    expect(disc.has("0,0")).toBe(false);
    const line = pixelLine(0, 0, 5, 0);
    expect([...line].sort()).toEqual(["0,0", "1,0", "2,0", "3,0", "4,0", "5,0"].sort());
    expect(pixelLine(0, 0, 4, 4, 2).size).toBeGreaterThan(5);
    expect(pixelPath(new Set(["0,0", "1,0"]))).toMatch(/^M/);
  });
});

describe("TreeNode", () => {
  it("shows each state's parts", () => {
    const { container, rerender } = render(<TreeNode icon="hand" branch="pawn" state="locked" level={0} maxLevel={5} lockCrest="bianca" costText="1K" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.look).toBe("locked");
    expect(root.style.width).toBe(`${NODE_SIZE}px`);
    expect(screen.getByTestId("tree-node-lock")).toBeInTheDocument();
    expect(screen.getByTestId("tree-node-crest").dataset.boss).toBe("bianca");
    expect(screen.queryByTestId("tree-node-cost")).toBeNull();

    rerender(<TreeNode icon="hand" branch="pawn" state="affordable" level={0} maxLevel={5} costText="120" />);
    expect(screen.getByTestId("tree-node-halo")).toBeInTheDocument();
    expect(screen.getByTestId("tree-node-cost")).toHaveTextContent("120");
    expect(screen.queryByTestId("tree-node-lock")).toBeNull();

    rerender(<TreeNode icon="hand" branch="pawn" state="available" level={2} maxLevel={5} costText="1.5K" />);
    expect(screen.queryByTestId("tree-node-halo")).toBeNull();
    expect(root.dataset.look).toBe("owned");
    expect(screen.getByTestId("tree-node-pips").querySelectorAll(".ig-tr-pip-on")).toHaveLength(2);

    rerender(<TreeNode icon="hand" branch="pawn" state="owned" level={7} maxLevel={10} focused />);
    expect(screen.getByTestId("tree-node-level")).toHaveTextContent("7/10");
    expect(screen.getByTestId("tree-node-focus")).toBeInTheDocument();

    rerender(<TreeNode icon="hand" branch="pawn" state="maxed" level={4} maxLevel={4} labels={false} />);
    expect(screen.getByTestId("tree-node-star")).toBeInTheDocument();
    expect(screen.queryByTestId("tree-node-pips")).toBeNull();
  });

  it("sizes Mastery nodes at 72 px and names every branch and state", () => {
    const { container } = render(<TreeNode icon="crown" branch="king" state="available" level={0} maxLevel={3} mastery costText="5" label="Crown" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.width).toBe(`${MASTERY_NODE_SIZE}px`);
    expect(root.dataset.mastery).toBe("true");
    expect(screen.getByRole("img", { name: "Crown" })).toBeInTheDocument();
    expect(TREE_BRANCHES).toEqual(["pawn", "knight", "bishop", "rook", "queen", "king"]);
    expect(TREE_NODE_STATES).toEqual(["locked", "available", "affordable", "owned", "maxed"]);
  });

  it("pops on a new popKey and fades in when asked, not under reduced motion", () => {
    const { container, rerender } = render(<TreeNode icon="hand" branch="pawn" state="owned" level={1} maxLevel={5} popKey={0} fadeIn />);
    expect(container.querySelector(".ig-tr-pop")).toBeNull();
    expect(container.querySelector(".ig-tr-fadein")).not.toBeNull();
    rerender(<TreeNode icon="hand" branch="pawn" state="owned" level={2} maxLevel={5} popKey={1} fadeIn />);
    expect(container.querySelector(".ig-tr-pop")).not.toBeNull();

    reduceMotion();
    const calm = render(<TreeNode icon="hand" branch="pawn" state="owned" level={1} maxLevel={5} popKey={0} fadeIn />);
    calm.rerender(<TreeNode icon="hand" branch="pawn" state="owned" level={2} maxLevel={5} popKey={1} fadeIn />);
    expect(calm.container.querySelector(".ig-tr-pop")).toBeNull();
    expect(calm.container.querySelector(".ig-tr-fadein")).toBeNull();
  });
});

describe("TreeEdge and TreeGround", () => {
  it("draws grey or lit and sparks on a new key", () => {
    const { container, rerender } = render(<TreeEdge from={{ x: 0, y: 0 }} to={{ x: 1, y: 0 }} branch="rook" sparkKey={0} />);
    const edge = container.querySelector(".ig-tr-edge") as HTMLElement;
    expect(edge.dataset.lit).toBe("false");
    expect(container.querySelector("path.ig-tr-edge-core")?.getAttribute("d")).toMatch(/^M/);
    expect(screen.queryByTestId("tree-edge-spark")).toBeNull();
    rerender(<TreeEdge from={{ x: 0, y: 0 }} to={{ x: 1, y: 0 }} branch="rook" lit sparkKey={1} />);
    expect(edge.dataset.lit).toBe("true");
    const spark = screen.getByTestId("tree-edge-spark");
    expect(spark.style.getPropertyValue("--dx")).not.toBe("");
  });

  it("does not spark under reduced motion", () => {
    reduceMotion();
    const { rerender } = render(<TreeEdge from={{ x: 0, y: 0 }} to={{ x: 0, y: 1 }} branch="queen" sparkKey={0} />);
    rerender(<TreeEdge from={{ x: 0, y: 0 }} to={{ x: 0, y: 1 }} branch="queen" lit sparkKey={1} />);
    expect(screen.queryByTestId("tree-edge-spark")).toBeNull();
  });

  it("moves the ground with pan and zoom", () => {
    expectWellFormed("ground", TREE_GROUND_TILE, { a: "#000000", b: "#000000", s: "#000000", t: "#000000" }, 48, 48);
    render(
      <TreeGround panX={10.4} panY={-20} zoom={0.8}>
        <span>plane</span>
      </TreeGround>,
    );
    const ground = screen.getByTestId("tree-ground");
    expect(ground.style.backgroundPosition).toBe("10px -20px");
    expect(ground.style.backgroundSize).toBe("76.8px 76.8px");
    expect(ground.style.backgroundImage).toContain("data:image/svg+xml");
    expect(screen.getByText("plane")).toBeInTheDocument();
  });
});

describe("NodeCard", () => {
  it("shows the node and calls the buy callbacks", () => {
    const onBuy = vi.fn();
    const onBuyMax = vi.fn();
    render(
      <NodeCard
        name="Sharper Chisel"
        icon="chisel"
        branch="pawn"
        state="affordable"
        level={3}
        maxLevel={10}
        flavour="A sharp tool."
        nowText="+3 strokes"
        nextText="+4 strokes"
        costText="1,250"
        onBuy={onBuy}
        onBuyMax={onBuyMax}
        buyMaxText="Buy max ×4"
      />,
    );
    const card = screen.getByTestId("node-card");
    expect(card.style.width).toBe(`${NODE_CARD_WIDTH}px`);
    expect(screen.getByText("Pawn branch")).toBeInTheDocument();
    expect(screen.getByTestId("node-card-level")).toHaveTextContent("Level 3 / 10");
    expect(screen.getByTestId("node-card-effect")).toHaveTextContent("+4 strokes");
    expect(screen.getByTestId("node-card-cost")).toHaveTextContent("1,250");
    expect(card.querySelector('[data-testid="tree-node-pips"], [data-testid="tree-node-level"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Buy" }));
    fireEvent.click(screen.getByRole("button", { name: "Buy max ×4" }));
    expect(onBuy).toHaveBeenCalledTimes(1);
    expect(onBuyMax).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Buy" }).parentElement).toHaveAttribute("title", "Buy one level (Enter)");
  });

  it("disables buying with a reason and hides it when maxed", () => {
    const onBuy = vi.fn();
    const { rerender } = render(
      <NodeCard
        name="Overtime"
        icon="overtime"
        branch="queen"
        state="locked"
        level={0}
        maxLevel={6}
        flavour="No union."
        lockReason="Beat Queenie"
        lockCrest="queenie"
        costText="25K"
        onBuy={onBuy}
        buyDisabledReason="Locked"
      />,
    );
    const buy = screen.getByRole("button", { name: "Buy" });
    expect(buy).toBeDisabled();
    expect(buy.parentElement).toHaveAttribute("title", "Locked");
    fireEvent.click(buy);
    expect(onBuy).not.toHaveBeenCalled();
    expect(screen.getByTestId("node-card-lock")).toHaveTextContent("Beat Queenie");

    rerender(<NodeCard name="Castling" icon="castle" branch="king" state="maxed" level={1} maxLevel={1} flavour="Royal." nowText="Blocked" nextText="Never" costText="1" onBuy={onBuy} />);
    expect(screen.getByTestId("node-card-level")).toHaveTextContent("Level 1 · max");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Never")).toBeNull();
  });

  it("pays a Mastery node in Trophies", () => {
    render(<NodeCard name="Immortal Game" icon="immortal" branch="knight" state="affordable" level={1} maxLevel={3} mastery flavour="Regards." costText="12" onBuy={() => {}} />);
    expect(screen.getByText("Knight branch · Mastery")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Trophies" })).toBeInTheDocument();
  });
});

describe("TempoMeter and TrophyChip", () => {
  it("labels the multiplier and fills the bar", () => {
    expect(tempoLabel(1.8)).toBe("×1.8 gold");
    expect(tempoLabel(0.5)).toBe("×1.0 gold");
    expect(tempoLabel(Number.NaN)).toBe("×1.0 gold");
    const { rerender } = render(<TempoMeter value={0.42} multiplier={1.42} onFire={false} />);
    const meter = screen.getByRole("meter", { name: "Tempo" });
    expect(meter).toHaveAttribute("aria-valuenow", "42");
    expect(meter).toHaveAttribute("aria-valuetext", "42 %, ×1.4 gold");
    expect(screen.getByTestId("tempo-fill").style.transform).toBe("scaleX(0.42)");
    expect(screen.queryByTestId("tempo-flames")).toBeNull();
    rerender(<TempoMeter value={3} multiplier={2} onFire />);
    expect(meter).toHaveAttribute("aria-valuenow", "100");
    expect(meter.dataset.fire).toBe("true");
    expect(screen.getByTestId("tempo-flames")).toBeInTheDocument();
    expect(screen.getByTestId("tempo-label")).toHaveTextContent("×2.0 gold");
  });

  it("counts Trophies and bumps on a new key", () => {
    const { rerender } = render(<TrophyChip count={1234.7} bumpKey={0} />);
    expect(screen.getByRole("img", { name: "Trophies: 1,234" })).toBeInTheDocument();
    expect(screen.getByTestId("trophy-chip")).not.toHaveClass("ig-tr-bump");
    rerender(<TrophyChip count={1235} bumpKey={1} />);
    expect(screen.getByTestId("trophy-chip")).toHaveClass("ig-tr-bump");
    rerender(<TrophyChip count={-3} bumpKey={1} />);
    expect(screen.getByTestId("trophy-chip")).toHaveTextContent("0");
  });
});

describe("flair", () => {
  it("stamps BRILLIANT!! only on a key change, with a flash and a size tier", () => {
    const { rerender } = render(<BrilliantStamp playKey={0} size={96} />);
    expect(screen.queryByTestId("brilliant-stamp")).toBeNull();
    rerender(<BrilliantStamp playKey={1} size={96} />);
    const stamp = screen.getByTestId("brilliant-stamp");
    expect(stamp.dataset.size).toBe("s");
    expect(stamp).toHaveTextContent("BRILLIANT!!");
    expect(screen.getByTestId("brilliant-flash")).toBeInTheDocument();
    rerender(<BrilliantStamp playKey={2} size={240} />);
    expect(screen.getByTestId("brilliant-stamp").dataset.size).toBe("l");
  });

  it("holds the stamps still and drops the flash under reduced motion", () => {
    reduceMotion();
    const b = render(<BrilliantStamp playKey={0} />);
    b.rerender(<BrilliantStamp playKey={1} />);
    expect(screen.getByTestId("brilliant-stamp")).toHaveClass("ig-tr-still");
    expect(screen.queryByTestId("brilliant-flash")).toBeNull();
    const i = render(<ImmortalStamp playKey="a" />);
    i.rerender(<ImmortalStamp playKey="b" />);
    expect(screen.getByTestId("immortal-stamp")).toHaveClass("ig-tr-still");
    const c = render(<PerfectCutSpark playKey={0} x={1} y={2} />);
    c.rerender(<PerfectCutSpark playKey={1} x={1} y={2} />);
    expect(screen.getByTestId("perfect-cut")).toHaveClass("ig-tr-still");
  });

  it("spells IMMORTAL!!! in rainbow letters and places the Perfect Cut", () => {
    const { rerender } = render(<ImmortalStamp playKey={0} />);
    expect(screen.queryByTestId("immortal-stamp")).toBeNull();
    rerender(<ImmortalStamp playKey={1} />);
    expect(screen.getByRole("img", { name: "IMMORTAL!!!" })).toBeInTheDocument();
    expect(screen.getByTestId("immortal-stamp").querySelectorAll(".ig-tr-immortal-letter")).toHaveLength(11);

    const cut = render(<PerfectCutSpark playKey={0} x={40} y={30} text="+3" />);
    expect(screen.queryByTestId("perfect-cut")).toBeNull();
    cut.rerender(<PerfectCutSpark playKey={1} x={40} y={30} text="+3" />);
    const spark = screen.getByTestId("perfect-cut");
    expect(spark.style.left).toBe("40px");
    expect(spark).toHaveTextContent("+3");
  });

  it("shakes the card without remounting it, and lets the stamp inside play", () => {
    let mounts = 0;
    function Inner({ k }: { k: number }) {
      const [id] = useState(() => ++mounts);
      return (
        <div data-testid="inner" data-id={id}>
          <BrilliantStamp playKey={k} />
        </div>
      );
    }
    const { container, rerender } = render(
      <CardShake shakeKey={0}>
        <Inner k={0} />
      </CardShake>,
    );
    const wrap = container.firstElementChild as HTMLElement;
    expect(wrap.className).not.toMatch(/ig-tr-shake/);
    rerender(
      <CardShake shakeKey={1}>
        <Inner k={1} />
      </CardShake>,
    );
    expect(wrap).toHaveClass("ig-tr-shake");
    expect(screen.getByTestId("brilliant-stamp")).toBeInTheDocument();
    rerender(
      <CardShake shakeKey={2}>
        <Inner k={2} />
      </CardShake>,
    );
    expect(wrap).toHaveClass("ig-tr-shake-b");
    expect(mounts).toBe(1);
    expect(container.firstElementChild).toBe(wrap);
  });

  it("does not shake under reduced motion", () => {
    reduceMotion();
    const { container, rerender } = render(<CardShake shakeKey={0}>card</CardShake>);
    rerender(<CardShake shakeKey={1}>card</CardShake>);
    expect((container.firstElementChild as HTMLElement).className).not.toMatch(/ig-tr-shake/);
  });

  it("draws the fire overlay only when active", () => {
    const { rerender } = render(<OnFireOverlay active={false} />);
    expect(screen.queryByTestId("on-fire")).toBeNull();
    rerender(<OnFireOverlay active variant="bench" />);
    const fire = screen.getByTestId("on-fire");
    expect(fire.dataset.variant).toBe("bench");
    expect((fire.querySelector(".ig-tr-flick-a") as HTMLElement).style.backgroundImage).toContain("data:image/svg+xml");
  });
});

describe("DailyGambit", () => {
  it("prints a league edition with the boss's portrait", () => {
    render(<DailyGambit league={3} headline="ROSA ROUTED" quote="I had a cold." boss="rosa" still />);
    const paper = screen.getByTestId("daily-gambit");
    expect(paper.dataset.edition).toBe("league");
    expect(paper).not.toHaveClass("ig-tr-paper-spin");
    expect(screen.getByText("The Daily Gambit")).toBeInTheDocument();
    expect(screen.getByText("League edition No. 3")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "ROSA ROUTED" })).toBeInTheDocument();
    expect(screen.getByTestId("daily-gambit-portrait").dataset.boss).toBe("rosa");
    expect(paper).toHaveTextContent("I had a cold.");
  });

  it("prints a gold special edition that spins in", () => {
    render(<DailyGambit league={8} headline="CHAMPION!" quote="Well played." boss="champion" edition="special" still={false} />);
    const paper = screen.getByTestId("daily-gambit");
    expect(paper.dataset.edition).toBe("special");
    expect(paper).toHaveClass("ig-tr-paper-spin");
    expect(screen.getByText("Special edition")).toBeInTheDocument();
  });

  it("stands still under reduced motion", () => {
    reduceMotion();
    render(<DailyGambit league={0} headline="H" quote="Q" boss="pete" />);
    expect(screen.getByTestId("daily-gambit")).not.toHaveClass("ig-tr-paper-spin");
  });
});

describe("LeagueBackdrop", () => {
  it("has nine scenes with well-formed tiles", () => {
    expect(LEAGUE_BACKDROPS).toHaveLength(9);
    expect(new Set(LEAGUE_BACKDROPS.map((s) => s.name)).size).toBe(9);
    for (const scene of LEAGUE_BACKDROPS) {
      expect(scene.wall, scene.name).toMatch(/^#[0-9a-f]{6}$/);
      expect(scene.layers.length, scene.name).toBeGreaterThan(0);
      for (const layer of scene.layers) {
        expectWellFormed(scene.name, layer.tile, scene.palette, layer.tile.w, layer.tile.h);
        expect(layer.offset + (layer.height ?? 0), scene.name).toBeLessThanOrEqual(BACKDROP_HEIGHT);
      }
    }
  });

  it("clamps the league to 0..8", () => {
    expect(leagueBackdrop(-2)).toBe(LEAGUE_BACKDROPS[0]);
    expect(leagueBackdrop(12)).toBe(LEAGUE_BACKDROPS[8]);
    expect(leagueBackdrop(Number.NaN)).toBe(LEAGUE_BACKDROPS[0]);
    for (const [league, expected] of [
      [-1, "0"],
      [4, "4"],
      [99, "8"],
    ] as const) {
      const { container, unmount } = render(<LeagueBackdrop league={league} />);
      const el = container.firstElementChild as HTMLElement;
      expect(el.dataset.league).toBe(expected);
      expect(el).toHaveAttribute("aria-hidden", "true");
      expect(el.dataset.scene).toBe(LEAGUE_BACKDROPS[Number(expected)].name);
      unmount();
    }
  });
});

describe("IntroPanel", () => {
  it("draws the three scenes with the caption passed in", () => {
    expect(INTRO_PANEL_COUNT).toBe(3);
    for (const index of [0, 1, 2] as const) {
      const { unmount } = render(<IntroPanel index={index} caption={`Caption ${index}`} />);
      const panel = screen.getByTestId("intro-panel");
      expect(panel.dataset.panel).toBe(String(index));
      expect(panel.style.width).toBe("560px");
      expect(panel.style.height).toBe("300px");
      expect(screen.getByText(`Caption ${index}`)).toBeInTheDocument();
      expect(panel.querySelectorAll("svg").length).toBeGreaterThan(0);
      unmount();
    }
    render(<IntroPanel index={1} />);
    expect(screen.getByTestId("intro-panel").querySelector("figcaption")).toBeNull();
  });
});

describe("tree FX helpers", () => {
  it("fountains twice the usual coins on a Brilliant", () => {
    const fx = fakeFx();
    const onDone = vi.fn();
    brilliantFountain(fx, { x: 1, y: 2 }, undefined, 5, { onDone });
    expect(fx.burst).toHaveBeenCalledWith({ x: 1, y: 2 }, "coin", expect.objectContaining({ count: 16 }));
    expect(fx.burst).toHaveBeenCalledWith({ x: 1, y: 2 }, "sparkle", expect.objectContaining({ count: 20 }));
    expect(fx.coins).toHaveBeenCalledWith({ x: 1, y: 2 }, "[data-gold-counter]", 10, { onDone });
    const fx2 = fakeFx();
    brilliantFountain(fx2, { x: 0, y: 0 }, "#x", 50);
    expect(fx2.coins.mock.calls[0][2]).toBe(16);
    brilliantFountain(fx2, { x: 0, y: 0 }, "#x", 0);
    expect(fx2.coins.mock.calls[1][2]).toBe(2);
  });

  it("shakes and throws rainbow confetti on an Immortal, sparks on a Perfect Cut", () => {
    const fx = fakeFx();
    immortalFx(fx, { x: 300, y: 200 });
    expect(fx.shake).toHaveBeenCalledWith(3);
    expect(fx.burst).toHaveBeenCalledTimes(2);
    expect(fx.burst.mock.calls.map((c) => (c[0] as { x: number }).x)).toEqual([140, 460]);
    const fx2 = fakeFx();
    perfectCutFx(fx2, { x: 5, y: 6 });
    expect(fx2.burst).toHaveBeenCalledWith({ x: 5, y: 6 }, "sparkle", expect.objectContaining({ count: 14 }));
  });
});

describe("tree Gallery", () => {
  it("renders the tree sections and plays the demos", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { container } = render(<Gallery />);
    for (const id of ["tree-icons", "tree-nodes", "tree-mock", "tree-card", "tempo", "flair", "gambit", "backdrops", "intro"]) {
      expect(container.querySelector(`[data-gallery="${id}"]`), id).not.toBeNull();
    }
    expect(screen.getByTestId("mock-tree")).toBeInTheDocument();
    expect(container.querySelectorAll('[data-testid="intro-panel"]')).toHaveLength(3);
    act(() => {
      fireEvent.click(screen.getAllByRole("button", { name: /^Brilliant/ })[0]);
    });
    expect(screen.getAllByTestId("brilliant-stamp").length).toBeGreaterThan(0);
  });
});
