"use client";

import { useEffect, useState } from "react";

import { type Department, type DepartmentScope } from "@/lib/access/tags";

import styles from "./access.module.css";

interface Props {
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  value: DepartmentScope;
  onChange: (scope: DepartmentScope) => void;
  allowAll: boolean;
}

// FR-WEBACC-04 (D-0133): multi-select of departments to search, with an "All" toggle.
export function DepartmentScopeSelect({ authFetch, value, onChange, allowAll }: Props) {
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

  const all = value === "all";
  const picked = all ? [] : value;
  const toggle = (id: string) =>
    onChange(picked.includes(id) ? picked.filter((d) => d !== id) : [...picked, id]);

  return (
    <fieldset className={styles.tags}>
      <legend className={styles.legend}>Departments</legend>
      {failed && <p role="alert">Could not load departments.</p>}
      <div className={styles.chips} role="group" aria-label="Departments to search">
        {allowAll && (
          <label className={styles.chip}>
            <input type="checkbox" checked={all} onChange={() => onChange(all ? [] : "all")} />
            All
          </label>
        )}
        {departments?.map((d) => (
          <label key={d.id} className={styles.chip}>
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
        <p className={styles.muted}>
          {allowAll
            ? "None chosen: your own departments and Org-wide."
            : "None chosen: every department you can search."}
        </p>
      )}
    </fieldset>
  );
}
