import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACCESSORIES,
  BLACK_PIECE_PALETTE,
  CHAIN_TILE,
  CLAMP,
  CREST_SIZE,
  FACTORY_PALETTE,
  FACTORY_PIECE_IDS,
  GOLD_HEAP,
  ICICLES,
  ICON_NAMES,
  ICON_PALETTE,
  ICONS,
  LEAGUE_CRESTS,
  MINI_PIECE_SPRITES,
  STOOL,
  WHITE_PIECE_PALETTE,
  WORKBENCH,
  WORKSHOP_ART,
  WORKSHOP_HEIGHT,
  WORKSHOP_WIDTH,
  frozenPalette,
  leagueCrest,
  outlineGaps,
  spriteKeys,
  type IconName,
  type Palette,
  type SpriteData,
} from "@/components/art";
import type { FxApi } from "@/components/fx";
import {
  BoardCoach,
  CeremonyLeagueUp,
  CeremonyMilestone,
  CeremonyMillion,
  ChainOverlay,
  CheckAlarm,
  ChipBurst,
  FACTORY_CEREMONY_MS,
  FOREMAN_CHARACTER,
  Fuse,
  HitPips,
  IceOverlay,
  MAX_ATTACKERS,
  MINI_BOARD_SIZES,
  MiniBoard,
  RecipeRow,
  Workbench,
  WorkshopSprite,
  attackersFor,
  burstWoodChips,
  carvedRows,
  celebrateFactory,
  chipsFor,
  flyGold,
  formatCount,
  litNetSquares,
  recipeText,
  walkFraction,
  workshopScale,
} from "@/components/factory/art";
import { Gallery } from "./Gallery";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.documentElement.classList.remove("reduced-motion");
});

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

const NEW_ICONS: IconName[] = [
  "tables",
  "queue",
  "clock",
  "hardHat",
  "moon",
  "brilliancy",
  "alarm",
  "ice",
  "chain",
  "swords",
  "pipFull",
  "pipEmpty",
  "coinStack",
  "coinPile",
  "chisel",
];

