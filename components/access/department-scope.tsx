"use client";

import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import type { Department, DepartmentScope } from "@/lib/access/tags";

import styles from "./access.module.css";

interface Props {
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  value: DepartmentScope;
  onChange: (scope: DepartmentScope) => void;
  allowAll: boolean;
  only?: readonly string[]; // offer just these departments, and Org-wide
  up?: boolean; // opens above the control, for a box at the bottom of the page
}

// FR-WEBACC-04 (D-0133): multi-select of departments to search, with an "All" toggle.
export function DepartmentScopeSelect({ authFetch, value, onChange, allowAll, only, up }: Props) {
  const [departments, setDepartments] = useState<Department[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const resp = await authFetch("/api/departments");
        if (!resp.ok) throw new Error(String(resp.status));
        const rows = (await resp.json()) as Department[];
        // Archived and still-provisioning departments are not searchable.
        if (live) setDepartments(rows.filter((d) => d.status === "active"));
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [authFetch]);

  // A click elsewhere or Escape closes the list.
  const root = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const el = root.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node))
        el.open = false;
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, []);

  const offered = departments?.filter((d) => !only || d.kind === "org_wide" || only.includes(d.id));
  const all = value === "all";
  const picked = all ? [] : value;
  const toggle = (id: string) =>
    onChange(picked.includes(id) ? picked.filter((d) => d !== id) : [...picked, id]);

  const names = departments?.filter((d) => picked.includes(d.id)).map((d) => d.name) ?? [];
  const summary = all
    ? "All departments"
    : picked.length === 0
      ? "My departments"
      : names.length > 2
        ? `${picked.length} departments`
        : names.join(", ");

  return (
    <details ref={root} className={styles.scope} data-up={up || undefined}>
      <summary>
        <Icon name="departments" size={16} />
        <span>{summary}</span>
        <Icon name="chevron" size={13} />
      </summary>
      <fieldset className={styles.menu}>
        <legend className={ui.srOnly}>Departments</legend>
        {failed && (
          <p role="alert" className={ui.alert}>
            Could not load departments.
          </p>
        )}
        <div className={styles.options} role="group" aria-label="Departments to search">
          {allowAll && (
            <label className={styles.option}>
              <input type="checkbox" checked={all} onChange={() => onChange(all ? [] : "all")} />
              All
            </label>
          )}
          {offered?.map((d) => (
            <label key={d.id} className={styles.option}>
              <input
                type="checkbox"
                disabled={all}
                checked={all || picked.includes(d.id)}
                onChange={() => toggle(d.id)}
              />
              {d.name}
            </label>
          ))}
        </div>
        {!all && picked.length === 0 && (
          <p className={styles.note}>
            {allowAll
              ? "None chosen: your own departments and Org-wide."
              : "None chosen: every department you can search."}
          </p>
        )}
      </fieldset>
    </details>
  );
}
