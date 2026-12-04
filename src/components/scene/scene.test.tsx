import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BLITZ_MS, createInitialState, goldenRewards, rivalById, type Toast } from "@/lib/game";
import { playSfx } from "@/lib/sfx";
import { BlitzChip } from "./BlitzChip";
import { CeremonyLayer } from "./CeremonyLayer";
import { CEREMONY_MS, ceremoniesFromToasts, enqueue, isBlocking, type CeremonyItem } from "./ceremonies";
import { GOLDEN_HOPS, GOLDEN_MIN_GAP_MS, GOLDEN_STEP_MS, GoldenKnight, chooseReward, knightRoute } from "./GoldenKnight";

vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

const settings = createInitialState(0).settings;
const KNIGHT = { name: "Golden Knight: click for a bonus" };
const PETE_TITLE = rivalById("pete")!.title;
const BIANCA_TITLE = rivalById("bianca")!.title;
const CHAMPION_TITLE = rivalById("champion")!.title;

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(playSfx).mockClear();
  document.documentElement.classList.remove("reduced-motion");
});
afterEach(() => {
  vi.useRealTimers();
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("knightRoute", () => {
  it("jumps like a knight, always forward, from the edge to outside the window", () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let run = 0; run < 20; run++) {
      const route = knightRoute(rng, 1280, 720);
      expect(route).toHaveLength(GOLDEN_HOPS + 1);
      const dir = Math.sign(route[1].x - route[0].x);
      const first = route[0].x;
      const last = route[route.length - 1].x;
      expect(dir === 1 ? last >= 1280 : last <= -64).toBe(true);
      expect(dir === 1 ? first : first + 64).toBeGreaterThanOrEqual(dir === 1 ? 0 : 1280);
      for (let i = 1; i < route.length; i++) {
        expect(Math.sign(route[i].x - route[i - 1].x)).toBe(dir);
        expect(route[i].y).toBeGreaterThanOrEqual(0);
        expect(route[i].y).toBeLessThanOrEqual(720 - 64);
      }
    }
  });
});

