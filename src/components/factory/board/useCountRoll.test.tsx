import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COUNT_ROLL_MS, rollValueAt, shouldRoll, useCountRoll } from "./useCountRoll";
import { GoldCard, MatesCard } from "./RunColumn";

const whole = (n: number) => String(Math.floor(n));

function Counter({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useCountRoll(ref, value, whole);
  return (
    <span ref={ref} data-testid="n">
      {whole(value)}
    </span>
  );
}

describe("shouldRoll", () => {
  it("rolls a change of 1 % of the shown value or more", () => {
    expect(shouldRoll(1000, 1010)).toBe(true);
    expect(shouldRoll(1000, 900)).toBe(true);
    expect(shouldRoll(0, 3)).toBe(true);
  });
  it("shows a change under 1 % at once, and nothing for no change", () => {
    expect(shouldRoll(1000, 1009)).toBe(false);
    expect(shouldRoll(1e9, 1e9 + 1e6)).toBe(false);
    expect(shouldRoll(5, 5)).toBe(false);
    expect(shouldRoll(Number.NaN, 5)).toBe(false);
  });
});

describe("rollValueAt", () => {
  it("starts at from, eases out and ends exactly at to", () => {
    expect(rollValueAt(0, 100, 0)).toBe(0);
    const mid = rollValueAt(0, 100, COUNT_ROLL_MS / 2);
    expect(mid).toBeGreaterThan(50);
    expect(mid).toBeLessThan(100);
    expect(rollValueAt(0, 100, COUNT_ROLL_MS)).toBe(100);
    expect(rollValueAt(0, 100, COUNT_ROLL_MS * 5)).toBe(100);
  });
});

describe("useCountRoll", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.classList.remove("reduced-motion");
  });

  it("counts up to a new value over about 300 ms and then shows it exactly", () => {
    const { rerender } = render(<Counter value={100} />);
    expect(screen.getByTestId("n").textContent).toBe("100");
    rerender(<Counter value={200} />);
    expect(screen.getByTestId("n").textContent).toBe("100");
    act(() => vi.advanceTimersByTime(COUNT_ROLL_MS / 2));
    const mid = Number(screen.getByTestId("n").textContent);
    expect(mid).toBeGreaterThan(100);
    expect(mid).toBeLessThan(200);
    act(() => vi.advanceTimersByTime(COUNT_ROLL_MS));
    expect(screen.getByTestId("n").textContent).toBe("200");
  });

  it("does not roll a change under 1 %", () => {
    const { rerender } = render(<Counter value={10_000} />);
    rerender(<Counter value={10_050} />);
    expect(screen.getByTestId("n").textContent).toBe("10050");
  });

  it("a small change during a roll moves its end; the end shows the last value", () => {
    const { rerender } = render(<Counter value={100} />);
    rerender(<Counter value={200} />);
    act(() => vi.advanceTimersByTime(50));
    rerender(<Counter value={201} />);
    act(() => vi.advanceTimersByTime(COUNT_ROLL_MS * 2));
    expect(screen.getByTestId("n").textContent).toBe("201");
  });

  it("is instant with reduced motion", () => {
    document.documentElement.classList.add("reduced-motion");
    const { rerender } = render(<Counter value={100} />);
    rerender(<Counter value={500} />);
    expect(screen.getByTestId("n").textContent).toBe("500");
  });

  it("the gold and checkmates cards keep the exact value as their accessible text while rolling", () => {
    const gold = render(<GoldCard gold={1000} goldRate={1} trophies={0} onOpenRecords={() => {}} />);
    gold.rerender(<GoldCard gold={5000} goldRate={1} trophies={0} onOpenRecords={() => {}} />);
    act(() => vi.advanceTimersByTime(COUNT_ROLL_MS / 3));
    expect(screen.getByTestId("gold-value")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByTestId("gold-value").textContent).not.toBe("5,000");
    expect(screen.getByTestId("gold-exact").textContent).toBe("5,000");
    act(() => vi.advanceTimersByTime(COUNT_ROLL_MS));
    expect(screen.getByTestId("gold-value").textContent).toBe("5,000");
    gold.unmount();

    const mates = render(<MatesCard mates={100} target={1000} fraction={0.1} />);
    mates.rerender(<MatesCard mates={180} target={1000} fraction={0.18} />);
    act(() => vi.advanceTimersByTime(COUNT_ROLL_MS / 3));
    expect(screen.getByTestId("mates-value").textContent).not.toBe("180");
    expect(screen.getByTestId("mates-exact").textContent).toBe("180");
    act(() => vi.advanceTimersByTime(COUNT_ROLL_MS));
    expect(screen.getByTestId("mates-value").textContent).toBe("180");
  });
});
