"use client";

import { useEffect, useState } from "react";

import ui from "@/components/ui/ui.module.css";
import { allowedClassifications, canTagDepartment } from "@/lib/access/ability";
import {
  type AccessTags,
  type Classification,
  type Department,
  MAX_DEPARTMENTS,
  taggable,
} from "@/lib/access/tags";

import { useAccess } from "./access-provider";

import styles from "./access.module.css";

interface Props {
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  value: AccessTags;
  onChange: (tags: AccessTags) => void;
  hint?: string;
}

// FR-WEBACC-01/02: departments and classification a new document is filed under.
export function AccessTagsPicker({ authFetch, value, onChange, hint }: Props) {
  const { me, ability } = useAccess();
  const [loaded, setLoaded] = useState<Department[] | null>(null);
  const [failed, setFailed] = useState(false);
  // FR-WEBACC-03: offer only departments the caller may file documents into.
  const departments = loaded && loaded.filter((d) => canTagDepartment(me, ability, d));
  const chosen = (departments ?? []).filter((d) => value.departmentIds.includes(d.id));
  const options = allowedClassifications(me, ability, chosen);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const resp = await authFetch("/api/departments");
        if (!resp.ok) throw new Error(String(resp.status));
        const rows = (await resp.json()) as Department[];
        if (live) setLoaded(taggable(rows));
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
    const departmentIds = has
      ? value.departmentIds.filter((d) => d !== id)
      : [...value.departmentIds, id];
    // Keep the classification valid for every chosen department (backend can_tag, TD-0055).
    const allowed = allowedClassifications(
      me,
      ability,
      (departments ?? []).filter((d) => departmentIds.includes(d.id)),
    );
    const classification = allowed.includes(value.classification)
      ? value.classification
      : (allowed.at(-1) ?? "public");
    onChange({ departmentIds, classification });
  };

  return (
    <fieldset className={styles.tags}>
      <legend className={styles.legend}>File under</legend>
      {hint && <p className={ui.muted}>{hint}</p>}
      {failed && (
        <p role="alert" className={ui.alert}>
          Could not load departments.
        </p>
      )}
      {!failed && departments === null && <p className={ui.muted}>Loading departments…</p>}
      {departments && departments.length === 0 && (
        <p className={ui.muted}>No departments available.</p>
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
      <div className={styles.level}>
        <label>
          Classification
          <select
            value={value.classification}
            onChange={(e) =>
              onChange({ ...value, classification: e.target.value as Classification })
            }
          >
            {options.map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <span className={ui.muted}>{READERS[value.classification]}</span>
      </div>
      {departments && departments.length > 0 && value.departmentIds.length === 0 && (
        <p className={styles.needed}>Choose at least one department.</p>
      )}
    </fieldset>
  );
}

// Backend policy.csv (BR-ACC-01), in plain words.
const READERS: Record<Classification, string> = {
  public: "Every member of these departments can read it.",
  internal: "Every member of these departments can read it.",
  confidential: "Only department admins and Super Admins can read it.",
};