describe("factory sprite data", () => {
  it("adds the version 3 icons to the shared 12×12 set without dropping the old ones", () => {
    expect(ICON_NAMES).toEqual(expect.arrayContaining([...NEW_ICONS, "coin", "lock", "whistle", "flame"]));
    for (const name of NEW_ICONS) expectWellFormed(`icon ${name}`, ICONS[name], ICON_PALETTE, 12, 12);
  });

  it("draws five workshops at 20×22 with closed outlines and two working frames each", () => {
    expect(Object.keys(WORKSHOP_ART)).toEqual([...FACTORY_PIECE_IDS]);
    for (const id of FACTORY_PIECE_IDS) {
      const art = WORKSHOP_ART[id];
      expectWellFormed(`${id} base`, art.base, FACTORY_PALETTE, WORKSHOP_WIDTH, WORKSHOP_HEIGHT);
      expect(outlineGaps(art.base, ["o"]), `${id} outline`).toEqual([]);
      // Stands on the ground line.
      expect(art.base.rows[WORKSHOP_HEIGHT - 1]).toContain("o");
      expect(art.work).toHaveLength(2);
      for (const frame of art.work) expectWellFormed(`${id} frame`, frame, FACTORY_PALETTE, WORKSHOP_WIDTH, WORKSHOP_HEIGHT);
      expect(art.work[0].rows).not.toEqual(art.work[1].rows);
    }
    expect(new Set(FACTORY_PIECE_IDS.map((id) => WORKSHOP_ART[id].name)).size).toBe(5);
  });

  it("has eight 16×16 league crests and clamps the league", () => {
    expect(LEAGUE_CRESTS).toHaveLength(8);
    LEAGUE_CRESTS.forEach((crest, i) => {
      expectWellFormed(`crest ${i}`, crest, FACTORY_PALETTE, CREST_SIZE, CREST_SIZE);
      expect(crest.rows.join("")).toContain("o");
    });
    expect(new Set(LEAGUE_CRESTS.map((c) => c.rows.join("|"))).size).toBe(8);
    expect(leagueCrest(0)).toBe(LEAGUE_CRESTS[0]);
    expect(leagueCrest(8)).toBe(LEAGUE_CRESTS[7]);
    expect(leagueCrest(-2)).toBe(LEAGUE_CRESTS[0]);
    expect(leagueCrest(Number.NaN)).toBe(LEAGUE_CRESTS[0]);
  });

  it("keeps the bench, clamp, gold, chain, icicles and stool inside the factory palette", () => {
    expectWellFormed("workbench", WORKBENCH, FACTORY_PALETTE, 54, 18);
    expect(outlineGaps(WORKBENCH, ["o"])).toEqual([]);
    expectWellFormed("clamp", CLAMP, FACTORY_PALETTE, 22, 7);
    expectWellFormed("gold heap", GOLD_HEAP, FACTORY_PALETTE, 24, 14);
    expect(outlineGaps(GOLD_HEAP, ["o"])).toEqual([]);
    expectWellFormed("chain", CHAIN_TILE, FACTORY_PALETTE, 12, 8);
    expectWellFormed("icicles", ICICLES, FACTORY_PALETTE, 8, 6);
    expectWellFormed("stool", STOOL, FACTORY_PALETTE, 16, 7);
    // Seamless tiles: the chain's links continue across the tile edge.
    expect(CHAIN_TILE.rows[3][0]).not.toBe(".");
    expect(CHAIN_TILE.rows[3][11]).not.toBe(".");
    expect(ICICLES.rows[0]).toBe("oooooooo");
  });

  it("draws six 8×8 mini pieces that take both piece palettes", () => {
    for (const [type, data] of Object.entries(MINI_PIECE_SPRITES)) {
      expectWellFormed(`mini ${type}`, data, WHITE_PIECE_PALETTE, 8, 8);
      expectWellFormed(`mini ${type}`, data, BLACK_PIECE_PALETTE, 8, 8);
      expect(outlineGaps(data, ["o"]), `mini ${type} outline`).toEqual([]);
      expect(data.rows[7]).toContain("o");
    }
  });

  it("gives the foreman a hard hat on the coach's knight", () => {
    const hat = ACCESSORIES.hardHat.front;
    expectWellFormed("hard hat", hat, FOREMAN_CHARACTER.palette, 24, 28);
    expect(FOREMAN_CHARACTER.piece).toBe("n");
    expect(FOREMAN_CHARACTER.accessory).toBe(ACCESSORIES.hardHat);
  });

  it("swaps a palette to ice but keeps the ink, once per palette", () => {
    const ice = frozenPalette(FACTORY_PALETTE);
    expect(ice.o).toBe(FACTORY_PALETTE.o);
    expect(Object.keys(ice)).toEqual(Object.keys(FACTORY_PALETTE));
    for (const [key, color] of Object.entries(ice)) if (key !== "o") expect(["#ffffff", "#d6f0ff", "#8fd0ff", "#5aa8e8", "#3f78c8"]).toContain(color);
    expect(ice.w).toBe("#ffffff");
    expect(frozenPalette(FACTORY_PALETTE)).toBe(ice);
  });
});