describe("GoldenKnight", () => {
  const base = {
    settings,
    lumpAmount: 1234,
    firstDelayMs: 1000,
    rng: () => 0.25,
  };

  it("appears after the first delay of play and leaves after 12 s", () => {
    render(<GoldenKnight {...base} active dispatch={vi.fn()} />);
    advance(1000 - GOLDEN_STEP_MS);
    expect(screen.queryByRole("button", KNIGHT)).toBeNull();
    advance(GOLDEN_STEP_MS);
    expect(screen.getByRole("button", KNIGHT)).toBeInTheDocument();
    advance(11_000);
    expect(screen.getByRole("button", KNIGHT)).toBeInTheDocument();
    advance(1000);
    expect(screen.queryByRole("button", KNIGHT)).toBeNull();
    // The next one comes 3 to 6 minutes of play later (rng 0.25: 3 min 45 s).
    advance(GOLDEN_MIN_GAP_MS);
    expect(screen.queryByRole("button", KNIGHT)).toBeNull();
    advance(45_000);
    expect(screen.getByRole("button", KNIGHT)).toBeInTheDocument();
  });

  it("does not count time or show while paused, and a visible knight leaves when play pauses", () => {
    const { rerender } = render(<GoldenKnight {...base} active={false} dispatch={vi.fn()} />);
    advance(60_000);
    expect(screen.queryByRole("button", KNIGHT)).toBeNull();
    rerender(<GoldenKnight {...base} active dispatch={vi.fn()} />);
    advance(1000);
    expect(screen.getByRole("button", KNIGHT)).toBeInTheDocument();
    rerender(<GoldenKnight {...base} active={false} dispatch={vi.fn()} />);
    advance(GOLDEN_STEP_MS);
    expect(screen.queryByRole("button", KNIGHT)).toBeNull();
  });

  it("stays away while any dialog is open", () => {
    const dialog = document.createElement("div");
    dialog.setAttribute("aria-modal", "true");
    document.body.appendChild(dialog);
    render(<GoldenKnight {...base} active dispatch={vi.fn()} />);
    advance(5000);
    expect(screen.queryByRole("button", KNIGHT)).toBeNull();
    dialog.remove();
    advance(1000);
    expect(screen.getByRole("button", KNIGHT)).toBeInTheDocument();
  });

  it.each(["blitz", "lump"] as const)("a click dispatches the %s reward, plays the sound and leaves", (reward) => {
    const dispatch = vi.fn();
    render(<GoldenKnight {...base} active dispatch={dispatch} pickReward={() => reward} now={() => 777} />);
    advance(1000);
    fireEvent.click(screen.getByRole("button", KNIGHT));
    expect(dispatch).toHaveBeenCalledWith({ type: "goldenKnight", reward, now: 777 });
    expect(playSfx).toHaveBeenCalledWith("golden", settings);
    expect(screen.queryByRole("button", KNIGHT)).toBeNull();
  });

  it.each([
    [0.1, "blitz"],
    [0.9, "lump"],
  ])("picks the reward 50/50 from the RNG (%s gives %s)", (value, reward) => {
    const dispatch = vi.fn();
    render(<GoldenKnight {...base} active dispatch={dispatch} rng={() => value} />);
    advance(1000);
    fireEvent.click(screen.getByRole("button", KNIGHT));
    expect(dispatch.mock.calls[0][0].reward).toBe(reward);
  });

  it("a fresh game producing 0/s always gets the lump: Blitz would be worth nothing", () => {
    const fresh = createInitialState(0);
    const rewards = goldenRewards(fresh);
    for (const value of [0, 0.1, 0.49, 0.9]) {
      const dispatch = vi.fn();
      const { unmount } = render(<GoldenKnight {...base} rewards={rewards} active dispatch={dispatch} rng={() => value} />);
      advance(1000);
      fireEvent.click(screen.getByRole("button", KNIGHT));
      expect(dispatch.mock.calls[0][0].reward).toBe("lump");
      unmount();
    }
    // An injected pick outside the worthwhile rewards falls back to them as well.
    const dispatch = vi.fn();
    render(<GoldenKnight {...base} rewards={["lump"]} active dispatch={dispatch} pickReward={() => "blitz"} />);
    advance(1000);
    fireEvent.click(screen.getByRole("button", KNIGHT));
    expect(dispatch.mock.calls[0][0].reward).toBe("lump");
  });

  it("chooseReward picks with equal odds from the rewards it is given", () => {
    expect(chooseReward(["blitz", "lump"], () => 0)).toBe("blitz");
    expect(chooseReward(["blitz", "lump"], () => 0.4999)).toBe("blitz");
    expect(chooseReward(["blitz", "lump"], () => 0.5)).toBe("lump");
    expect(chooseReward(["blitz", "lump"], () => 1)).toBe("lump");
    expect(chooseReward(["lump"], () => 0)).toBe("lump");
    expect(chooseReward([], () => 0)).toBe("lump");
    expect(chooseReward(["blitz", "lump"], () => 0, (r) => r[1])).toBe("lump");
  });

  it("hops along its route; with reduced motion it stands still and blinks", () => {
    const { unmount } = render(<GoldenKnight {...base} active dispatch={vi.fn()} />);
    advance(1000);
    const knight = screen.getByRole("button", KNIGHT);
    expect(knight).toHaveAttribute("data-hop", "0");
    advance(2000);
    expect(Number(knight.getAttribute("data-hop"))).toBeGreaterThan(0);
    unmount();
    render(<GoldenKnight {...base} settings={{ ...settings, reducedMotion: true }} active dispatch={vi.fn()} />);
    advance(1000);
    const still = screen.getByRole("button", KNIGHT);
    expect(still.querySelector(".ig-golden-blink")).not.toBeNull();
    advance(5000);
    expect(still).toHaveAttribute("data-hop", "0");
  });
});

describe("BlitzChip", () => {
  it("shows the multiplier, the seconds left and a bar that shrinks", () => {
    const { rerender } = render(<BlitzChip remainingMs={BLITZ_MS} />);
    const chip = screen.getByTestId("blitz-chip");
    expect(chip).toHaveTextContent("BLITZ ×7");
    expect(chip).toHaveTextContent("30s");
    expect(chip.querySelector<HTMLElement>(".ig-bar-fill")!.style.transform).toBe("scaleX(1)");
    rerender(<BlitzChip remainingMs={7_500} />);
    expect(chip).toHaveTextContent("8s");
    expect(chip.querySelector<HTMLElement>(".ig-bar-fill")!.style.transform).toBe("scaleX(0.25)");
    rerender(<BlitzChip remainingMs={0} />);
    expect(screen.queryByTestId("blitz-chip")).toBeNull();
  });
});

