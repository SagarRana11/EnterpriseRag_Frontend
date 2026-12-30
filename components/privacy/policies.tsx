"use client";

import { useState } from "react";

import { LoadState } from "@/components/evaluation/parts";
import { useLoad, when } from "@/components/evaluation/use-load";
import ui from "@/components/ui/ui.module.css";
import type { Category, Policy, PolicyLevel, PolicyView } from "@/lib/privacy/types";

import { PolicyEditor } from "./policy-editor";
import styles from "./privacy.module.css";
import { useEmails } from "./use-names";

// FR-WEBPII-25: which policy, and which version of it.
export function Policies({ categories }: { categories: Category[] }) {
  const [scope, setScope] = useState("platform");
  const [version, setVersion] = useState<number | null>(null);
  const level: PolicyLevel = scope === "platform" || scope === "organisation" ? scope : "category";
  const category = categories.find((c) => c.id === scope);
  const { person } = useEmails();

  const query = (extra: Record<string, string> = {}) => {
    const q = new URLSearchParams({ ...(category && { category_id: category.id }), ...extra });
    return q.size ? `?${q}` : "";
  };
  const base = `/api/privacy/policies/${level}`;
  const general = category?.general === true;
  const versions = useLoad<Policy[]>(general ? null : `${base}/versions${query()}`);
  const view = useLoad<PolicyView>(
    general ? null : `${base}${query(version === null ? {} : { version: String(version) })}`,
  );
  const newest = versions.data?.[0]?.version;
  const old = version !== null && version !== newest;
  const by = (p: Policy) =>
    p.version === 0
      ? level === "platform"
        ? "Start values"
        : "Start, without rules"
      : `Version ${p.version}, ${when(p.created_at)}${
          p.created_by ? `, ${person(p.created_by)}` : ""
        }`;

  return (
    <section aria-label="Policies" className={styles.stack}>
      <div className={styles.row}>
        <label className={ui.field}>
          Policy
          <select
            className={ui.input}
            value={scope}
            onChange={(e) => {
              setScope(e.target.value);
              setVersion(null);
            }}
          >
            <option value="platform">Platform</option>
            <option value="organisation">Organisation</option>
            <optgroup label="Categories">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {!c.enabled && " (off)"}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        {!general && (
          <label className={ui.field}>
            Version
            <select
              className={ui.input}
              value={version ?? newest ?? ""}
              onChange={(e) => {
                const next = Number(e.target.value);
                setVersion(next === newest ? null : next);
              }}
            >
              {versions.data?.map((p) => (
                <option key={p.version} value={p.version}>
                  {by(p)}
                  {p.version === newest && " (in use)"}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className={ui.muted}>
        {level === "platform"
          ? "Applies where nothing more specific is set. Locked types can only be made stricter by the other levels."
          : level === "organisation"
            ? "Goes before the platform. A type without a rule here follows the platform."
            : general
              ? "General has no rules of its own. The organisation's rules apply, then the platform's."
              : "Goes before the organisation. A type without a rule here follows the organisation, then the platform."}
      </p>
      {!general && (
        <LoadState
          loaded={!!view.data && !!versions.data}
          failed={view.failed || versions.failed}
          what="the policy"
          onRetry={() => {
            view.reload();
            versions.reload();
          }}
        />
      )}
      {!general && view.data && (
        <PolicyEditor
          key={`${scope} ${version ?? "now"}`}
          view={view.data}
          level={level}
          name={category?.name ?? (level === "platform" ? "Platform" : "Organisation")}
          address={`${base}${query()}`}
          readOnly={old}
          onChanged={versions.reload}
        />
      )}
    </section>
  );
}