describe("Workbench", () => {
  it("shows the piece in a clamp, the stroke bar and the carved share", () => {
    const { container } = render(<Workbench piece="rook" strokes={2} strokesNeeded={5} />);
    const root = container.firstElementChild!;
    expect(root).toHaveAttribute("data-piece", "rook");
    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByTestId("workbench-strokes").children).toHaveLength(5);
    expect(container.querySelectorAll(".ig-fa-stroke-done")).toHaveLength(2);
    expect(container.querySelector(".ig-fa-carved")).toHaveAttribute("data-rows", "6");
    expect(carvedRows(0, 3)).toBe(0);
    expect(carvedRows(3, 3)).toBe(16);
    expect(carvedRows(1, 0)).toBe(0);
    expect(screen.queryByTestId("chip-burst")).toBeNull();
    expect(screen.queryByTestId("workbench-plus")).toBeNull();
  });

  it("strikes on a new hitKey and pops +1 on a new finishedKey", () => {
    const { container, rerender } = render(<Workbench piece="pawn" strokes={0} strokesNeeded={1} hitKey={0} finishedKey={0} label="Workbench" />);
    expect(screen.getByRole("img", { name: "Workbench" })).toBeInTheDocument();
    rerender(<Workbench piece="pawn" strokes={0} strokesNeeded={1} hitKey={1} finishedKey={1} label="Workbench" />);
    expect(container.querySelector(".ig-fa-jolt")).not.toBeNull();
    expect(container.querySelector(".ig-fa-strike")).not.toBeNull();
    expect(screen.getByTestId("chip-burst").children.length).toBe(9);
    expect(screen.getByTestId("workbench-plus")).toHaveTextContent("+1");
    expect(container.querySelector(".ig-fa-finished.ig-fa-still")).toBeNull();
  });

  it("drops the chips and the jolt under reduced motion, the +1 stands still", () => {
    document.documentElement.classList.add("reduced-motion");
    const { container, rerender } = render(<Workbench piece="queen" strokes={3} strokesNeeded={9} hitKey="a" finishedKey="a" />);
    rerender(<Workbench piece="queen" strokes={4} strokesNeeded={9} hitKey="b" finishedKey="b" finishedText="+2" />);
    expect(screen.queryByTestId("chip-burst")).toBeNull();
    expect(container.querySelector(".ig-fa-jolt")).toBeNull();
    expect(container.querySelector(".ig-fa-finished.ig-fa-still")).not.toBeNull();
    expect(screen.getByTestId("workbench-plus")).toHaveTextContent("+2");
  });
});

describe("WorkshopSprite", () => {
  it("snaps to whole scales and animates two frames while working", () => {
    expect(workshopScale(40)).toBe(2);
    expect(workshopScale(64)).toBe(3);
    expect(workshopScale(5)).toBe(1);
    for (const piece of FACTORY_PIECE_IDS) {
      const { container, unmount } = render(<WorkshopSprite piece={piece} size={64} working label={WORKSHOP_ART[piece].name} />);
      const root = screen.getByRole("img", { name: WORKSHOP_ART[piece].name });
      expect(root).toHaveAttribute("data-working", "true");
      expect(container.querySelector("svg")).toHaveAttribute("width", "60");
      expect(container.querySelector("svg")).toHaveAttribute("height", "66");
      expect(container.querySelector(".ig-fa-frame-a")).not.toBeNull();
      expect(container.querySelector(".ig-fa-frame-b")).not.toBeNull();
      unmount();
    }
  });

  it("ices over when frozen (no work frames) and shakes on a new shakeKey", () => {
    const { container, rerender } = render(<WorkshopSprite piece="knight" frozen working shakeKey={0} />);
    expect(container.firstElementChild).toHaveAttribute("data-frozen", "true");
    expect(container.querySelector(".ig-fa-frame-a")).toBeNull();
    expect(screen.getByTestId("ice-overlay")).toBeInTheDocument();
    expect(container.querySelector(`path[fill="${FACTORY_PALETTE.r}"]`)).toBeNull();
    expect(container.querySelector(".ig-fa-shake")).toBeNull();
    rerender(<WorkshopSprite piece="knight" frozen working shakeKey={1} />);
    expect(container.querySelector(".ig-fa-shake")).not.toBeNull();
  });

  it("stands still without work", () => {
    const { container } = render(<WorkshopSprite piece="queen" />);
    expect(container.firstElementChild).not.toHaveAttribute("data-working");
    expect(container.querySelector(".ig-fa-frame-a")).toBeNull();
    expect(container.querySelector(`path[fill="${FACTORY_PALETTE.P}"]`)).not.toBeNull();
  });
});

