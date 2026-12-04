import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Color, PieceType } from "@/lib/chess";
import { RIVALS } from "@/lib/game";
import {
  ACCESSORIES,
  BLACK_PIECE_PALETTE,
  CHARACTER_BODIES,
  CHARACTER_FACES,
  CHARACTER_IDS,
  CHARACTERS,
  Character,
  ICON_NAMES,
  ICON_PALETTE,
  ICONS,
  Icon,
  MOODS,
  PIECE_SPRITES,
  PieceSprite,
  RIVAL_CHARACTERS,
  STAFF_CHARACTERS,
  Sprite,
  WHITE_PIECE_PALETTE,
  mirror,
  outlineGaps,
  pieceColors,
  piecePixels,
  sprite,
  spriteHalo,
  spriteKeys,
  spriteLayers,
  spritePixels,
  type Palette,
  type SpriteData,
} from "@/components/art";

const TYPES: PieceType[] = ["p", "n", "b", "r", "q", "k"];
const COLORS: Color[] = ["w", "b"];

function expectWellFormed(name: string, data: SpriteData, palette: Palette, w: number, h: number) {
  expect(data.w, `${name} width`).toBe(w);
  expect(data.h, `${name} height`).toBe(h);
  expect(data.rows, `${name} rows`).toHaveLength(h);
  for (const row of data.rows) expect(row, `${name} row`).toHaveLength(w);
  for (const key of spriteKeys(data)) expect(palette[key], `${name} key "${key}"`).toMatch(/^#[0-9a-f]{6}$/);
}

describe("sprite data", () => {
  it("pieces are 16×16, use only palette keys of both colours and are closed by their outline", () => {
    for (const type of TYPES) {
      const data = PIECE_SPRITES[type];
      expectWellFormed(`piece ${type}`, data, WHITE_PIECE_PALETTE, 16, 16);
      expectWellFormed(`piece ${type}`, data, BLACK_PIECE_PALETTE, 16, 16);
      expect(outlineGaps(data, ["o"]), `piece ${type} outline`).toEqual([]);
      // Stands on the bottom edge of its square.
      expect(data.rows[15]).toContain("o");
    }
  });

  it("icons are 12×12 and use only keys of the icon palette", () => {
    expect(ICON_NAMES).toEqual(
      expect.arrayContaining([
        "insight",
        "coin",
        "crown",
        "trophy",
        "heart",
        "heartBroken",
        "flame",
        "lock",
        "star",
        "student",
        "whistle",
        "cog",
        "speaker",
        "speakerMuted",
        "hourglass",
        "check",
        "cross",
      ]),
    );
    for (const name of ICON_NAMES) expectWellFormed(`icon ${name}`, ICONS[name], ICON_PALETTE, 12, 12);
  });

  it("character bodies, faces and accessories fit the canvas and every character's palette", () => {
    for (const type of TYPES) {
      const body = CHARACTER_BODIES[type];
      expect(body.sprite.w).toBe(24);
      expect(body.sprite.h).toBe(24);
      expect(outlineGaps(body.sprite, ["o"]), `body ${type} outline`).toEqual([]);
      // The 10×9 face lies inside the body sprite.
      expect(body.faceX + 10).toBeLessThanOrEqual(24);
      expect(body.faceY + 9).toBeLessThanOrEqual(24);
    }
    for (const id of CHARACTER_IDS) {
      const def = CHARACTERS[id];
      const body = CHARACTER_BODIES[def.piece];
      expectWellFormed(`${id} body`, body.sprite, def.palette, 24, 24);
      for (const mood of MOODS) {
        const face = CHARACTER_FACES[body.view][mood];
        expectWellFormed(`${id} ${mood} eyes`, face.eyes, def.palette, 10, 9);
        expectWellFormed(`${id} ${mood} rest`, face.rest, def.palette, 10, 9);
        if (face.shut) expectWellFormed(`${id} ${mood} shut`, face.shut, def.palette, 10, 9);
      }
      const layers = [def.accessory?.front, def.accessory?.back, def.accessory?.under];
      for (const layer of layers) if (layer) expectWellFormed(`${id} accessory`, layer, def.palette, 24, 28);
    }
    for (const accessory of Object.values(ACCESSORIES)) expect(accessory.front).toBeDefined();
  });

  it("rejects a ragged drawing", () => {
    expect(() => sprite(["ab", "a"])).toThrow(/Ragged/);
  });
});

describe("sprite helpers", () => {
  const data = sprite([".ab", "aa."]);
  const palette: Palette = { a: "#111111", b: "#222222" };

  it("builds one path per colour from horizontal runs and caches it", () => {
    const layers = spriteLayers(data, palette);
    expect(layers).toEqual([
      { color: "#111111", d: "M1 0h1v1h-1zM0 1h2v1h-2z" },
      { color: "#222222", d: "M2 0h1v1h-1z" },
    ]);
    expect(spriteLayers(data, palette)).toBe(layers);
  });

  it("lists pixels, mirrors and finds the rim and the outline gaps", () => {
    expect(spritePixels(data, palette)).toEqual([
      { x: 1, y: 0, color: "#111111" },
      { x: 2, y: 0, color: "#222222" },
      { x: 0, y: 1, color: "#111111" },
      { x: 1, y: 1, color: "#111111" },
    ]);
    expect(mirror(data).rows).toEqual(["ba.", ".aa"]);
    expect(spriteHalo(sprite(["a"]))).toBe("M0 -1h1v1h-1zM-1 0h1v1h-1zM1 0h1v1h-1zM0 1h1v1h-1z");
    expect(outlineGaps(sprite(["ooo", "obo", "ooo"]), ["o"])).toEqual([]);
    expect(outlineGaps(sprite(["ooo", "obb", "ooo"]), ["o"])).toEqual([{ x: 2, y: 1 }]);
  });

  it("gives a captured piece its own colours and pixels", () => {
    expect(pieceColors("n", "b")[0]).toBe(BLACK_PIECE_PALETTE.b);
    expect(pieceColors("q", "w")).toEqual(expect.arrayContaining(Object.values(WHITE_PIECE_PALETTE)));
    const pixels = piecePixels("p", "w");
    expect(pixels.length).toBeGreaterThan(60);
    expect(piecePixels("p", "w")).toBe(pixels);
    for (const p of pixels) expect(Object.values(WHITE_PIECE_PALETTE)).toContain(p.color);
  });
});

describe("Sprite", () => {
  it("is a crisp SVG at the given scale, hidden from assistive tech unless labelled", () => {
    const { container, rerender } = render(<Sprite sprite={ICONS.coin} palette={ICON_PALETTE} scale={3} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("width", "36");
    expect(svg).toHaveAttribute("height", "36");
    expect(svg).toHaveAttribute("viewBox", "0 0 12 12");
    expect(svg).toHaveAttribute("shape-rendering", "crispEdges");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg.querySelectorAll("path").length).toBeGreaterThan(2);

    rerender(<Sprite sprite={ICONS.coin} palette={ICON_PALETTE} label="Coin" halo="#ffffff" flip />);
    expect(screen.getByRole("img", { name: "Coin" })).not.toHaveAttribute("aria-hidden");
    expect(container.querySelector('path[fill="#ffffff"]')).toHaveAttribute("d", spriteHalo(ICONS.coin));
    expect(container.querySelector("svg > g")).toHaveAttribute("transform", "translate(12 0) scale(-1 1)");
  });
});

describe("PieceSprite", () => {
  it("renders every piece type in both colours", () => {
    for (const color of COLORS) {
      for (const type of TYPES) {
        const { container, unmount } = render(<PieceSprite type={type} color={color} />);
        const svg = container.querySelector("svg")!;
        expect(svg).toHaveAttribute("width", "32");
        const body = color === "w" ? WHITE_PIECE_PALETTE.b : BLACK_PIECE_PALETTE.b;
        expect(svg.querySelector(`path[fill="${body}"]`), `${color}${type}`).not.toBeNull();
        unmount();
      }
    }
  });

  it("takes a label and a scale", () => {
    render(<PieceSprite type="n" color="w" scale={6} label="white knight" />);
    expect(screen.getByRole("img", { name: "white knight" })).toHaveAttribute("width", "96");
  });
});

describe("Icon", () => {
  it("renders every icon name", () => {
    for (const name of ICON_NAMES) {
      const { container, unmount } = render(<Icon name={name} />);
      const svg = container.querySelector("svg")!;
      expect(svg, name).toHaveAttribute("width", "24");
      expect(svg.querySelectorAll("path").length, name).toBeGreaterThan(0);
      unmount();
    }
  });
});

describe("Character", () => {
  it("has a character for every rival and for the staff", () => {
    expect(Object.keys(RIVAL_CHARACTERS).sort()).toEqual(RIVALS.map((r) => r.id).sort());
    for (const rival of RIVALS) expect(RIVAL_CHARACTERS[rival.id].name).toBe(rival.name);
    expect(Object.keys(STAFF_CHARACTERS)).toEqual(["student", "coach", "manager"]);
    expect(RIVAL_CHARACTERS.pete.piece).toBe("p");
    expect(RIVAL_CHARACTERS.castellan.piece).toBe("r");
    expect(RIVAL_CHARACTERS.champion.piece).toBe("k");
    expect(STAFF_CHARACTERS.student.piece).toBe("p");
    expect(STAFF_CHARACTERS.coach.piece).toBe("n");
    expect(STAFF_CHARACTERS.manager.piece).toBe("b");
    // No two rivals share piece, body colour and accessory.
    const looks = RIVALS.map((r) => RIVAL_CHARACTERS[r.id]).map((d) => `${d.piece}|${d.palette.b}`);
    expect(new Set(looks).size).toBe(RIVALS.length);
  });

  it("renders every character in every mood", () => {
    for (const id of CHARACTER_IDS) {
      for (const mood of MOODS) {
        const { container, unmount } = render(<Character character={id} mood={mood} />);
        const svg = container.querySelector("svg")!;
        expect(svg, id).toHaveAttribute("width", "96");
        expect(svg).toHaveAttribute("height", "112");
        expect(svg).toHaveAttribute("data-mood", mood);
        expect(svg).toHaveAttribute("aria-hidden", "true");
        expect(svg.querySelector(`path[fill="${CHARACTERS[id].palette.b}"]`), `${id} ${mood}`).not.toBeNull();
        unmount();
      }
    }
  });

  it("blinks through CSS classes, not in the happy mood, not when switched off, not behind shades", () => {
    const { container, rerender } = render(<Character character="pete" />);
    expect(container.querySelector(".ig-eyes-open")).not.toBeNull();
    expect(container.querySelector(".ig-eyes-shut")).not.toBeNull();
    expect(container.querySelector("svg")!.style.getPropertyValue("--blink-delay")).toMatch(/^-?\d+(\.\d+)?s$/);

    rerender(<Character character="pete" mood="happy" />);
    expect(container.querySelector(".ig-eyes-open")).toBeNull();
    expect(container.querySelector(".ig-eyes-shut")).toBeNull();

    rerender(<Character character="pete" blink={false} />);
    expect(container.querySelector(".ig-eyes-open")).toBeNull();

    rerender(<Character character="queenie" />);
    expect(container.querySelector(".ig-eyes-open")).toBeNull();
  });

  it("accepts a custom definition, a label, a scale and a flip", () => {
    const golden = { ...STAFF_CHARACTERS.coach, name: "Golden Knight", accessory: undefined };
    const { container } = render(<Character character={golden} scale={2} flip label="Golden Knight" />);
    const svg = screen.getByRole("img", { name: "Golden Knight" });
    expect(svg).toHaveAttribute("width", "48");
    expect(container.querySelector("svg > g")).toHaveAttribute("transform", "translate(24 0) scale(-1 1)");
  });
});
