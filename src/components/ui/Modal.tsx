"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export interface ModalProps {
  title: string;
  children: ReactNode;
  /** Omit to make the modal non-dismissible (no Esc, no backdrop click). */
  onClose?: () => void;
  /** Buttons row at the bottom. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const WIDTHS = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl" } as const;

/** Centered dialog over a dimmed backdrop. Esc and a backdrop click close it when `onClose` is given. */
export function Modal({ title, children, onClose, footer, size = "md" }: ModalProps) {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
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
        className={`flex max-h-[calc(100dvh-2rem)] w-full ${WIDTHS[size]} flex-col rounded-[10px] border border-line bg-panel outline-none`}
      >
        <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <h2 id={titleId} className="font-serif text-xl text-text">
            {title}
          </h2>
          {onClose ? (
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="-mr-2 flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-raised hover:text-text"
            >
              ✕
            </button>
          ) : null}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">{footer}</footer> : null}
      </div>
    </div>
  );
}
