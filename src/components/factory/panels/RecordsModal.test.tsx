import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeState } from "@/lib/factory/testing";
import { RecordsModal } from "./RecordsModal";

describe("RecordsModal", () => {
  it("shows the Records panel in a dialog that closes", () => {
    const onClose = vi.fn();
    render(<RecordsModal state={makeState()} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: /Records/ });
    expect(dialog).toContainElement(screen.getByTestId("records-modal"));
    expect(screen.getByRole("heading", { name: "League ladder" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
