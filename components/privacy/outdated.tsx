"use client";

import { useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { LoadState, NoticeLine } from "@/components/evaluation/parts";
import { detail, type Notice, useLoad } from "@/components/evaluation/use-load";
import ui from "@/components/ui/ui.module.css";
import { departmentNames } from "@/lib/access/department-view";
import type { Category, OutdatedDocument, ReEvaluateResult } from "@/lib/privacy/types";
import { typeName } from "@/lib/privacy/words";

import styles from "./privacy.module.css";

const MOST = 100; // backend ReEvaluateIn
const RESULT: Record<Exclude<ReEvaluateResult["result"], "started">, string> = {
  already_waiting: "Not started: a version of it already waits for a review.",
  not_found: "Not started: it is gone or not indexed any more.",
};

// FR-WEBPII-30
export function Outdated({ categories }: { categories: Category[] }) {
  const { authFetch } = useSession();
  const { me } = useAccess();
  const { data, failed, reload } = useLoad<OutdatedDocument[]>("/api/privacy/re-evaluations");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [problems, setProblems] = useState<ReadonlyMap<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const all = data ?? [];
  const picked = all.filter((d) => chosen.has(d.document_id));
  const first = all.slice(0, MOST);
  const every = first.length > 0 && first.every((d) => chosen.has(d.document_id));

  const start = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const resp = await authFetch("/api/privacy/re-evaluations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ document_ids: picked.map((d) => d.document_id) }),
      });
      if (!resp.ok) {
        setNotice({
          kind: "error",
          text:
            resp.status === 409
              ? "The review step is switched off on this server, so nothing was started."
              : await detail(resp, `Could not start (${resp.status}). Try again.`),
        });
        return;
      }
      const results = (await resp.json()) as ReEvaluateResult[];
      const refused = results.filter((r) => r.result !== "started");
      setProblems(
        new Map(refused.map((r) => [r.document_id, RESULT[r.result as keyof typeof RESULT]])),
      );
      setChosen(new Set(refused.map((r) => r.document_id)));
      const done = results.length - refused.length;
      setNotice({
        kind: refused.length ? "error" : "ok",
        text: `${done === 1 ? "1 document waits" : `${done} documents wait`} for your review now${
          refused.length ? `, ${refused.length} not started` : ""
        }. The indexed versions stay searchable until then.`,
      });
      reload();
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Outdated documents" className={styles.stack}>
      <div className={styles.row}>
        <p className={ui.muted}>
          These documents were indexed without a review, or under rules that changed since. A new
          review makes a new version of them, and whoever starts it approves it under Reviews.
        </p>
        <button
          type="button"
          className={ui.button}
          disabled={!picked.length || picked.length > MOST || busy}
          onClick={() => void start()}
        >
          {busy ? "Starting…" : picked.length ? `Review ${picked.length} again` : "Review again"}
        </button>
      </div>
      {picked.length > MOST && (
        <p className={ui.notice}>At most {MOST} documents can be started at once.</p>
      )}
      <NoticeLine notice={notice} />
      <LoadState loaded={!!data} failed={failed} what="the documents" onRetry={reload} />
      {data?.length === 0 && (
        <p className={ui.empty}>
          <strong>Every indexed document follows the rules in use</strong>
          Documents show here after a policy changed.
        </p>
      )}
      {all.length > 0 && (
        <>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={every}
              onChange={() =>
                setChosen(every ? new Set() : new Set(first.map((d) => d.document_id)))
              }
            />
            {all.length > MOST ? `Choose the first ${MOST} of ${all.length}` : "Choose all"}
          </label>
          <ul className={styles.items}>
            {all.map((d) => (
              <li key={d.document_id} aria-label={d.title}>
                <input
                  type="checkbox"
                  aria-label={`Choose ${d.title}`}
                  checked={chosen.has(d.document_id)}
                  onChange={() => {
                    const next = new Set(chosen);
                    if (!next.delete(d.document_id)) next.add(d.document_id);
                    setChosen(next);
                  }}
                />
                <span className={styles.itemName}>
                  <strong>{d.title}</strong>
                  <span className={ui.muted}>
                    {departmentNames(me, d.department_ids)},{" "}
                    {categories.find((c) => c.id === d.category_id)?.name ?? "General"}
                  </span>
                  {problems.has(d.document_id) && (
                    <span className={styles.why} role="alert">
                      {problems.get(d.document_id)}
                    </span>
                  )}
                </span>
                <span className={styles.reason}>
                  {d.reason === "never_reviewed"
                    ? "Never reviewed"
                    : `Rules changed: ${d.changed_types.map(typeName).join(", ")}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