// ---------------------------------------------------------------- ceremonies

let toastId = 1;
function toast(kind: Toast["kind"], refId: string, text = "x", detail?: string): Toast {
  return { id: toastId++, kind, refId, text, ...(detail ? { detail } : {}) };
}

describe("ceremoniesFromToasts / enqueue", () => {
  it("turns a title, Promotion and achievements into ceremonies in that order", () => {
    const items = ceremoniesFromToasts([
      toast("achievement", "first-solve"),
      toast("title", "pete", `Title won: ${PETE_TITLE}`),
      toast("achievement", "title-1"),
      toast("achievement", "solves-10"),
      toast("promotion", "promotion", "Promotion! +3 Crowns"),
    ]);
    expect(items.map((i) => i.kind)).toEqual(["title", "promotion", "achievement"]);
    expect(items[0]).toMatchObject({ title: PETE_TITLE, rivalName: "Pete the Pawn-Pusher", conceded: false });
    // The title's own achievement is left to its toast; the rest share one medal.
    expect(items[2]).toMatchObject({ names: ["First Move", "Getting the Hang of It"] });
  });

  it("the Club Champion becomes one champion ceremony; conceding rivals one title", () => {
    const champ = ceremoniesFromToasts([
      toast("title", "champion"),
      toast("victory", "champion"),
      toast("achievement", "world-champion"),
    ]);
    expect(champ).toEqual([expect.objectContaining({ kind: "champion", title: CHAMPION_TITLE })]);
    const conceded = ceremoniesFromToasts([
      toast("title", "pete", "x", "Pete the Pawn-Pusher conceded. All production ×2."),
      toast("title", "bianca", "x", "Bianca Bishop conceded. All production ×2."),
    ]);
    expect(conceded).toEqual([expect.objectContaining({ kind: "title", rivalId: "bianca", conceded: true })]);
  });

  it("checkmate milestones: a mission medal below 100,000, MISSION COMPLETE at it; their achievements are not repeated", () => {
    const medal = ceremoniesFromToasts([
      toast("mission", "1", "Your first checkmate!", "Student production +10 %."),
      toast("achievement", "first-checkmate"),
      toast("achievement", "first-solve"),
    ]);
    expect(medal.map((i) => i.kind)).toEqual(["mission", "achievement"]);
    expect(medal[0]).toMatchObject({ milestone: 1, text: "Your first checkmate!", detail: "Student production +10 %." });
    expect(medal[1]).toMatchObject({ names: ["First Move"] });
    expect(isBlocking(medal[0])).toBe(false);
    const done = ceremoniesFromToasts([
      toast("title", "pete"),
      toast("mission", "100000", "Mission complete: 100,000 checkmates!"),
      toast("achievement", "checkmates-100000"),
    ]);
    expect(done.map((i) => i.kind)).toEqual(["title", "missionComplete"]);
    expect(isBlocking(done[1])).toBe(true);
  });

  it("queues without stacking and merges waiting achievement medals", () => {
    const medal = (key: string, name: string): CeremonyItem => ({ kind: "achievement", key, names: [name] });
    const title: CeremonyItem = { kind: "title", key: "t", rivalId: "pete", title: "Club Rookie", rivalName: "Pete", conceded: false };
    let q = enqueue([], [medal("a", "A")]);
    q = enqueue(q, [medal("b", "B")]); // the first is on screen: a new medal waits
    q = enqueue(q, [title, medal("c", "C")]);
    expect(q.map((i) => i.key)).toEqual(["a", "b", "t"]);
    expect(q[1]).toMatchObject({ names: ["B", "C"] });
  });
});

