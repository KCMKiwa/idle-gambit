"use client";

import { site } from "@/lib/site";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface CreditsModalProps {
  /** App version from the desktop bridge; null in a browser (not shown). */
  version: string | null;
  onClose: () => void;
}

/** Game name and version, author, third-party software and the chess font's licence. */
export function CreditsModal({ version, onClose }: CreditsModalProps) {
  return (
    <Modal
      title="Credits"
      size="sm"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <p className="font-serif text-2xl text-text">{site.name}</p>
      {version ? <p className="mt-1 text-sm text-muted tabular-nums">Version {version}</p> : null}
      <ul className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-sm text-text">
        <li>Design and development: KCMKiwa</li>
        <li>Built with Electron, Next.js, React and Tailwind CSS (MIT licences)</li>
        <li>Chess piece glyphs: Noto Sans Symbols 2, SIL Open Font License 1.1</li>
        <li>Typeface: Pixelify Sans, SIL Open Font License 1.1</li>
      </ul>
      <p className="mt-4 text-xs text-muted">The full licence texts ship with the game.</p>
    </Modal>
  );
}
