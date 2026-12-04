import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CrtOverlay,
  FX_BANNER_MS,
  FX_FLOAT_MS,
  FX_PULSE_MS,
  FX_STAMP_MS,
  FX_STAMP_OUT_MS,
  FX_STILL_MS,
  FxProvider,
  NOOP_FX,
  coinLandingMs,
  prefersReducedMotion,
  resolvePoint,
  useFx,
  type FxApi,
} from "@/components/fx";

/** Renders a component that hands the API out of the tree. */
function setup(withProvider = true) {
  let api: FxApi | null = null;
  function Probe() {
    api = useFx();
    return <span data-testid="insight-value">12</span>;
  }
  const view = render(
    withProvider ? (
      <FxProvider>
        <Probe />
      </FxProvider>
    ) : (
      <Probe />
    ),
  );
  return { fx: api as unknown as FxApi, ...view };
}

/** A canvas 2D context that records what is drawn. */
function fakeCanvas() {
  const ctx = { clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: "", imageSmoothingEnabled: true };
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
  return { ctx, getContext };
}

const layer = () => screen.getByTestId("fx-layer");
const AT = { x: 100, y: 80 };

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"],
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.documentElement.classList.remove("reduced-motion");
});

describe("useFx without a provider", () => {
  it("is a safe no-op that still runs coin callbacks", () => {
    const { fx } = setup(false);
    expect(fx).toBe(NOOP_FX);
    const onLand = vi.fn();
    const onDone = vi.fn();
    expect(() => {
      fx.burst(AT, "sparkle");
      fx.burst(document.body, "capture", { colors: ["#ffffff"] });
      fx.shatter(AT, [{ x: 0, y: 0, color: "#ffffff" }], 4);
      fx.coins(AT, '[data-testid="insight-value"]', 3, { onLand, onDone });
      fx.floatText(AT, "+5", "brass");
      fx.stamp(AT, "CHECK!", "bad");
      fx.banner("Club Rookie", "brass");
      fx.shake(2);
      fx.flash("#ff0000");
    }).not.toThrow();
    expect(onLand.mock.calls).toEqual([[0], [1], [2]]);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-fx]")).toBeNull();
  });
});

