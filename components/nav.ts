import {
  type AppAbility,
  canSearch,
  canUploadAnywhere,
  isDeptAdmin,
  isSuperAdmin,
  type Me,
} from "@/lib/access/ability";

import type { IconName } from "./ui/icons";

export type PageKey =
  "home" | "search" | "documents" | "reviews" | "departments" | "users" | "evaluation" | "privacy";

// Who a page is for; mirrors the gate inside the page itself (FR-WEBACC-03).
export type Need = "super" | "search" | "upload" | "departments";

export type NavItem = {
  key: PageKey;
  href: string;
  label: string;
  icon: IconName;
  group?: "Manage knowledge";
  needs?: Need;
};

export const NAV: readonly NavItem[] = [
  { key: "home", href: "/", label: "Home", icon: "home" },
  {
    key: "search",
    href: "/search",
    label: "Search",
    icon: "search",
    needs: "search",
  },
  {
    key: "documents",
    href: "/documents",
    label: "Documents",
    icon: "drive",
    group: "Manage knowledge",
    needs: "upload",
  },
  {
    key: "reviews",
    href: "/reviews",
    label: "Reviews",
    icon: "review",
    group: "Manage knowledge",
    needs: "upload",
  },
  {
    key: "departments",
    href: "/departments",
    label: "Departments",
    icon: "departments",
    group: "Manage knowledge",
    needs: "departments",
  },
  {
    key: "users",
    href: "/users",
    label: "Users",
    icon: "users",
    group: "Manage knowledge",
    needs: "super",
  },
  {
    key: "evaluation",
    href: "/evaluation",
    label: "Evaluation",
    icon: "evaluation",
    group: "Manage knowledge",
    needs: "departments",
  },
  {
    key: "privacy",
    href: "/privacy",
    label: "Personal data",
    icon: "shield",
    group: "Manage knowledge",
    needs: "super",
  },
];

export function navFor(me: Me | null, ability: AppAbility): NavItem[] {
  const allowed: Record<Need, boolean> = {
    super: isSuperAdmin(me),
    search: canSearch(me),
    upload: canUploadAnywhere(me, ability),
    departments: isSuperAdmin(me) || isDeptAdmin(me),
  };
  return NAV.filter((n) => !n.needs || allowed[n.needs]);
}
