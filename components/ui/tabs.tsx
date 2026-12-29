"use client";

import { type KeyboardEvent, type ReactNode, useId } from "react";

import ui from "./ui.module.css";

// Sections of one page. Left and right arrows move between them.
export function Tabs<K extends string>({
  label,
  tabs,
  selected,
  onSelect,
  children,
}: {
  label: string;
  tabs: { key: K; label: string; count?: number }[];
  selected: K;
  onSelect: (key: K) => void;
  children: ReactNode;
}) {
  const id = useId();
  const at = tabs.findIndex((t) => t.key === selected);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? tabs.length - 1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (at + step) % tabs.length;
    onSelect(tabs[next].key);
    (e.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <div>
      <div className={ui.tabs} role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`${id}-${t.key}`}
            aria-selected={t.key === selected}
            aria-controls={`${id}-panel`}
            tabIndex={t.key === selected ? 0 : -1}
            className={ui.tab}
            onClick={() => onSelect(t.key)}
          >
            {t.label}
            {t.count !== undefined && <span className={ui.count}>{t.count}</span>}
          </button>
        ))}
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${selected}`}
        className={ui.tabPanel}
      >
        {children}
      </div>
    </div>
  );
}
