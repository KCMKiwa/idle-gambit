import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OfflineReport } from "@/lib/factory";
import { stockOf } from "@/lib/factory/testing";
import { FactoryOffline } from "./FactoryOffline";

const report: OfflineReport = {
  elapsedMs: 2 * 3_600_000,
  creditedMs: 3_600_000,
  efficiency: 0.5,
  capped: false,
  mates: 1234,
  gold: 56_789,
  made: stockOf({ pawn: 300, knight: 40 }),
  stoppedAtGate: false,
  coachedBoards: 1,
  workshops: 3,
  fightCalledOff: null,
};

describe("FactoryOffline", () => {
  it("reports checkmates, gold and the pieces made", () => {
    const onClose = vi.fn();
    render(<FactoryOffline report={report} bossName={null} onClose={onClose} />);
    expect(screen.getByTestId("offline-mates")).toHaveTextContent("1,234");
    expect(screen.getByTestId("offline-gold")).toHaveTextContent("56");
    expect(screen.getByRole("list", { name: "Pieces made" })).toHaveTextContent("300");
    expect(screen.queryByTestId("offline-gate")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to the factory" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("names the boss when the boards stopped at the gate", () => {
    render(<FactoryOffline report={{ ...report, stoppedAtGate: true }} bossName="Pete the Pawn-Pusher" onClose={() => {}} />);
    expect(screen.getByTestId("offline-gate")).toHaveTextContent("Pete the Pawn-Pusher");
  });
});

describe("FactoryOffline: what ran on its own", () => {
  it("says so in one line when there are no coaches yet", () => {
    render(<FactoryOffline report={{ ...report, coachedBoards: 0 }} bossName={null} onClose={() => {}} />);
    expect(screen.getByTestId("offline-automation")).toHaveTextContent("No coaches yet: the workshops kept producing, the boards waited for you.");
  });

  it("says that nothing works on its own before the first workshop", () => {
    render(<FactoryOffline report={{ ...report, coachedBoards: 0, workshops: 0, mates: 0, gold: 0, made: stockOf({}) }} bossName={null} onClose={() => {}} />);
    expect(screen.getByText(/You were away for/)).toBeInTheDocument();
    expect(screen.getByTestId("offline-automation")).toHaveTextContent("Nothing works on its own yet");
  });

  it("is silent about automation once a coach plays", () => {
    render(<FactoryOffline report={report} bossName={null} onClose={() => {}} />);
    expect(screen.queryByTestId("offline-automation")).toBeNull();
  });

  it("names a boss fight that was called off", () => {
    render(<FactoryOffline report={{ ...report, fightCalledOff: "Pete the Pawn-Pusher" }} bossName={null} onClose={() => {}} />);
    expect(screen.getByTestId("offline-fight")).toHaveTextContent("does not count as lost");
  });
});
