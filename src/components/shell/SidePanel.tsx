"use client";

import { memo, useId, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/art";
import { TUTORIAL_ANCHOR } from "@/components/intro/anchors";

export const SIDE_TABS = [
  { id: "academy", label: "Academy", icon: "student" },
  { id: "upgrades", label: "Upgrades", icon: "star" },
  { id: "rivals", label: "Rivals", icon: "flame" },
  { id: "promotion", label: "Promotion", icon: "crown" },
  { id: "records", label: "Records", icon: "trophy" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];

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
      className="relative flex shrink-0 items-end gap-0.5 px-1"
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
            data-tutorial={tab.id === "rivals" ? TUTORIAL_ANCHOR.rivalsTab : undefined}
            onClick={() => onChange(tab.id)}
            className="ig-tab"
          >
            <Icon name={tab.icon} scale={2} className={selected ? "" : "opacity-70"} />
            <span className="max-w-full truncate">
              {tab.label}
              {alert ? <span className="sr-only"> (something to do)</span> : null}
            </span>
            {alert ? <span aria-hidden="true" className="ig-pip" /> : null}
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
    <section aria-label="Side panel" className="flex flex-col lg:min-h-0">
      <TabBar active={active} alerts={alerts} onChange={onChange} baseId={baseId} />
      <div
        key={active}
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${active}`}
        tabIndex={0}
        className="ig-panel ig-panel-raised mb-1.5 p-3 outline-none lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        {children}
      </div>
    </section>
  );
}
