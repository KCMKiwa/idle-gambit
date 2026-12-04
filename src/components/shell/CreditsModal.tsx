"use client";

import { site } from "@/lib/site";
import { Character, Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface CreditsModalProps {
  /** App version from the desktop bridge; null in a browser (not shown). */
  version: string | null;
  onClose: () => void;
}

const LINES = [
  "Design and development: KCMKiwa",
  "Built with Electron, Next.js, React and Tailwind CSS (MIT licences)",
  "Chess piece glyphs: Noto Sans Symbols 2, SIL Open Font License 1.1",
  "Typeface: Tiny5, SIL Open Font License 1.1",
  "Digits: VT323, SIL Open Font License 1.1",
];

/** Game name and version, author, third-party software and the fonts' licences. */
export function CreditsModal({ version, onClose }: CreditsModalProps) {
  return (
    <Modal
      title="Credits"
      size="sm"
      onClose={onClose}
      icon={<Icon name="star" scale={3} />}
      footer={
        <Button variant="primary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="flex items-center gap-4">
        <Character character="student" mood="happy" scale={2} />
        <div>
          <p className="ig-heading text-[28px] leading-tight">{site.name}</p>
          {version ? <p className="mt-1 text-[15px] text-muted tabular-nums">Version {version}</p> : null}
        </div>
      </div>
      <ul className="ig-inset mt-4 flex flex-col gap-2 px-3 py-3 text-[15px] text-text">
        {LINES.map((line) => (
          <li key={line} className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 bg-brass" />
            {line}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[15px] text-muted">The full licence texts ship with the game.</p>
    </Modal>
  );
}
