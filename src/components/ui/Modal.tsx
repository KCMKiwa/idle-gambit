"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "@/components/art";

export interface ModalProps {
  title: string;
  children: ReactNode;
  /** Omit to make the modal non-dismissible (no Esc, no backdrop click). */
  onClose?: () => void;
  /** Buttons row at the bottom. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Colour of the title: brass (default) or crown purple for prestige dialogs. */
  tone?: "brass" | "crown" | "good" | "bad" | "plain";
  /** Art next to the title (a decorative icon or sprite). */
  icon?: ReactNode;
}

const WIDTHS = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl" } as const;
const TITLE_COLORS = { brass: "text-brass", crown: "text-crown", good: "text-good", bad: "text-bad", plain: "text-text" } as const;

/**
 * Centered chunky dialog over the dark stage. It pops in (instant with reduced motion). Esc and a
 * backdrop click close it when `onClose` is given.
 */
export function Modal({ title, children, onClose, footer, size = "md", tone = "brass", icon }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Keep a child's `autoFocus` (e.g. the pause menu's Resume); otherwise focus the dialog.
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus();
  }, []);

  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="ig-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`ig-panel ig-pop flex max-h-[calc(100dvh-2.5rem)] w-full ${WIDTHS[size]} flex-col overflow-hidden outline-none`}
      >
        <header className="flex shrink-0 items-center justify-between gap-4 border-b-[3px] border-ink bg-raised py-3 pr-3 pl-5 shadow-[inset_0_3px_0_rgb(255_255_255/0.1)]">
          <div className="flex min-w-0 items-center gap-3">
            {icon ? <span aria-hidden="true" className="flex shrink-0 items-center">{icon}</span> : null}
            <h2 id={titleId} className={`ig-heading min-w-0 text-[32px] font-display leading-tight ${TITLE_COLORS[tone]}`}>
              {title}
            </h2>
          </div>
          {onClose ? (
            <button
              type="button"
              aria-label="Close"
              title="Close (Esc)"
              onClick={onClose}
              className="ig-btn ig-btn-sm ig-btn-icon shrink-0"
            >
              <Icon name="cross" scale={2} />
            </button>
          ) : null}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-[20px] leading-normal">{children}</div>
        {footer ? (
          <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t-[3px] border-ink bg-bg/60 px-5 pt-3 pb-4">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
