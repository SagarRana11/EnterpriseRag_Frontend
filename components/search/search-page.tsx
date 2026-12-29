"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { AccessPending } from "@/components/access/access-pending";
import { DepartmentScopeSelect } from "@/components/access/department-scope";
import { useSession } from "@/components/auth/session-provider";
import { Composer } from "@/components/ui/composer";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { canSearch, isSuperAdmin } from "@/lib/access/ability";
import { type DepartmentScope, scopeField } from "@/lib/access/tags";
import { handOff, onHandOff, takeHandOff } from "@/lib/ui/handoff";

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
  const router = useRouter();
  const { authFetch } = useSession();
  const access = useAccess();
  const [form, setForm] = useState<Query>({ query: "", source: "", ids: "" });
  const superAdmin = isSuperAdmin(access.me);
  // D-0133: Super Admin starts on All so documents left in Unassigned stay findable (D-0130).
  // Only a Super Admin may send "all"; a Dept Admin starts on every department they administer.
  const [chosen, setScope] = useState<DepartmentScope | null>(null);
  const scope = chosen ?? (superAdmin ? "all" : []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [recent, setRecent] = useState<Query[]>([]);
  // The query and departments the shown results belong to.
  const [ran, setRan] = useState<{ query: string; scope: DepartmentScope }>({
    query: "",
    scope: "all",
  });

  // A search typed on Home or in the command menu runs as soon as the page opens.
  const runRef = useRef<(q: Query) => Promise<void>>(undefined);
  useEffect(() => {
    runRef.current = run;
  });
  const ready = access.status === "ready";
  useEffect(() => {
    if (!ready) return;
    const take = () => {
      const handed = takeHandOff("search");
      if (!handed) return;
      const q: Query = { query: handed.text, source: "", ids: "" };
      setForm(q);
      void runRef.current?.(q);
    };
    const t = setTimeout(take, 0);
    const stop = onHandOff(take);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [ready]);

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  // Mirrors backend resolve_search_scope (D-0194).
  if (!canSearch(access.me)) {
    return (
      <div className={styles.page}>
        <p className={ui.empty}>Admins only.</p>
      </div>
    );
  }

  const administered = superAdmin
    ? undefined
    : access.me?.departments.filter((d) => d.role === "dept_admin").map((d) => d.id);

  async function run(q: Query): Promise<void> {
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
      setRan({ query, scope });
      setRecent((r) =>
        [q, ...r.filter((x) => JSON.stringify(x) !== JSON.stringify(q))].slice(0, RECENT),
      );
    } catch {
      setError("backend unreachable");
    } finally {
      setBusy(false);
    }
  }

  // Until the first search the box stands in the middle of the page.
  const idle = !busy && !result && !recent.length;

  return (
    <div className={styles.page} data-idle={idle}>
      <div className={styles.form}>
        <Composer
          label="Query"
          value={form.query}
          onChange={(query) => setForm({ ...form, query })}
          onSubmit={() => void run(form)}
          placeholder="How many days of annual leave do employees get?"
          submitLabel={busy ? "Searching…" : "Search"}
          submitDisabled={busy}
          maxLength={MAX_QUERY + 100}
        >
          <DepartmentScopeSelect
            authFetch={authFetch}
            value={scope}
            onChange={setScope}
            allowAll={superAdmin}
            only={administered}
          />
          <label className={styles.source}>
            <span className={ui.srOnly}>Source</span>
            <select
              aria-label="Source"
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value as Source })}
            >
              <option value="">All sources</option>
              <option value="upload">Uploads</option>
              <option value="gdrive">Google Drive</option>
            </select>
          </label>
          {form.query.length > MAX_QUERY * 0.8 && (
            <span className={ui.muted}>
              {form.query.length}/{MAX_QUERY}
            </span>
          )}
        </Composer>
        <details className={styles.more} open={form.ids !== "" || undefined}>
          <summary>
            <Icon name="chevron" size={14} /> Limit to specific documents
          </summary>
          <label className={ui.field}>
            Document ids (optional)
            <input
              className={ui.input}
              aria-label="Document ids (optional)"
              value={form.ids}
              placeholder="Paste ids, separated by commas or spaces"
              onChange={(e) => setForm({ ...form, ids: e.target.value })}
            />
          </label>
        </details>
        {error && (
          <p className={ui.alert} role="alert">
            {error}
          </p>
        )}
      </div>

      {recent.length > 0 && (
        <section className={styles.recent} aria-label="Recent queries">
          <Icon name="clock" size={16} />
          {recent.map((q, i) => (
            <button
              key={i}
              type="button"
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
        <p className={ui.notice} role="status">
          Skipped: {result.degraded.map((s) => STAGE[s] ?? s).join(", ")}. Results may be less
          precise.
        </p>
      )}

      {busy && (
        <div className={styles.loading} aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className={ui.skeleton} style={{ height: "8.5rem" }} />
          ))}
        </div>
      )}

      {!busy && result && (
        <section aria-label="Results" aria-live="polite">
          {result.hits.length === 0 ? (
            <div className={ui.empty}>
              <strong>No matching chunks.</strong>
              <span>Try fewer or different words, or search all sources.</span>
            </div>
          ) : (
            <div className={ui.sectionHead}>
              <p className={ui.muted}>
                {result.hits.length === 1 ? "1 passage" : `${result.hits.length} passages`}
                {elapsed != null && ` in ${Math.round(elapsed)} ms`}, best match first
              </p>
              <button
                type="button"
                className={`${ui.secondary} ${ui.small}`}
                onClick={() => {
                  handOff("ask", ran.query, ran.scope);
                  router.push("/");
                }}
              >
                <Icon name="ask" size={15} />
                Ask Assistant
              </button>
            </div>
          )}
          {result.hits.map((hit, i) => (
            <ResultCard
              key={`${hit.citation.document_id}-${i}`}
              hit={hit}
              rank={i + 1}
              query={ran.query}
            />
          ))}
        </section>
      )}
    </div>
  );
}
