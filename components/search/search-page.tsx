"use client";

import { type FormEvent, useState } from "react";

import auth from "@/components/auth/auth.module.css";
import home from "@/components/auth/home.module.css";
import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { DepartmentScopeSelect } from "@/components/access/department-scope";
import { isSuperAdmin } from "@/lib/access/ability";
import { type DepartmentScope, scopeField } from "@/lib/access/tags";

import { ResultCard } from "./result-card";
import styles from "./search.module.css";
import type { SearchResult } from "./types";

const MAX_QUERY = 2000; // backend RETRIEVAL_MAX_QUERY_CHARS default
const RECENT = 10; // FR-WEBSEARCH-07
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Source = "" | "upload" | "gdrive";
type Query = { query: string; source: Source; ids: string };

// FR-WEBSEARCH-05: plain words for the backend's stage names.
const STAGE: Record<string, string> = {
  dense: "dense (semantic) search",
  rerank: "reranking",
  mmr: "diversity (MMR)",
  department: "one or more departments", // FR-WEBACC-09: a scoped collection could not be searched
};

function parseIds(raw: string): { ids: string[]; bad: string[] } {
  const parts = raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return { ids: parts.filter((p) => UUID.test(p)), bad: parts.filter((p) => !UUID.test(p)) };
}

async function errorText(resp: Response): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown; error?: unknown };
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail)) return "Invalid request";
    if (typeof body.error === "string") return body.error;
  } catch {
    // fall through
  }
  return `Search failed (${resp.status})`;
}

export function SearchPage() {
  const { authFetch } = useSession();
  const access = useAccess();
  const [form, setForm] = useState<Query>({ query: "", source: "", ids: "" });
  // D-0133: Super Admin starts on All so documents left in Unassigned stay findable (D-0130).
  const [scope, setScope] = useState<DepartmentScope>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [recent, setRecent] = useState<Query[]>([]);

  if (access.status === "loading") return <p role="status">Loading…</p>;
  if (access.status === "error")
    return <p role="alert">Could not load your permissions. Reload the page to try again.</p>;
  // Backend /retrieval/search is Super Admin only (require_admin).
  if (!isSuperAdmin(access.me)) {
    return (
      <section className={home.panel}>
        <p className={styles.muted}>Admins only.</p>
      </section>
    );
  }

  async function run(q: Query) {
    const query = q.query.trim();
    if (!query) return setError("Enter a query.");
    if (query.length > MAX_QUERY) return setError(`Query is longer than ${MAX_QUERY} characters.`);
    const { ids, bad } = parseIds(q.ids);
    if (bad.length) return setError(`Not a document id: ${bad[0]}`);

    setError(null);
    setBusy(true);
    const body: Record<string, unknown> = { query, ...scopeField(scope) };
    if (q.source) body.source = q.source;
    if (ids.length) body.document_ids = ids;
    const start = performance.now();
    try {
      const resp = await authFetch("/api/retrieval/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      setElapsed(performance.now() - start);
      if (!resp.ok) {
        setResult(null);
        setError(await errorText(resp));
        return;
      }
      setResult((await resp.json()) as SearchResult);
      setRecent((r) =>
        [q, ...r.filter((x) => JSON.stringify(x) !== JSON.stringify(q))].slice(0, RECENT),
      );
    } catch {
      setError("backend unreachable");
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(form);
  }

  return (
    <div className={styles.stack}>
      <form className={`${home.panel} ${styles.form}`} onSubmit={submit}>
        <label className={styles.field}>
          <span>Query</span>
          <textarea
            aria-label="Query"
            value={form.query}
            rows={2}
            maxLength={MAX_QUERY + 100}
            placeholder="e.g. how many days of annual leave do employees get"
            onChange={(e) => setForm({ ...form, query: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void run(form);
              }
            }}
          />
          <small className={styles.muted}>
            {form.query.length}/{MAX_QUERY}
          </small>
        </label>
        <DepartmentScopeSelect authFetch={authFetch} value={scope} onChange={setScope} allowAll />
        <div className={styles.filters}>
          <label className={styles.field}>
            <span>Source</span>
            <select
              aria-label="Source"
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value as Source })}
            >
              <option value="">Any</option>
              <option value="upload">Upload</option>
              <option value="gdrive">Google Drive</option>
            </select>
          </label>
          <label className={`${styles.field} ${styles.grow}`}>
            <span>Document ids (optional)</span>
            <input
              aria-label="Document ids (optional)"
              value={form.ids}
              placeholder="UUIDs, comma or space separated"
              onChange={(e) => setForm({ ...form, ids: e.target.value })}
            />
          </label>
        </div>
        <div className={styles.actions}>
          <button type="submit" className={auth.button} disabled={busy}>
            {busy ? "Searching…" : "Search"}
          </button>
          {elapsed != null && !busy && (
            <span className={styles.muted}>{Math.round(elapsed)} ms</span>
          )}
        </div>
        {error && (
          <p className={auth.error} role="alert">
            {error}
          </p>
        )}
      </form>

      {recent.length > 0 && (
        <section className={styles.recent} aria-label="Recent queries">
          {recent.map((q, i) => (
            <button
              key={i}
              type="button"
              className={home.chip}
              disabled={busy}
              onClick={() => {
                setForm(q);
                void run(q);
              }}
            >
              {q.query}
            </button>
          ))}
        </section>
      )}

      {result && result.degraded.length > 0 && (
        <p className={styles.banner} role="status">
          Skipped: {result.degraded.map((s) => STAGE[s] ?? s).join(", ")}. Results may be less
          precise.
        </p>
      )}

      {result && result.hits.length === 0 && (
        <section className={home.panel}>
          <p className={styles.muted}>No matching chunks.</p>
        </section>
      )}

      {result?.hits.map((hit, i) => (
        <ResultCard key={`${hit.citation.document_id}-${i}`} hit={hit} rank={i + 1} />
      ))}
    </div>
  );
}
