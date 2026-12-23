import { type AppAbility, canUploadAnywhere, isSuperAdmin, type Me } from "@/lib/access/ability";

import type { IconName } from "./ui/icons";

export type PageKey =
  "home" | "orchestration" | "search" | "upload" | "drive" | "departments" | "evaluation";

// Who a page is for; mirrors the gate inside the page itself (FR-WEBACC-03).
export type Need = "super" | "upload" | "departments";

export type NavItem = {
  key: PageKey;
  href: string;
  label: string;
  icon: IconName;
  group?: "Find answers" | "Manage knowledge";
  needs?: Need;
};

export const NAV: readonly NavItem[] = [
  { key: "home", href: "/", label: "Home", icon: "home" },
  {
    key: "orchestration",
    href: "/orchestration",
    label: "Assistant",
    icon: "ask",
    group: "Find answers",
    needs: "super",
  },
  {
    key: "search",
    href: "/search",
    label: "Search",
    icon: "search",
    group: "Find answers",
    needs: "super",
  },
  {
    key: "upload",
    href: "/upload",
    label: "Upload",
    icon: "upload",
    group: "Manage knowledge",
    needs: "upload",
  },
  {
    key: "drive",
    href: "/drive",
    label: "Google Drive",
    icon: "drive",
    group: "Manage knowledge",
    needs: "super",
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
    key: "evaluation",
    href: "/evaluation",
    label: "Evaluation",
    icon: "evaluation",
    group: "Manage knowledge",
    needs: "departments",
  },
];

export function navFor(me: Me | null, ability: AppAbility): NavItem[] {
  const allowed: Record<Need, boolean> = {
    super: isSuperAdmin(me),
    upload: canUploadAnywhere(me, ability),
    departments: isSuperAdmin(me) || !!me?.departments.some((d) => d.role === "dept_admin"),
  };
  return NAV.filter((n) => !n.needs || allowed[n.needs]);
}
