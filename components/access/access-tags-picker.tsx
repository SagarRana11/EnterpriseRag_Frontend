"use client";

import { useEffect, useState } from "react";

import {
  type AccessTags,
  CLASSIFICATIONS,
  type Classification,
  type Department,
  MAX_DEPARTMENTS,
  taggable,
  tagsProblem,
} from "@/lib/access/tags";

import styles from "./access.module.css";

interface Props {
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  value: AccessTags;
  onChange: (tags: AccessTags) => void;
}

// FR-WEBACC-01/02: departments and classification a new document is filed under.
export function AccessTagsPicker({ authFetch, value, onChange }: Props) {
  const [departments, setDepartments] = useState<Department[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const resp = await authFetch("/api/departments");
        if (!resp.ok) throw new Error(String(resp.status));
        const rows = (await resp.json()) as Department[];
        if (live) setDepartments(taggable(rows));
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [authFetch]);

  const toggle = (id: string) => {
    const has = value.departmentIds.includes(id);
    if (!has && value.departmentIds.length >= MAX_DEPARTMENTS) return;
    onChange({
      ...value,
      departmentIds: has
        ? value.departmentIds.filter((d) => d !== id)
        : [...value.departmentIds, id],
    });
  };

  const problem = departments ? tagsProblem(value, departments) : null;

  return (
    <fieldset className={styles.tags}>
      <legend className={styles.legend}>File under</legend>
      {failed && <p role="alert">Could not load departments.</p>}
      {!failed && departments === null && <p className={styles.muted}>Loading departments…</p>}
      {departments && departments.length === 0 && (
        <p className={styles.muted}>No departments available.</p>
      )}
      {departments && departments.length > 0 && (
        <div className={styles.chips} role="group" aria-label="Departments">
          {departments.map((d) => (
            <label key={d.id} className={styles.chip}>
              <input
                type="checkbox"
                checked={value.departmentIds.includes(d.id)}
                onChange={() => toggle(d.id)}
              />
              {d.name}
            </label>
          ))}
        </div>
      )}
      <label className={styles.classification}>
        Classification
        <select
          value={value.classification}
          onChange={(e) => onChange({ ...value, classification: e.target.value as Classification })}
        >
          {CLASSIFICATIONS.map((c) => (
            <option key={c} value={c}>
              {c[0].toUpperCase() + c.slice(1)}
            </option>
          ))}
        </select>
      </label>
      {problem && <p role="alert">{problem}</p>}
      {departments && departments.length > 0 && value.departmentIds.length === 0 && (
        <p className={styles.muted}>Choose at least one department.</p>
      )}
    </fieldset>
  );
}
