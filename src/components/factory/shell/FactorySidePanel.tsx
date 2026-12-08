"use client";

// The right column's tabs (SPEC §13.4, §14.6): Tree · Coaches · Records, each with a brass dot while
// something in it can be bought. Adapted from the version 2 `SidePanel`, whose tabs are fixed to
// the version 2 panels.
import { memo, useId, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/art";

export const FACTORY_TABS = [
  { id: "tree", label: "Tree", icon: "crown" },
  { id: "coaches", label: "Coaches", icon: "whistle" },
  { id: "records", label: "Records", icon: "trophy" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];

export type FactoryTabId = (typeof FACTORY_TABS)[number]["id"];

export type FactoryTabAlerts = Partial<Record<FactoryTabId, boolean>>;

export interface FactorySidePanelProps {
  active: FactoryTabId;
  alerts: FactoryTabAlerts;
  onChange: (id: FactoryTabId) => void;
  children: ReactNode;
}

const TabBar = memo(function TabBar({
  active,
  alerts,
  onChange,
  baseId,
}: {
  active: FactoryTabId;
  alerts: FactoryTabAlerts;
  onChange: (id: FactoryTabId) => void;
  baseId: string;
}) {
  return (
    <div
      role="tablist"
      aria-label="Factory panels"
      className="relative flex shrink-0 items-end gap-0.5 px-1"
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const i = FACTORY_TABS.findIndex((t) => t.id === active);
        const next = FACTORY_TABS[(i + (e.key === "ArrowRight" ? 1 : FACTORY_TABS.length - 1)) % FACTORY_TABS.length];
        onChange(next.id);
        document.getElementById(`${baseId}-tab-${next.id}`)?.focus();
      }}
    >
      {FACTORY_TABS.map((tab) => {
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
            onClick={() => onChange(tab.id)}
            className="ig-tab ig-fx3-tab"
            data-alert={alert || undefined}
            data-factory-tutorial={`tab-${tab.id}`}
          >
            <Icon name={tab.icon} scale={2} className={selected ? "" : "opacity-70"} />
            <span className="max-w-full truncate">
              {tab.label}
              {alert ? <span className="sr-only"> (something to buy)</span> : null}
            </span>
            {alert ? <span aria-hidden="true" className="ig-pip" /> : null}
          </button>
        );
      })}
    </div>
  );
});

/** Tabs over a panel that fills the column; the panel's content scrolls inside it. */
export function FactorySidePanel({ active, alerts, onChange, children }: FactorySidePanelProps) {
  const baseId = useId();
  return (
    <section aria-label="Side panel" className="flex min-h-0 min-w-0 flex-col">
      <TabBar active={active} alerts={alerts} onChange={onChange} baseId={baseId} />
      <div
        key={active}
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${active}`}
        tabIndex={0}
        className="ig-panel ig-panel-raised mb-1.5 min-h-0 flex-1 overflow-y-auto p-2 outline-none"
      >
        {children}
      </div>
    </section>
  );
}
