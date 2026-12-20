import Link from "next/link";
import type { ReactNode } from "react";

import home from "@/components/auth/home.module.css";

// Admin screens from the design that are not built yet.
const COMING = ["Documents", "Users"];

const NAV = [
  { key: "home", href: "/", label: "Home" },
  { key: "drive", href: "/drive", label: "Google Drive" },
  { key: "upload", href: "/upload", label: "Upload" },
  { key: "search", href: "/search", label: "Search" },
  { key: "departments", href: "/departments", label: "Departments" },
  { key: "orchestration", href: "/orchestration", label: "Agent flow" },
] as const;

// Floating glass sidebar + content column.
export function AppShell({
  children,
  active = "home",
}: {
  children: ReactNode;
  active?: (typeof NAV)[number]["key"];
}) {
  return (
    <div className={home.shell}>
      <nav className={home.sidebar} aria-label="Main">
        <div className={home.brand}>
          <span className={home.logo} aria-hidden="true">
            E
          </span>
          EnterpriseRag
        </div>
        {NAV.map((item) => (
          <Link
            key={item.key}
            className={item.key === active ? home.navActive : home.navItem}
            href={item.href}
            aria-current={item.key === active ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
        <div className={home.section}>Coming next</div>
        {COMING.map((name) => (
          <span key={name} className={home.navSoon} aria-disabled="true">
            {name} <span className={home.soon}>Soon</span>
          </span>
        ))}
      </nav>
      <main className={home.main}>{children}</main>
    </div>
  );
}