describe("FxProvider", () => {
  it("renders its children, one canvas and one text layer out of the pointer's way", () => {
    const { fx, rerender } = setup();
    expect(screen.getByTestId("insight-value")).toBeInTheDocument();
    expect(screen.getByTestId("fx-canvas")).toHaveClass("ig-fx-canvas");
    expect(screen.getByTestId("fx-canvas")).toHaveAttribute("aria-hidden", "true");
    expect(layer()).toHaveClass("ig-fx-layer");
    expect(layer()).toBeEmptyDOMElement();
    // The API object is stable across renders.
    let again: FxApi | null = null;
    function Probe() {
      again = useFx();
      return null;
    }
    rerender(
      <FxProvider>
        <Probe />
      </FxProvider>,
    );
    rerender(
      <FxProvider>
        <Probe />
      </FxProvider>,
    );
    expect(again).not.toBeNull();
    expect(fx).not.toBe(NOOP_FX);
  });

  it("adds a floating text at the point and removes it after its lifetime", () => {
    const { fx } = setup();
    act(() => fx.floatText(AT, "+120", "brass"));
    const node = screen.getByText("+120");
    expect(node).toHaveClass("ig-fx-float", "ig-tone-brass");
    expect(node).not.toHaveClass("ig-fx-still");
    expect(node).toHaveStyle({ left: "100px", top: "80px" });
    act(() => vi.advanceTimersByTime(FX_FLOAT_MS - 1));
    expect(screen.getByText("+120")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText("+120")).toBeNull();
  });

  it("stamps a tag at the centre of an element and removes it later", () => {
    const { fx } = setup();
    const target = screen.getByTestId("insight-value");
    vi.spyOn(target, "getBoundingClientRect").mockReturnValue(new DOMRect(40, 20, 100, 60));
    act(() => fx.stamp(target, "CHECK!", "bad"));
    const node = screen.getByText("CHECK!");
    expect(node).toHaveClass("ig-fx-stamp", "ig-tone-bad");
    expect(node).toHaveStyle({ left: "90px", top: "50px" });
    act(() => vi.advanceTimersByTime(FX_STAMP_MS));
    expect(screen.queryByText("CHECK!")).toBeNull();
  });

  it("clearStamps fades every stamp out quickly; other text effects and later stamps stay", () => {
    const { fx } = setup();
    act(() => {
      fx.stamp(AT, "CHECKMATE!", "brass");
      fx.stamp(AT, "BRILLIANT !!", "brass");
      fx.floatText(AT, "+120", "brass");
    });
    act(() => vi.advanceTimersByTime(600));
    act(() => fx.clearStamps());
    expect(screen.getByText("CHECKMATE!")).toHaveClass("ig-fx-out");
    expect(screen.getByText("BRILLIANT !!")).toHaveAttribute("data-leaving", "true");
    expect(screen.getByText("+120")).not.toHaveClass("ig-fx-out");
    // A stamp of the next exercise right after the clear is not caught by it.
    act(() => fx.stamp(AT, "GREAT !", "good"));
    act(() => vi.advanceTimersByTime(FX_STAMP_OUT_MS));
    expect(screen.queryByText("CHECKMATE!")).toBeNull();
    expect(screen.queryByText("BRILLIANT !!")).toBeNull();
    expect(screen.getByText("+120")).toBeInTheDocument();
    expect(screen.getByText("GREAT !")).not.toHaveClass("ig-fx-out");
    // With nothing on screen it is a no-op.
    act(() => vi.advanceTimersByTime(FX_STAMP_MS));
    act(() => fx.clearStamps());
    act(() => vi.advanceTimersByTime(FX_STAMP_OUT_MS));
    expect(screen.queryAllByTestId("fx-layer")[0].childElementCount).toBe(0);
  });

  it("shows one banner at a time and removes it later", () => {
    const { fx } = setup();
    act(() => fx.banner("Club Rookie"));
    act(() => vi.advanceTimersByTime(500));
    act(() => fx.banner("Club Player", "crown"));
    expect(screen.queryByText("Club Rookie")).toBeNull();
    const text = screen.getByText("Club Player");
    expect(text.parentElement).toHaveClass("ig-fx-banner", "ig-tone-crown");
    act(() => vi.advanceTimersByTime(FX_BANNER_MS - 500));
    // The first banner's timer must not take the second one down early.
    expect(screen.getByText("Club Player")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(500));
    expect(layer()).toBeEmptyDOMElement();
  });

  it("flashes the window once", () => {
    const { fx } = setup();
    act(() => fx.flash("#ff0000"));
    const flash = layer().querySelector('[data-fx="flash"]');
    expect(flash).toHaveStyle({ backgroundColor: "#ff0000" });
    act(() => vi.advanceTimersByTime(1000));
    expect(layer()).toBeEmptyDOMElement();
  });

  it("ignores a target that does not exist and survives a shake without the animation API", () => {
    const { fx } = setup();
    act(() => {
      fx.floatText({ x: Number.NaN, y: 0 }, "nowhere");
      fx.shake(3);
    });
    expect(layer()).toBeEmptyDOMElement();
    expect(resolvePoint("#missing")).toBeNull();
    expect(resolvePoint({ x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
  });

  it("shakes the marked stage with a transform when it fills the window", () => {
    const { fx } = setup();
    const stage = document.createElement("div");
    stage.setAttribute("data-fx-stage", "");
    document.body.appendChild(stage);
    const animate = vi.fn();
    Object.assign(stage, { animate });
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, window.innerWidth, window.innerHeight));
    fx.shake(2);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0][0][1]).toHaveProperty("transform");
    // Scrolled away from the window's top: margins instead, so fixed children stay put.
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(new DOMRect(0, -200, window.innerWidth, 2000));
    fx.shake(2);
    expect(animate.mock.calls[1][0][1]).toHaveProperty("marginLeft");
    stage.remove();
  });

  it("draws particles on the canvas and goes back to sleep when they are gone", () => {
    const { ctx, getContext } = fakeCanvas();
    const { fx } = setup();
    expect(getContext).not.toHaveBeenCalled();
    fx.burst(AT, "sparkle");
    fx.burst(AT, "capture", { colors: ["#123456"] });
    fx.shatter(AT, [{ x: 0, y: 0, color: "#abcdef" }], 4);
    expect(getContext).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(100);
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    vi.advanceTimersByTime(3000);
    // Nothing alive: the last frame cleared the canvas and did not ask for another one.
    expect(vi.getTimerCount()).toBe(0);
    const drawn = ctx.fillRect.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(ctx.fillRect.mock.calls.length).toBe(drawn);
  });

  it("flies coins to a selector, lands them on timers and bumps the target", () => {
    fakeCanvas();
    const { fx } = setup();
    const onLand = vi.fn();
    const onDone = vi.fn();
    const target = screen.getByTestId("insight-value");
    fx.coins(AT, '[data-testid="insight-value"]', 3, { onLand, onDone });
    expect(onLand).not.toHaveBeenCalled();
    vi.advanceTimersByTime(coinLandingMs(0));
    expect(onLand.mock.calls).toEqual([[0]]);
    expect(target).toHaveClass("ig-fx-pulse");
    vi.advanceTimersByTime(coinLandingMs(2) - coinLandingMs(0));
    expect(onLand.mock.calls).toEqual([[0], [1], [2]]);
    expect(onDone).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(FX_PULSE_MS);
    expect(target).not.toHaveClass("ig-fx-pulse");
  });

  it("lands coins at once when the target is missing or there is no canvas", () => {
    const { fx } = setup();
    const onDone = vi.fn();
    fx.coins(AT, "#missing", 2, { onDone });
    expect(onDone).toHaveBeenCalledTimes(1);
    // No 2D context: the engine cannot draw, the callbacks still come on their timers.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const onLand = vi.fn();
    fx.coins(AT, AT, 2, { onLand });
    vi.advanceTimersByTime(coinLandingMs(1));
    expect(onLand).toHaveBeenCalledTimes(2);
  });

  it("cancels its timers on unmount", () => {
    const { fx, unmount } = setup();
    const onDone = vi.fn();
    fakeCanvas();
    act(() => fx.stamp(AT, "CASTLED", "good"));
    fx.coins(AT, AT, 2, { onDone });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("reduced motion", () => {
  it("is detected from the class on <html>", () => {
    expect(prefersReducedMotion()).toBe(false);
    document.documentElement.classList.add("reduced-motion");
    expect(prefersReducedMotion()).toBe(true);
  });

  it("is detected from the OS preference", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") }));
    expect(prefersReducedMotion()).toBe(true);
    vi.unstubAllGlobals();
  });

  it("skips particles, shake and flash", () => {
    const { ctx, getContext } = fakeCanvas();
    const { fx } = setup();
    document.documentElement.classList.add("reduced-motion");
    const animate = vi.fn();
    Object.assign(document.body, { animate });
    act(() => {
      fx.burst(AT, "confetti");
      fx.burst(AT, "crownRain");
      fx.shatter(AT, [{ x: 0, y: 0, color: "#abcdef" }], 4);
      fx.shake(3);
      fx.flash();
    });
    vi.advanceTimersByTime(500);
    expect(getContext).not.toHaveBeenCalled();
    expect(ctx.fillRect).not.toHaveBeenCalled();
    expect(animate).not.toHaveBeenCalled();
    expect(layer()).toBeEmptyDOMElement();
    Reflect.deleteProperty(document.body, "animate");
  });

  it("lands coins at once without drawing or bumping", () => {
    const { getContext } = fakeCanvas();
    const { fx } = setup();
    document.documentElement.classList.add("reduced-motion");
    const onLand = vi.fn();
    const onDone = vi.fn();
    fx.coins(AT, '[data-testid="insight-value"]', 4, { onLand, onDone });
    expect(onLand).toHaveBeenCalledTimes(4);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(getContext).not.toHaveBeenCalled();
    expect(screen.getByTestId("insight-value")).not.toHaveClass("ig-fx-pulse");
  });

  it("shows text effects without movement for a short fixed time", () => {
    const { fx } = setup();
    document.documentElement.classList.add("reduced-motion");
    act(() => {
      fx.floatText(AT, "+7", "good");
      fx.stamp(AT, "CHECKMATE!", "brass");
      fx.banner("World Champion");
    });
    expect(screen.getByText("+7")).toHaveClass("ig-fx-still");
    expect(screen.getByText("CHECKMATE!")).toHaveClass("ig-fx-still");
    expect(screen.getByText("World Champion").parentElement).toHaveClass("ig-fx-still");
    act(() => vi.advanceTimersByTime(FX_STILL_MS - 1));
    expect(screen.getByText("CHECKMATE!")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(layer()).toBeEmptyDOMElement();
  });
});

describe("CrtOverlay", () => {
  it("is one decorative layer when enabled and nothing when disabled", () => {
    const { rerender } = render(<CrtOverlay enabled />);
    const overlay = screen.getByTestId("crt-overlay");
    expect(overlay).toHaveClass("ig-crt");
    expect(overlay).toHaveAttribute("aria-hidden", "true");
    rerender(<CrtOverlay enabled={false} />);
    expect(screen.queryByTestId("crt-overlay")).toBeNull();
  });
});
