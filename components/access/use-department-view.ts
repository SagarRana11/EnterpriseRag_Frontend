"use client";

import { useState } from "react";

import type { MyDepartment } from "@/lib/access/ability";

// The open department is kept for the tab, so coming back to Documents shows the same one.
const KEY = "department-view";

function stored(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null; // on the server, or storage is blocked
  }
}

// null: all departments. A department the person can no longer see also counts as all.
export function useDepartmentView(departments: MyDepartment[]) {
  const [id, setId] = useState<string | null>(stored);
  const open = (next: string | null) => {
    setId(next);
    try {
      if (next) window.sessionStorage.setItem(KEY, next);
      else window.sessionStorage.removeItem(KEY);
    } catch {
      // The choice then lasts until the page is left.
    }
  };
  return [departments.find((d) => d.id === id) ?? null, open] as const;
}
