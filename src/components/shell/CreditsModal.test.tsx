import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreditsModal } from "./CreditsModal";

describe("CreditsModal", () => {
  it("credits the author, the software and the chess font", () => {
    const onClose = vi.fn();
    render(<CreditsModal version="0.1.0" onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Credits" });
    expect(dialog).toHaveTextContent("Idle Gambit");
    expect(dialog).toHaveTextContent("Version 0.1.0");
    expect(dialog).toHaveTextContent("Design and development: KCMKiwa");
    expect(dialog).toHaveTextContent("Built with Electron, Next.js, React and Tailwind CSS (MIT licences)");
    expect(dialog).toHaveTextContent("Chess piece glyphs: Noto Sans Symbols 2, SIL Open Font License 1.1");
    expect(dialog).toHaveTextContent("Typeface: Tiny5, SIL Open Font License 1.1");
    expect(dialog).toHaveTextContent("Digits: VT323, SIL Open Font License 1.1");
    expect(dialog).toHaveTextContent("The full licence texts ship with the game.");
    fireEvent.click(screen.getAllByRole("button", { name: /close/i })[0]);
    expect(onClose).toHaveBeenCalled();
  });

  it("leaves the version out in a browser", () => {
    render(<CreditsModal version={null} onClose={() => {}} />);
    expect(screen.queryByText(/^Version/)).not.toBeInTheDocument();
  });
});