describe("CeremonyLayer", () => {
  function Harness({
    toasts,
    enabled = true,
    reduced = false,
    hold = false,
    whenIdle = null,
    championBeaten = false,
  }: {
    toasts: Toast[];
    enabled?: boolean;
    reduced?: boolean;
    hold?: boolean;
    whenIdle?: React.ReactNode;
    championBeaten?: boolean;
  }) {
    const next = toasts.length ? Math.max(...toasts.map((t) => t.id)) + 1 : 1;
    return (
      <CeremonyLayer
        toasts={toasts}
        nextToastId={next}
        settings={{ ...settings, reducedMotion: reduced }}
        enabled={enabled}
        hold={hold}
        whenIdle={whenIdle}
        championBeaten={championBeaten}
      />
    );
  }

  it("holds the queue: nothing plays while held, the ceremony plays when the hold ends", () => {
    toastId = 1;
    const { rerender } = render(<Harness toasts={[]} hold />);
    const won = [toast("title", "pete")];
    rerender(<Harness toasts={won} hold />);
    expect(screen.queryByTestId("ceremony")).toBeNull();
    expect(playSfx).not.toHaveBeenCalled();
    // Time passes on the result screen: the held ceremony neither plays nor runs out.
    advance(CEREMONY_MS.title * 3);
    expect(screen.queryByTestId("ceremony")).toBeNull();
    rerender(<Harness toasts={won} hold={false} />);
    expect(screen.getByTestId("ceremony")).toHaveTextContent(PETE_TITLE);
    expect(playSfx).toHaveBeenCalledWith("ceremony", expect.anything());
    advance(CEREMONY_MS.title);
    expect(screen.queryByTestId("ceremony")).toBeNull();
  });

  it("Club Champion: result screen, then the champion ceremony, then what waits for idle", () => {
    toastId = 1;
    const victory = <div data-testid="victory">You are the Club Champion!</div>;
    const { rerender } = render(<Harness toasts={[]} hold />);
    // The last match is won: the title, the victory and an achievement arrive while the match
    // modal still shows its result screen (held). The victory modal waits as well.
    const batch = [toast("title", "champion"), toast("victory", "champion"), toast("achievement", "perfect-match")];
    rerender(<Harness toasts={batch} hold whenIdle={victory} />);
    expect(screen.queryByTestId("ceremony")).toBeNull();
    expect(screen.queryByTestId("victory")).toBeNull();
    // The player leaves the result screen: the champion ceremony, alone.
    rerender(<Harness toasts={batch} whenIdle={victory} />);
    expect(screen.getByTestId("ceremony")).toHaveTextContent(CHAMPION_TITLE);
    expect(screen.queryByTestId("victory")).toBeNull();
    advance(CEREMONY_MS.champion);
    // Then the medal of the other achievement, still before the victory modal.
    expect(screen.getByTestId("ceremony")).toHaveTextContent("Flawless");
    expect(screen.queryByTestId("victory")).toBeNull();
    advance(CEREMONY_MS.achievement);
    expect(screen.queryByTestId("ceremony")).toBeNull();
    expect(screen.getByTestId("victory")).toBeInTheDocument();
  });

  it("shows what waits for idle at once when nothing is queued, held or not", () => {
    toastId = 1;
    const idle = <div data-testid="idle" />;
    const { rerender } = render(<Harness toasts={[]} hold whenIdle={idle} />);
    expect(screen.getByTestId("idle")).toBeInTheDocument();
    rerender(<Harness toasts={[]} whenIdle={idle} />);
    expect(screen.getByTestId("idle")).toBeInTheDocument();
    // A click skips the ceremony: idle content follows right away.
    rerender(<Harness toasts={[toast("title", "pete")]} whenIdle={idle} />);
    expect(screen.queryByTestId("idle")).toBeNull();
    fireEvent.click(screen.getByTestId("ceremony"));
    expect(screen.getByTestId("idle")).toBeInTheDocument();
  });

  it("ignores toasts present at mount and plays new ones one after the other", () => {
    toastId = 1;
    const old = [toast("achievement", "first-solve")];
    const { rerender } = render(<Harness toasts={old} />);
    expect(screen.queryByTestId("ceremony")).toBeNull();
    const batch = [...old, toast("title", "pete"), toast("promotion", "promotion", "Promotion! +2 Crowns")];
    rerender(<Harness toasts={batch} />);
    expect(screen.getByTestId("ceremony")).toHaveTextContent(PETE_TITLE);
    expect(playSfx).toHaveBeenCalledWith("ceremony", expect.anything());
    advance(CEREMONY_MS.title);
    expect(screen.getByTestId("ceremony")).toHaveTextContent("+2 Crowns");
    advance(CEREMONY_MS.promotion);
    expect(screen.queryByTestId("ceremony")).toBeNull();
  });

  it("a click or any key skips the current ceremony", () => {
    toastId = 1;
    const { rerender } = render(<Harness toasts={[]} />);
    rerender(<Harness toasts={[toast("title", "pete")]} />);
    rerender(<Harness toasts={[toast("title", "pete"), toast("title", "bianca")]} />);
    fireEvent.click(screen.getByTestId("ceremony"));
    expect(screen.getByTestId("ceremony")).toHaveTextContent(BIANCA_TITLE);
    const key = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(key);
    });
    expect(key.defaultPrevented).toBe(true);
    expect(screen.queryByTestId("ceremony")).toBeNull();
  });

  it("several achievements at once collapse into one medal", () => {
    toastId = 1;
    const { rerender } = render(<Harness toasts={[]} />);
    rerender(<Harness toasts={[toast("achievement", "first-solve"), toast("achievement", "first-student")]} />);
    const medal = screen.getByTestId("ceremony");
    expect(medal).toHaveTextContent("2 achievements");
    expect(medal).toHaveTextContent("First Move, First Student");
    expect(playSfx).toHaveBeenCalledWith("achievement", expect.anything());
    advance(CEREMONY_MS.achievement);
    expect(screen.queryByTestId("ceremony")).toBeNull();
  });

  it("plays nothing on the title screen and drops what arrived there", () => {
    toastId = 1;
    const { rerender } = render(<Harness toasts={[]} enabled={false} />);
    const t = [toast("title", "pete")];
    rerender(<Harness toasts={t} enabled={false} />);
    expect(screen.queryByTestId("ceremony")).toBeNull();
    rerender(<Harness toasts={t} enabled />);
    expect(screen.queryByTestId("ceremony")).toBeNull();
  });

  it("reduced motion shows the finished card for the same time", () => {
    toastId = 1;
    const { rerender } = render(<Harness toasts={[]} reduced />);
    rerender(<Harness toasts={[toast("promotion", "promotion", "Promotion! +1 Crown")]} reduced />);
    const card = screen.getByTestId("ceremony");
    expect(card).toHaveClass("ig-cer-still");
    expect(card.querySelector(".ig-cer-march")).toBeNull();
    advance(CEREMONY_MS.promotion - 1);
    expect(screen.getByTestId("ceremony")).toBeInTheDocument();
    advance(1);
    expect(screen.queryByTestId("ceremony")).toBeNull();
  });

  it("a checkmate milestone plays a mission medal that leaves the game usable", () => {
    toastId = 1;
    const { rerender } = render(<Harness toasts={[]} />);
    rerender(<Harness toasts={[toast("mission", "1000", "1,000 checkmates!", "Student production +10 %.")]} />);
    const medal = screen.getByTestId("ceremony");
    expect(medal).toHaveClass("ig-cer-light");
    expect(medal.querySelector('[data-ceremony="mission"]')).not.toBeNull();
    expect(medal).toHaveTextContent("Mission");
    expect(medal).toHaveTextContent("1,000 checkmates!");
    expect(playSfx).toHaveBeenCalledWith("achievement", expect.anything());
    advance(CEREMONY_MS.mission);
    expect(screen.queryByTestId("ceremony")).toBeNull();
  });

  it("MISSION COMPLETE names the Club Champion while he is unbeaten, then what waits for idle follows", () => {
    toastId = 1;
    const legend = <div data-testid="legend" />;
    const { rerender, unmount } = render(<Harness toasts={[]} />);
    const done = [toast("mission", "100000", "Mission complete: 100,000 checkmates!")];
    rerender(<Harness toasts={done} />);
    const card = screen.getByTestId("ceremony");
    expect(card.querySelector('[data-ceremony="missionComplete"]')).not.toBeNull();
    expect(card).toHaveTextContent("Mission complete");
    expect(card).toHaveTextContent("One goal left: beat the Club Champion.");
    expect(playSfx).toHaveBeenCalledWith("ceremony", expect.anything());
    unmount();

    const again = render(<Harness toasts={[]} championBeaten whenIdle={legend} />);
    expect(screen.getByTestId("legend")).toBeInTheDocument();
    const batch = [toast("mission", "100000", "Mission complete: 100,000 checkmates!")];
    again.rerender(<Harness toasts={batch} championBeaten whenIdle={legend} />);
    expect(screen.getByTestId("ceremony")).not.toHaveTextContent("One goal left");
    expect(screen.queryByTestId("legend")).toBeNull();
    advance(CEREMONY_MS.missionComplete);
    expect(screen.queryByTestId("ceremony")).toBeNull();
    expect(screen.getByTestId("legend")).toBeInTheDocument();
  });
});
