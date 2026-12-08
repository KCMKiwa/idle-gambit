import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OfflineReport } from "@/lib/factory";
import { FactoryOffline } from "./FactoryOffline";

const report: OfflineReport = {
  elapsedMs: 2 * 3_600_000,
  creditedMs: 3_600_000,
  efficiency: 0.5,
  capped: false,
  mates: 1234,
  gold: 56_789,
  games: 812,
  stoppedAtGate: false,
  armyDps: 40,
  coaches: 2,
  fightCalledOff: null,
};

describe("FactoryOffline", () => {
  it("reports checkmates, gold and the games won", () => {
    const onClose = vi.fn();
    render(<FactoryOffline report={report} bossName={null} onClose={onClose} />);
    expect(screen.getByTestId("offline-mates")).toHaveTextContent("1,234");
    expect(screen.getByTestId("offline-gold")).toHaveTextContent("56");
    expect(screen.getByTestId("offline-games")).toHaveTextContent("812 games won by your army and 2 coaches");
    expect(screen.queryByTestId("offline-gate")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to the board" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("names the boss when the counter stopped at the gate", () => {
    render(<FactoryOffline report={{ ...report, stoppedAtGate: true }} bossName="Pete the Pawn-Pusher" onClose={() => {}} />);
    expect(screen.getByTestId("offline-gate")).toHaveTextContent("Pete the Pawn-Pusher");
  });

  it("says that nothing plays on its own before the first white piece", () => {
    render(<FactoryOffline report={{ ...report, armyDps: 0, coaches: 0, games: 0, mates: 0, gold: 0 }} bossName={null} onClose={() => {}} />);
    expect(screen.getByText(/You were away for/)).toBeInTheDocument();
    expect(screen.getByTestId("offline-automation")).toHaveTextContent("Nothing plays on its own yet");
    expect(screen.queryByTestId("offline-games")).toBeNull();
  });

  it("is silent about automation once the army plays", () => {
    render(<FactoryOffline report={{ ...report, coaches: 0 }} bossName={null} onClose={() => {}} />);
    expect(screen.queryByTestId("offline-automation")).toBeNull();
    expect(screen.getByTestId("offline-games")).toHaveTextContent("812 games won by your army");
  });

  it("names a boss fight that was called off", () => {
    render(<FactoryOffline report={{ ...report, fightCalledOff: "Pete the Pawn-Pusher" }} bossName={null} onClose={() => {}} />);
    expect(screen.getByTestId("offline-fight")).toHaveTextContent("does not count as lost");
  });
});
