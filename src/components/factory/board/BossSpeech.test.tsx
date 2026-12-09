import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { bossCardView, LEAGUES, reduce } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { BossSpeech, speechLine } from "./BossSpeech";

describe("BossSpeech", () => {
  it("no line outside a fight or its result; a line in the fight", () => {
    const gate = makeState({ mates: LEAGUES[0].gate });
    expect(speechLine(null)).toBeNull();
    expect(speechLine(bossCardView(gate))).toBeNull();
    const fight = reduce(gate, { type: "challengeBoss", now: gate.lastSeen });
    const line = speechLine(bossCardView(fight));
    expect(typeof line).toBe("string");
    expect(line!.length).toBeGreaterThan(0);
  });

  it("a bubble with a tail, announced politely", () => {
    render(<BossSpeech text="Check, from across the board." />);
    const bubble = screen.getByTestId("boss-line");
    expect(bubble).toHaveClass("ig-st-speech");
    expect(bubble).toHaveAttribute("role", "status");
    expect(bubble).toHaveTextContent("Check, from across the board.");
    expect(bubble.querySelector(".ig-st-speech-tail")).not.toBeNull();
  });
});
