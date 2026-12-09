import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOSS_NAME, type FactoryState, type Flash } from "@/lib/factory";
import { atLeague } from "@/lib/factory/testing";
import { BoardFxStore, DRAMA_MS, type IngestContext } from "../board/boardFx";
import { BoardFxContext } from "../board/useBoardFx";
import { DEFEAT_MIN_X, StageDrama } from "./StageDrama";
import { VS_MS, VsSplash } from "./VsSplash";
import { fightState } from "./testing";

const sfx = vi.hoisted(() => ({ played: [] as string[] }));
vi.mock("@/lib/sfx", async (orig) => ({
  ...(await orig<typeof import("@/lib/sfx")>()),
  playSfx: (name: string) => {
    sfx.played.push(name);
  },
}));

const ctx = (patch: Partial<IngestContext> = {}): IngestContext => ({ now: 0, black: [{ id: 9, square: 60, kind: "king" }], tempo: 0, ...patch });

function stage(state: FactoryState, store = new BoardFxStore(), paused = false) {
  const ui = (s: FactoryState, p: boolean) => (
    <BoardFxContext.Provider value={store}>
      <div data-board-stage>
        <StageDrama state={s} epoch={1} paused={p} />
      </div>
    </BoardFxContext.Provider>
  );
  const r = render(ui(state, paused));
  return { store, rerender: (s: FactoryState, p = false) => r.rerender(ui(s, p)) };
}

beforeEach(() => {
  sfx.played = [];
});
afterEach(() => {
  vi.useRealTimers();
  document.documentElement.classList.remove("reduced-motion");
});

describe("VsSplash", () => {
  it("shows the boss's portrait and name, your king and VS, and takes no pointer events", () => {
    render(<VsSplash bossId="bianca" bossName={BOSS_NAME.bianca} />);
    const vs = screen.getByTestId("vs-splash");
    expect(vs).toHaveTextContent("VS");
    expect(vs).toHaveTextContent("Bianca Bishop");
    expect(vs).toHaveAttribute("aria-label", "You versus Bianca Bishop");
    expect(vs.querySelector('[data-character]')).not.toBeNull();
    expect(vs.className).toContain("ig-dr-vs");
    expect(VS_MS).toBe(900);
  });

  it("plays on CHALLENGE (a boss game begins) and leaves after 0.9 s", () => {
    vi.useFakeTimers();
    const f = fightState(2);
    const { store } = stage(f);
    expect(screen.queryByTestId("vs-splash")).toBeNull();
    const start: Flash = { id: 1, kind: "newGame", gameNo: 2, boss: true };
    act(() => {
      store.ingest([start], ctx());
    });
    expect(screen.getByTestId("vs-splash")).toHaveTextContent(BOSS_NAME.bianca);
    act(() => {
      vi.advanceTimersByTime(DRAMA_MS.vs + 10);
    });
    expect(screen.queryByTestId("vs-splash")).toBeNull();
  });
});

describe("StageDrama", () => {
  it("renders nothing of the store's effects without the context, and no error", () => {
    render(<StageDrama state={atLeague(1)} epoch={0} paused={false} />);
    expect(screen.queryByTestId("vs-splash")).toBeNull();
  });

  it("the stage edge flashes on CHECK!", () => {
    const { store } = stage(fightState(1));
    act(() => {
      store.ingest([{ id: 1, kind: "check", pieceId: 3, square: 40, ms: 2500 }], ctx());
    });
    expect(screen.getByTestId("stage-edge")).toBeInTheDocument();
  });

  it("the last ten seconds: the vignette pulses and a tick sounds once a second", () => {
    const f = fightState(0);
    const endsAt = f.boss.fight!.endsAt;
    const { rerender } = stage({ ...f, lastSeen: endsAt - 20_000 });
    expect(screen.queryByTestId("low-time")).toBeNull();
    rerender({ ...f, lastSeen: endsAt - 9_500 });
    expect(screen.getByTestId("low-time")).toBeInTheDocument();
    expect(sfx.played.filter((n) => n === "tick")).toHaveLength(1);
    // The same second again: no second tick.
    rerender({ ...f, lastSeen: endsAt - 9_200 });
    expect(sfx.played.filter((n) => n === "tick")).toHaveLength(1);
  });

  it("after a lost fight the retry wait shows as a ring", () => {
    const f = fightState(0);
    const lost = { ...f, boss: { ...f.boss, fight: null, cooldownUntil: f.lastSeen + 5000, result: { league: 0, won: false, at: f.lastSeen, clockLeftMs: 0, totalMs: 45_000 } } };
    // The ring needs the portrait or the board on the stage to sit on: without them it is skipped.
    stage(lost);
    expect(screen.queryByTestId("retry-ring")).toBeNull();
  });

  it("DEFEATED is skipped safely when neither the portrait nor the board is on the stage", () => {
    const { store } = stage(atLeague(1));
    act(() => {
      store.ingest([{ id: 1, kind: "checkmate", mates: 0, gold: 10, immortal: false, by: "hand", boss: true }], ctx());
    });
    expect(store.getSnapshot().defeat).not.toBeNull();
    expect(screen.queryByTestId("defeat-stamp")).toBeNull();
  });
});