describe("MiniBoard", () => {
  const army = { pawn: 6, knight: 2, bishop: 1, rook: 1, queen: 1 };

  it("picks at most seven attackers, one of each kind first", () => {
    expect(attackersFor({ pawn: 2 })).toEqual(["p", "p"]);
    expect(attackersFor(army)).toEqual(["q", "r", "b", "n", "p", "n", "p"]);
    expect(attackersFor({ pawn: 16, knight: 4, bishop: 4, rook: 4, queen: 2 })).toHaveLength(MAX_ATTACKERS);
    expect(attackersFor({})).toEqual([]);
  });

  it("walks the attackers in and closes the net with the progress", () => {
    expect(walkFraction(0, 0)).toBe(0);
    expect(walkFraction(1, 6)).toBe(1);
    expect(walkFraction(0.35, 0)).toBeCloseTo(0.5);
    expect(litNetSquares(0)).toBe(0);
    expect(litNetSquares(0.5)).toBe(4);
    expect(litNetSquares(1)).toBe(7);
    expect(litNetSquares(Number.NaN)).toBe(0);
  });

  it("renders every size at progress 0, 0.5 and 1", () => {
    for (const size of MINI_BOARD_SIZES) {
      for (const progress of [0, 0.5, 1]) {
        const { container, unmount } = render(<MiniBoard size={size} league={4} recipe={army} progress={progress} />);
        const root = container.firstElementChild as HTMLElement;
        expect(root.style.width).toBe(`${size}px`);
        expect(root).toHaveAttribute("data-progress", String(progress * 100));
        expect(container.querySelectorAll(".ig-fa-mb-piece")).toHaveLength(7);
        expect(container.querySelectorAll(".ig-fa-mb-net-on")).toHaveLength(litNetSquares(progress));
        expect(container.querySelector("[data-league]")).toHaveAttribute("data-league", "4");
        unmount();
      }
    }
  });

  it("moves an attacker only through its transform", () => {
    const { container, rerender } = render(<MiniBoard size={144} league={0} recipe={{ pawn: 2 }} progress={0} />);
    const before = (container.querySelector(".ig-fa-mb-piece") as HTMLElement).style.transform;
    rerender(<MiniBoard size={144} league={0} recipe={{ pawn: 2 }} progress={1} />);
    const after = (container.querySelector(".ig-fa-mb-piece") as HTMLElement).style.transform;
    expect(before).toMatch(/^translate\(\d+px, \d+px\)$/);
    expect(after).not.toBe(before);
  });

  it("plays the mate on a new mateKey: topple and CHECKMATE! at 240, MATE when small", () => {
    const { container, rerender } = render(<MiniBoard size={240} league={1} recipe={army} mateKey={3} />);
    expect(screen.queryByTestId("mini-mate")).toBeNull();
    rerender(<MiniBoard size={240} league={1} recipe={army} mateKey={4} />);
    expect(screen.getByTestId("mini-mate")).toHaveTextContent("CHECKMATE!");
    expect(container.querySelector(".ig-fa-mb-topple")).not.toBeNull();
    expect(container.querySelector(".ig-fa-mb-flash")).not.toBeNull();
    rerender(<MiniBoard size={96} league={1} recipe={army} mateKey={5} />);
    expect(screen.getByTestId("mini-mate")).toHaveTextContent("MATE");
    expect(screen.getByTestId("mini-mate")).not.toHaveTextContent("CHECKMATE!");
  });

  it("greys and chains at the gate, shows the Brilliancy badge, bobs when idle", () => {
    const { container, rerender } = render(<MiniBoard league={2} recipe={army} dimmed chained label="Board 1" />);
    expect(screen.getByRole("img", { name: "Board 1" })).toHaveClass("ig-fa-mb-dim");
    expect(screen.getByTestId("chain-overlay")).toBeInTheDocument();
    rerender(<MiniBoard league={2} recipe={army} brilliancy idle />);
    expect(screen.getByTestId("mini-brilliancy")).toBeInTheDocument();
    expect(screen.queryByTestId("chain-overlay")).toBeNull();
    expect(screen.getByTestId("mini-king")).toHaveClass("ig-fa-mb-bob");
    rerender(<MiniBoard league={2} recipe={army} progress={1} />);
    expect(screen.getByTestId("mini-king")).toHaveClass("ig-fa-mb-tremble");
    expect(container.querySelector(".ig-fa-mb-dim")).toBeNull();
  });

  it("keeps the king up and the stamp still under reduced motion", () => {
    document.documentElement.classList.add("reduced-motion");
    const { container, rerender } = render(<MiniBoard size={144} league={1} recipe={army} mateKey={0} />);
    rerender(<MiniBoard size={144} league={1} recipe={army} mateKey={1} />);
    expect(container.querySelector(".ig-fa-mb-topple")).toBeNull();
    expect(container.querySelector(".ig-fa-mb-flash")).toBeNull();
    expect(screen.getByTestId("mini-mate")).toHaveClass("ig-fa-still");
  });

  it("follows the reduced-motion setting while mounted", async () => {
    const { container, rerender } = render(<MiniBoard size={144} league={1} recipe={army} mateKey={0} />);
    await act(async () => {
      document.documentElement.classList.add("reduced-motion");
    });
    rerender(<MiniBoard size={144} league={1} recipe={army} mateKey={1} />);
    expect(container.querySelector(".ig-fa-mb-topple")).toBeNull();
  });
});

