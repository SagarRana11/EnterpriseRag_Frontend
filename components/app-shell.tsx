"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import { useAccess } from "@/components/access/access-provider";
import { Brand } from "@/components/auth/brand";
import { canAsk } from "@/lib/access/ability";
import { toggleTheme } from "@/lib/ui/theme";

import styles from "./app-shell.module.css";
import { CommandMenu } from "./command-menu";
import { type NavItem, navFor, type PageKey } from "./nav";
import { Icon } from "./ui/icons";
import ui from "./ui/ui.module.css";

const GROUPS = ["Manage knowledge"] as const;

const never = () => () => undefined;
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

// Sidebar plus one content sheet. On small screens the sidebar becomes a drawer.
export function AppShell({ children, active = "home" }: { children: ReactNode; active?: PageKey }) {
  const { me, ability } = useAccess();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const mac = useSyncExternalStore(never, isMac, () => true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenu((open) => !open);
      } else if (e.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Only pages this person can use, so nobody is sent to a dead end.
  const items = navFor(me, ability);
  const link = (item: NavItem) => (
    <Link
      key={item.key}
      className={styles.navItem}
      href={item.href}
      aria-current={item.key === active ? "page" : undefined}
      onClick={() => setDrawer(false)}
    >
      <Icon name={item.icon} />
      {item.label}
    </Link>
  );

  return (
    <div className={styles.shell} data-drawer={drawer}>
      <div className={styles.topbar}>
        <button
          type="button"
          className={ui.iconButton}
          aria-label="Open navigation"
          aria-expanded={drawer}
          onClick={() => setDrawer(true)}
        >
          <Icon name="menu" />
        </button>
        <Brand />
      </div>
      <button
        type="button"
        className={styles.scrim}
        aria-label="Close navigation"
        tabIndex={drawer ? 0 : -1}
        onClick={() => setDrawer(false)}
      />
      <nav className={styles.sidebar} aria-label="Main">
        <div className={styles.brand}>
          <Brand />
        </div>
        <button type="button" className={styles.jump} onClick={() => setMenu(true)}>
          <Icon name="search" size={16} />
          <span>Go to or ask</span>
          <kbd className={ui.kbd}>{mac ? "⌘K" : "Ctrl K"}</kbd>
        </button>
        {items.filter((n) => !n.group).map(link)}
        {GROUPS.map((group) => {
          const own = items.filter((n) => n.group === group);
          if (!own.length) return null;
          return (
            <div key={group} className={styles.group} role="group" aria-label={group}>
              <span className={styles.groupName} aria-hidden="true">
                {group}
              </span>
              {own.map(link)}
            </div>
          );
        })}
        <button
          type="button"
          className={`${styles.navItem} ${styles.theme}`}
          onClick={() => toggleTheme()}
        >
          <span className={styles.whenLight}>
            <Icon name="moon" /> Dark theme
          </span>
          <span className={styles.whenDark}>
            <Icon name="sun" /> Light theme
          </span>
        </button>
      </nav>
      <main className={styles.main}>{children}</main>
      {menu && <CommandMenu items={items} asks={canAsk(me)} onClose={() => setMenu(false)} />}
    </div>
  );
}
