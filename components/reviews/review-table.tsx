"use client";

import { useEffect, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { LoadState, NoticeLine } from "@/components/evaluation/parts";
import { detail, type Notice, useLoad } from "@/components/evaluation/use-load";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import ui from "@/components/ui/ui.module.css";
import { departmentNames } from "@/lib/access/department-view";
import { ago } from "@/lib/documents";
import type { BulkResult, Category, ReviewSummary } from "@/lib/privacy/types";
import { STATE } from "@/lib/privacy/words";

import styles from "./reviews.module.css";

const MOST = 100; // backend BulkApproveIn

type Show = "all" | "mine" | "decide" | "approve" | "overdue";
const SHOW: { key: Show; label: string; empty: string }[] = [
  { key: "all", label: "All", empty: "No document waits for a review" },
  { key: "mine", label: "Mine", empty: "None of your documents wait for a review" },
  { key: "decide", label: "Needs my decision", empty: "No request waits for you" },
  { key: "approve", label: "Ready to approve", empty: "Nothing is ready for you to approve" },
  { key: "overdue", label: "Overdue", empty: "Nothing is overdue" },
];

const REFUSED: Record<Exclude<BulkResult["result"], "approved">, string> = {
  conflict: "Not approved: it changed or a request is open. Open it and look again.",
  forbidden: "Not approved: you may not approve this one.",
  not_found: "Not approved: it is gone, or you can no longer open it.",
};

// FR-WEBPII-12, FR-WEBPII-13: everything that waits, and approving several at once.
export function ReviewTable({
  categories,
  reviewOn,
  onOpen,
  pollMs = 5000,
}: {
  categories: Category[];
  // Null while it is not known.
  reviewOn: boolean | null;
  onOpen: (id: string) => void;
  pollMs?: number;
}) {
  const { authFetch, user } = useSession();
  const { me } = useAccess();
  const { data, failed, answer, reload } = useLoad<ReviewSummary[]>("/api/privacy/reviews");
  const [show, setShow] = useState<Show>("all");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [problems, setProblems] = useState<ReadonlyMap<string, string>>(new Map());
  // What was on the page when the question came; the list goes on loading behind it.
  const [asking, setAsking] = useState<ReviewSummary[] | null>(null);
  const [beat, setBeat] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const running = data?.some((r) => r.state === "evaluating" || r.state === "releasing") ?? false;
  useEffect(() => {
    if (!running) return;
    // Counted from the last answer: asking faster than it comes would drop every one.
    const timer = setTimeout(() => (document.hidden ? setBeat((n) => n + 1) : reload()), pollMs);
    return () => clearTimeout(timer);
  }, [answer, beat, pollMs, reload, running]);

  const all = data ?? [];
  const has: Record<Show, (r: ReviewSummary) => boolean> = {
    all: () => true,
    mine: (r) => r.owner_id === user?.id,
    decide: (r) => r.can_decide,
    approve: (r) => r.can_approve,
    overdue: (r) => r.overdue,
  };
  const shown = all.filter(has[show]);
  const ready = shown.filter((r) => r.can_approve);
  // What can still be approved now; a review that moved on drops out by itself.
  const picked = all.filter((r) => r.can_approve && chosen.has(r.id));
  const asked = asking ?? [];
  const unopened = asked.filter((r) => !r.viewed);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const count = (n: number) => (n === 1 ? "1 document" : `${n} documents`);

  const toggle = (id: string) =>
    setChosen((before) => {
      const next = new Set(before);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const every = ready.length > 0 && ready.every((r) => chosen.has(r.id));

  const approve = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const resp = await authFetch("/api/privacy/reviews/bulk-approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: asked.map((r) => ({ review_id: r.id, revision: r.revision })),
        }),
      });
      if (!resp.ok) {
        setNotice({
          kind: "error",
          text: await detail(resp, `Could not approve (${resp.status}). Try again.`),
        });
        return;
      }
      const results = (await resp.json()) as BulkResult[];
      const refused = results.filter((r) => r.result !== "approved");
      setProblems(
        new Map(
          refused.map((r) => [
            r.review_id,
            r.result === "forbidden" && r.detail
              ? `Not approved: ${r.detail}.`
              : REFUSED[r.result as keyof typeof REFUSED],
          ]),
        ),
      );
      setChosen(new Set(refused.map((r) => r.review_id)));
      const titles = refused.map((r) => all.find((a) => a.id === r.review_id)?.title ?? "one");
      const done = results.length - refused.length;
      setNotice(
        refused.length
          ? {
              kind: "error",
              text: `${count(done)} approved. Not approved: ${titles.join(", ")}.`,
            }
          : { kind: "ok", text: `${count(done)} approved. They are released to the index now.` },
      );
      reload();
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Look at the list again." });
      reload();
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };

  return (
    <section aria-label="Waiting reviews" className={styles.list}>
      <div className={styles.tools}>
        <div className={styles.switch} role="group" aria-label="Reviews to show">
          {SHOW.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={show === s.key}
              onClick={() => setShow(s.key)}
            >
              {s.label}
              <span className={ui.count}>{data ? all.filter(has[s.key]).length : ""}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className={ui.button}
          disabled={!picked.length || picked.length > MOST || busy}
          onClick={() => {
            setNotice(null);
            setAsking(picked);
          }}
        >
          {picked.length ? `Approve ${count(picked.length)}` : "Approve"}
        </button>
      </div>
      {picked.length > MOST && (
        <p className={ui.notice}>At most {MOST} documents can be approved at once.</p>
      )}
      <NoticeLine notice={notice} />
      <LoadState loaded={!!data} failed={failed} what="the reviews" onRetry={reload} />
      {data && !shown.length && (
        <p className={ui.empty}>
          <strong>{SHOW.find((s) => s.key === show)?.empty}</strong>
          {reviewOn === false
            ? "The review step is switched off on this server, so new documents are masked and indexed without a review."
            : show === "all" && "New documents appear here before people can search them."}
        </p>
      )}
      {shown.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">
                  <input
                    type="checkbox"
                    aria-label="Choose all that are ready to approve"
                    disabled={!ready.length}
                    checked={every}
                    onChange={() =>
                      setChosen(
                        every
                          ? new Set()
                          : new Set([...chosen, ...ready.slice(0, MOST).map((r) => r.id)]),
                      )
                    }
                  />
                </th>
                <th scope="col">Document</th>
                <th scope="col">State</th>
                <th scope="col">Personal data found</th>
                <th scope="col">Waiting</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} aria-label={r.title}>
                  <td>
                    {r.can_approve && (
                      <input
                        type="checkbox"
                        aria-label={`Choose ${r.title}`}
                        checked={chosen.has(r.id)}
                        onChange={() => toggle(r.id)}
                      />
                    )}
                  </td>
                  <td className={styles.titleCell}>
                    <button type="button" className={styles.open} onClick={() => onOpen(r.id)}>
                      {r.title}
                    </button>
                    <span className={ui.muted}>
                      {[
                        departmentNames(me, r.department_ids),
                        names.get(r.category_id),
                        r.owner_id === user?.id ? "uploaded by you" : r.owner_email,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                    {problems.has(r.id) && (
                      <span className={styles.why} role="alert">
                        {problems.get(r.id)}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className={styles.states}>
                      <span className={ui.status} data-tone={STATE[r.state].tone}>
                        {STATE[r.state].text}
                      </span>
                      {r.overdue && (
                        <span className={ui.status} data-tone="bad">
                          Overdue
                        </span>
                      )}
                    </span>
                    {r.open_requests > 0 && (
                      <span className={ui.muted}>
                        {r.open_requests === 1
                          ? "1 open request"
                          : `${r.open_requests} open requests`}
                      </span>
                    )}
                  </td>
                  <td>
                    {r.state === "evaluating" ? "" : r.detections}
                    {r.uncertain > 0 && <span className={ui.muted}>{r.uncertain} uncertain</span>}
                  </td>
                  <td>{r.waiting_since ? ago(r.waiting_since).replace(" ago", "") : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {asking && (
        <Dialog title={`Approve ${count(asked.length)}?`} onClose={() => !busy && setAsking(null)}>
          <p>
            Their masked text becomes searchable for everyone who may read these documents. What the
            check did not find stays readable.
          </p>
          {/* D-0226 */}
          {unopened.length > 0 && (
            <div className={ui.notice} role="note">
              <strong>
                {unopened.length === asked.length
                  ? asked.length === 1
                    ? "You never opened it."
                    : `You never opened any of these ${asked.length}.`
                  : `You never opened ${unopened.length} of these ${asked.length}.`}
              </strong>
              <ul className={styles.unopened}>
                {unopened.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    {r.title} ({r.detections} found)
                  </li>
                ))}
                {unopened.length > 5 && <li>and {unopened.length - 5} more</li>}
              </ul>
            </div>
          )}
          <DialogActions>
            <button
              type="button"
              className={ui.ghost}
              disabled={busy}
              onClick={() => setAsking(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={ui.button}
              disabled={busy}
              onClick={() => void approve()}
            >
              {busy ? "Approving…" : `Approve ${count(asked.length)}`}
            </button>
          </DialogActions>
        </Dialog>
      )}
    </section>
  );
}