describe("RecipeRow", () => {
  it("lists the pieces with counts and marks the missing ones", () => {
    const { container } = render(<RecipeRow recipe={{ pawn: 4, knight: 1, bishop: 1, rook: 0 }} missing={["bishop"]} />);
    const row = screen.getByRole("img", { name: "4 pawns, 1 knight, 1 bishop; missing bishops" });
    expect(row.children).toHaveLength(3);
    expect(container.querySelector('[data-piece="bishop"]')).toHaveAttribute("data-missing", "true");
    expect(container.querySelector('[data-piece="pawn"]')).not.toHaveAttribute("data-missing");
    expect(container.querySelector('[data-piece="pawn"]')).toHaveTextContent("4×");
    expect(recipeText({ pawn: 16, queen: 2 })).toBe("16 pawns, 2 queens");
  });

  it("takes a scale", () => {
    const { container } = render(<RecipeRow recipe={{ queen: 1 }} scale={2} />);
    expect(container.querySelector("svg")).toHaveAttribute("width", "32");
  });
});

describe("HitPips", () => {
  it("shows full and empty pips, cracks on a hit and pops on a heal", () => {
    const { container, rerender } = render(<HitPips total={5} left={3} hitKey={0} healKey={0} />);
    expect(screen.getByRole("meter", { name: "Boss hits left" })).toHaveAttribute("aria-valuenow", "3");
    expect(container.querySelectorAll("[data-full]")).toHaveLength(3);
    expect(container.querySelectorAll(".ig-fa-pip")).toHaveLength(5);
    rerender(<HitPips total={5} left={2} hitKey={1} healKey={0} />);
    expect(container.querySelectorAll(".ig-fa-pip")[2]).toHaveClass("ig-fa-pip-hit");
    rerender(<HitPips total={5} left={3} hitKey={1} healKey={1} />);
    expect(container.querySelectorAll(".ig-fa-pip")[2]).toHaveClass("ig-fa-pip-heal");
    rerender(<HitPips total={5} left={9} />);
    expect(container.querySelectorAll("[data-full]")).toHaveLength(5);
  });
});

