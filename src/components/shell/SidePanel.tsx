"use client";

import { memo, useId, type ReactNode } from "react";

export const SIDE_TABS = [
  { id: "academy", label: "Academy" },
  { id: "upgrades", label: "Upgrades" },
  { id: "rivals", label: "Rivals" },
  { id: "promotion", label: "Promotion" },
  { id: "records", label: "Records" },
] as const;

export type SideTabId = (typeof SIDE_TABS)[number]["id"];

export type SideTabAlerts = Partial<Record<SideTabId, boolean>>;

interface TabBarProps {
  active: SideTabId;
  alerts: SideTabAlerts;
  onChange: (id: SideTabId) => void;
  baseId: string;
}

const TabBar = memo(function TabBar({ active, alerts, onChange, baseId }: TabBarProps) {
  return (
    <div
      role="tablist"
      aria-label="Academy panels"
      className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-2"
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const i = SIDE_TABS.findIndex((t) => t.id === active);
        const next = SIDE_TABS[(i + (e.key === "ArrowRight" ? 1 : SIDE_TABS.length - 1)) % SIDE_TABS.length];
        onChange(next.id);
        document.getElementById(`${baseId}-tab-${next.id}`)?.focus();
      }}
    >
      {SIDE_TABS.map((tab, i) => {
        const selected = tab.id === active;
        const alert = alerts[tab.id] === true;
        return (
          <button
            key={tab.id}
            id={`${baseId}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${baseId}-panel`}
            tabIndex={selected ? 0 : -1}
            title={`${tab.label} (${i + 1})`}
            onClick={() => onChange(tab.id)}
            className={`relative flex h-11 min-w-0 flex-1 items-center justify-center px-1 text-[13px] whitespace-nowrap transition-colors duration-150 ease-out sm:text-sm ${
              selected ? "text-text" : "text-muted hover:text-text"
            }`}
          >
            <span className="relative">
              {tab.label}
              {alert ? (
                <>
                  <span aria-hidden="true" className="absolute -top-0.5 -right-2 h-1.5 w-1.5 rounded-full bg-brass" />
                  <span className="sr-only"> (something to do)</span>
                </>
              ) : null}
            </span>
            <span
              aria-hidden="true"
              className={`absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-colors duration-150 ease-out ${
                selected ? "bg-brass" : "bg-transparent"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
});

export interface SidePanelProps {
  active: SideTabId;
  alerts: SideTabAlerts;
  onChange: (id: SideTabId) => void;
  children: ReactNode;
}

/** Tabbed panel on the right. From `lg` it fills the column and its content scrolls inside it. */
export function SidePanel({ active, alerts, onChange, children }: SidePanelProps) {
  const baseId = useId();
  return (
    <section
      aria-label="Side panel"
      className="flex flex-col rounded-[10px] border border-line bg-panel lg:min-h-0"
    >
      <TabBar active={active} alerts={alerts} onChange={onChange} baseId={baseId} />
      <div
        key={active}
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${active}`}
        tabIndex={0}
        className="p-4 outline-none lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        {children}
      </div>
    </section>
  );
}