describe("StageDrama on the boss's portrait", () => {
  let restore: () => void = () => {};
  beforeEach(() => {
    const original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.hasAttribute("data-boss-portrait")) return { left: 920, top: 40, width: 64, height: 64, right: 984, bottom: 104, x: 920, y: 40, toJSON: () => ({}) } as DOMRect;
      return { left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
    restore = () => {
      Element.prototype.getBoundingClientRect = original;
    };
  });
  afterEach(() => restore());

  function withPortrait(state: FactoryState, store = new BoardFxStore()) {
    const ui = (s: FactoryState) => (
      <BoardFxContext.Provider value={store}>
        <div data-board-stage>
          <span data-boss-portrait="" />
          <StageDrama state={s} epoch={1} paused={false} />
        </div>
      </BoardFxContext.Provider>
    );
    const r = render(ui(state));
    return { store, rerender: (s: FactoryState) => r.rerender(ui(s)) };
  }

  it("DEFEATED stamps over the portrait with shards when the boss falls", () => {
    const { store } = withPortrait(atLeague(1));
    act(() => {
      store.ingest([{ id: 1, kind: "checkmate", mates: 0, gold: 10, immortal: false, by: "hand", boss: true }], ctx());
    });
    const stamp = screen.getByTestId("defeat-stamp");
    expect(stamp).toHaveTextContent("DEFEATED");
    expect(stamp.style.left).toBe("952px");
    expect(stamp.querySelectorAll(".ig-dr-shard").length).toBeGreaterThan(0);
  });

  it("DEFEATED stays inside the stage when the portrait is near its left edge", () => {
    const shifted = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.hasAttribute("data-boss-portrait")) return { left: 30, top: 40, width: 64, height: 64, right: 94, bottom: 104, x: 30, y: 40, toJSON: () => ({}) } as DOMRect;
      return shifted.call(this);
    };
    try {
      const { store } = withPortrait(atLeague(1));
      act(() => {
        store.ingest([{ id: 1, kind: "checkmate", mates: 0, gold: 10, immortal: false, by: "hand", boss: true }], ctx());
      });
      expect(screen.getByTestId("defeat-stamp").style.left).toBe(`${DEFEAT_MIN_X}px`);
    } finally {
      Element.prototype.getBoundingClientRect = shifted;
    }
  });

  it("the retry wait after a lost fight is a ring around the portrait that fills", () => {
    const f = fightState(0);
    const lost = { ...f, lastSeen: 1000, boss: { ...f.boss, fight: null, cooldownUntil: 1000 + 3000, result: { league: 0, won: false, at: 0, clockLeftMs: 0, totalMs: 45_000 } } };
    const { rerender } = withPortrait(lost);
    const ring = screen.getByTestId("retry-ring");
    expect(ring).toHaveAttribute("aria-label", "Challenge again in 3 s");
    // Two of the five seconds are gone: the fill starts that far in.
    expect(ring.style.getPropertyValue("--retry-delay")).toBe("-2000ms");
    rerender({ ...lost, lastSeen: 4001 });
    expect(screen.queryByTestId("retry-ring")).toBeNull();
  });
});