describe("Fuse", () => {
  it("reuses the duel fuse: rope width, urgent colour, spark only while burning", () => {
    const { container, rerender } = render(<Fuse fraction={0.4} />);
    const bar = screen.getByRole("progressbar", { name: "Time left" });
    expect(bar).toHaveClass("ig-duel-fuse");
    expect(bar).toHaveAttribute("aria-valuenow", "40");
    expect((container.querySelector(".ig-duel-fuse-rope") as HTMLElement).style.width).toBe("40%");
    expect(container.querySelector(".ig-duel-fuse-spark")).not.toBeNull();
    rerender(<Fuse fraction={0} urgent label="Puzzle time" />);
    expect(screen.getByRole("progressbar", { name: "Puzzle time" })).toHaveClass("ig-duel-fuse-low");
    expect(container.querySelector(".ig-duel-fuse-spark")).toBeNull();
    rerender(<Fuse fraction={7} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  });
});

describe("CheckAlarm", () => {
  it("draws nothing while inactive and the stamp with the block time while active", () => {
    const { container, rerender } = render(<CheckAlarm active={false} msLeft={2500} totalMs={2500} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CheckAlarm active msLeft={1250} totalMs={2500} position="absolute" />);
    expect(screen.getByRole("alert")).toHaveTextContent("CHECK!");
    expect(screen.getByRole("alert")).toHaveClass("ig-fa-alarm-absolute");
    expect(screen.getByRole("progressbar", { name: "Time to block" })).toHaveAttribute("aria-valuenow", "50");
    expect((container.querySelector(".ig-fa-alarm-bar-fill") as HTMLElement).style.transform).toBe("scaleX(0.5)");
    rerender(<CheckAlarm active msLeft={100} totalMs={0} />);
    expect(screen.getByRole("alert")).toHaveClass("ig-fa-alarm-fixed");
  });
});

describe("overlays and chips", () => {
  it("lays ice and a chain over a box", () => {
    const { container, rerender } = render(<IceOverlay />);
    expect(container.querySelector(".ig-fa-ice-glaze")).not.toBeNull();
    expect(container.querySelectorAll(".ig-fa-ice-crystal")).toHaveLength(2);
    expect(container.querySelector("pattern")).not.toBeNull();
    rerender(<IceOverlay glaze={false} icicles={false} crystals={false} />);
    expect(container.querySelector(".ig-fa-ice-glaze")).toBeNull();
    expect(container.querySelector("pattern")).toBeNull();
    const chain = render(<ChainOverlay scale={3} />);
    const rect = chain.container.querySelector("rect")!;
    expect(rect.getAttribute("fill")).toMatch(/^url\(#ig-strip-[\w-]+\)$/);
    expect(chain.container.querySelector("pattern")).toHaveAttribute("width", "36");
    expect(chain.container.querySelectorAll("svg")).toHaveLength(2);
  });

  it("throws chips only on a changed key, the same chips for the same key", () => {
    const { rerender } = render(<ChipBurst burstKey={0} x={10} y={20} />);
    expect(screen.queryByTestId("chip-burst")).toBeNull();
    rerender(<ChipBurst burstKey={1} x={10} y={20} count={5} side={1} />);
    expect(screen.getByTestId("chip-burst").children).toHaveLength(5);
    expect(chipsFor(7, 6, ["#000000"], 0)).toEqual(chipsFor(7, 6, ["#000000"], 0));
    expect(chipsFor(7, 40, ["#000000"], 1)).toHaveLength(16);
    for (const chip of chipsFor(3, 8, ["#111111"], -1)) expect(chip.dx).toBeLessThan(0);
  });
});

describe("BoardCoach", () => {
  it("seats the coach on a stool, the foreman wears his hard hat, a benched coach is grey", () => {
    const { container, rerender } = render(<BoardCoach label="Coach" />);
    expect(screen.getByRole("img", { name: "Coach" })).toHaveAttribute("data-seated", "true");
    expect(container.querySelector(".ig-fa-coach-stool")).not.toBeNull();
    expect(container.querySelector('[data-character="Coach"]')).not.toBeNull();
    rerender(<BoardCoach kind="foreman" seated={false} />);
    expect(container.querySelector(".ig-fa-coach-stool")).toBeNull();
    expect(container.querySelector('[data-character="Foreman"]')).not.toBeNull();
    expect(container.querySelector(`path[fill="${FOREMAN_CHARACTER.palette.B}"]`)).not.toBeNull();
    rerender(<BoardCoach benched />);
    expect(container.firstElementChild).toHaveClass("ig-grey");
    expect(container.querySelector('[data-mood="sad"]')).not.toBeNull();
  });
});

describe("ceremonies", () => {
  it("LEAGUE UP names the league, shows at most three unlocks and the crest", () => {
    for (const still of [true, false]) {
      const { container, unmount } = render(
        <CeremonyLeagueUp league={2} leagueName="Local Club" unlocks={["Rook", "Board 4", "Coaches", "Extra"]} bossId="bianca" still={still} />,
      );
      expect(screen.getByText("Local Club")).toBeInTheDocument();
      expect(screen.getByText("League up")).toBeInTheDocument();
      expect(container.querySelectorAll("li")).toHaveLength(3);
      expect(screen.getByRole("img", { name: "Local Club crest" })).toBeInTheDocument();
      expect(container.querySelector(".ig-cer-unroll") === null).toBe(still);
      unmount();
    }
  });

  it("milestones and ONE MILLION show their counts", () => {
    render(<CeremonyMilestone value={10_000} detail="Nice" still={false} />);
    expect(screen.getByText("10,000")).toBeInTheDocument();
    expect(screen.getByText("Nice")).toBeInTheDocument();
    const { container } = render(<CeremonyMillion still />);
    expect(screen.getByText("1,000,000")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "The Champion, toppled" })).toBeInTheDocument();
    expect(container.querySelector(".ig-fa-cer-toppled")).not.toBeNull();
    expect(formatCount(1234.9)).toBe("1,234");
    expect(formatCount(-5)).toBe("0");
  });
});

describe("FX helpers", () => {
  it("bursts wood chips and flies gold through the FX layer", () => {
    const fx = fakeFx();
    burstWoodChips(fx, { x: 1, y: 2 });
    expect(fx.burst).toHaveBeenCalledWith({ x: 1, y: 2 }, "capture", expect.objectContaining({ count: 14 }));
    const onDone = vi.fn();
    flyGold(fx, { x: 0, y: 0 }, undefined, 30, { onDone });
    expect(fx.coins).toHaveBeenCalledWith({ x: 0, y: 0 }, "[data-gold-counter]", 8, { onDone });
  });

  it("plays the ceremony particles on timers and cancels them", () => {
    vi.useFakeTimers();
    const fx = fakeFx();
    const stop = celebrateFactory("million", fx);
    expect(fx.flash).toHaveBeenCalledTimes(1);
    expect(fx.shake).toHaveBeenCalledWith(3);
    vi.advanceTimersByTime(FACTORY_CEREMONY_MS.million);
    expect(fx.burst.mock.calls.length).toBe(5);
    const fx2 = fakeFx();
    const stop2 = celebrateFactory("leagueUp", fx2);
    stop2();
    vi.advanceTimersByTime(5000);
    expect(fx2.burst).not.toHaveBeenCalled();
    stop();
    celebrateFactory("milestone", fx2);
    vi.advanceTimersByTime(1000);
    expect(fx2.burst).toHaveBeenCalledTimes(1);
  });
});

describe("Gallery", () => {
  it("renders every section", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { container } = render(<Gallery />);
    for (const id of ["icons", "crests", "gold", "workshops", "workbench", "miniboard", "recipe", "pips", "alarm", "overlays", "coach", "fx", "ceremonies"]) {
      expect(container.querySelector(`[data-gallery="${id}"]`), id).not.toBeNull();
    }
  });
});
