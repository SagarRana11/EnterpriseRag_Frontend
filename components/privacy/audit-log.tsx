"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import { LoadState } from "@/components/evaluation/parts";
import { useLoad, when } from "@/components/evaluation/use-load";
import ui from "@/components/ui/ui.module.css";
import type {
  Action,
  AuditEntry,
  AuditPage,
  Category,
  Label,
  ReviewRequest,
} from "@/lib/privacy/types";
import {
  ACTION_TEXT,
  KINDS,
  kindText,
  LABEL_TEXT,
  REQUEST_TEXT,
  typeName,
} from "@/lib/privacy/words";

import styles from "./privacy.module.css";
import { named, useEmails } from "./use-names";

type Named = { id: string; title: string };

// What an entry was about, from the names and numbers the backend keeps with it.
function about(refs: AuditEntry["refs"], categories: ReadonlyMap<string, string>): string {
  const out: string[] = [];
  const text = (key: string) => (typeof refs[key] === "string" ? (refs[key] as string) : null);
  const what = text("what");
  if (what && what in REQUEST_TEXT) out.push(REQUEST_TEXT[what as ReviewRequest["kind"]]);
  const types = Array.isArray(refs.entities) ? (refs.entities as string[]) : [];
  const entity = text("entity");
  if (entity) types.push(entity);
  if (types.length) out.push([...new Set(types)].map(typeName).join(", "));
  const label = text("label");
  if (label) out.push(LABEL_TEXT[label as Label] ?? label);
  const action = text("action");
  if (action) out.push(ACTION_TEXT[action as Action] ?? action);
  if (typeof refs.count === "number") out.push(`${refs.count} places`);
  if (typeof refs.accepted === "boolean") out.push(refs.accepted ? "accepted" : "refused");
  if (refs.self_decided === true) out.push("own request, nobody else could decide");
  if (refs.takeover === true) out.push("in place of the uploader");
  const level = text("level");
  const id = text("category_id");
  const category = id && (categories.get(id) ?? "Unknown category");
  if (level)
    out.push(
      `${category || (level === "platform" ? "Platform" : "Organisation")}, version ${refs.version}`,
    );
  else if (category) out.push(category);
  if (typeof refs.enabled === "boolean") out.push(refs.enabled ? "turned on" : "turned off");
  if (refs.renamed === true) out.push("renamed");
  const reason = text("reason");
  if (reason) out.push(`“${reason}”`);
  return out.join(", ");
}

// FR-WEBPII-31
export function AuditLog({ categories }: { categories: Category[] }) {
  const { authFetch } = useSession();
  const { emails, person } = useEmails();
  const documents = useLoad<Named[]>("/api/documents");
  const [filter, setFilter] = useState({ kind: "", document_id: "", user_id: "" });
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const newest = useRef(0);

  const load = useCallback(
    async (after: string | null) => {
      const mine = ++newest.current;
      setBusy(true);
      setFailed(false);
      const q = new URLSearchParams(Object.entries(filter).filter(([, value]) => value));
      if (after) q.set("cursor", after);
      try {
        const resp = await authFetch(`/api/privacy/audit${q.size ? `?${q}` : ""}`);
        if (!resp.ok) throw new Error();
        const page = (await resp.json()) as AuditPage;
        if (mine !== newest.current) return;
        setEntries((before) => (after ? [...(before ?? []), ...page.entries] : page.entries));
        setCursor(page.next_cursor);
      } catch {
        if (mine === newest.current) setFailed(true);
      } finally {
        if (mine === newest.current) setBusy(false);
      }
    },
    [authFetch, filter],
  );
  useEffect(() => {
    const first = setTimeout(() => void load(null), 0);
    return () => clearTimeout(first);
  }, [load]);

  const change = (key: keyof typeof filter, value: string) => {
    setEntries(null);
    setFilter({ ...filter, [key]: value });
  };
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const titles = new Map((documents.data ?? []).map((d) => [d.id, d.title]));
  const document = named(titles, documents.data !== null, "Deleted document");

  return (
    <section aria-label="Audit log" className={styles.stack}>
      <div className={styles.row}>
        <label className={ui.field}>
          What
          <select
            className={ui.input}
            value={filter.kind}
            onChange={(e) => change("kind", e.target.value)}
          >
            <option value="">Everything</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {kindText(k)}
              </option>
            ))}
          </select>
        </label>
        <label className={ui.field}>
          Document
          <select
            className={ui.input}
            value={filter.document_id}
            onChange={(e) => change("document_id", e.target.value)}
          >
            <option value="">Every document</option>
            {[...titles].map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className={ui.field}>
          Person
          <select
            className={ui.input}
            value={filter.user_id}
            onChange={(e) => change("user_id", e.target.value)}
          >
            <option value="">Everyone</option>
            {[...emails].map(([id, email]) => (
              <option key={id} value={id}>
                {email}
              </option>
            ))}
          </select>
        </label>
      </div>
      <LoadState
        loaded={!!entries}
        failed={failed}
        what="the log"
        onRetry={() => void load(entries ? cursor : null)}
      />
      {entries?.length === 0 && (
        <p className={ui.empty}>
          <strong>Nothing recorded for this choice</strong>
        </p>
      )}
      {entries !== null && entries.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.log}`}>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">What</th>
                <th scope="col">Document</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td>{when(e.at)}</td>
                  <td>{e.user_id ? person(e.user_id) : "System"}</td>
                  <td className={styles.what}>
                    {kindText(e.kind)}
                    <span className={ui.muted}>{about(e.refs, names)}</span>
                  </td>
                  <td className={styles.what}>{e.document_id && document(e.document_id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cursor && entries && (
        <button
          type="button"
          className={`${ui.secondary} ${ui.small} ${styles.more}`}
          disabled={busy}
          onClick={() => void load(cursor)}
        >
          Show more
        </button>
      )}
    </section>
  );
}
