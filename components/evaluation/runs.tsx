"use client";

import { type FormEvent, useEffect, useState } from "react";

import { DepartmentScopeSelect } from "@/components/access/department-scope";
import { useSession } from "@/components/auth/session-provider";
import ui from "@/components/ui/ui.module.css";
import { type DepartmentScope, scopeField } from "@/lib/access/tags";
import type { GoldenSet, Run, RunListItem } from "@/lib/evaluation/types";

import styles from "./evaluation.module.css";
import { LoadState, NoticeLine } from "./parts";
import { RunReport } from "./run-report";
import { detail, type Notice, useLoad, when } from "./use-load";

export const POLL_MS = 5000;

const STATUS: Record<Run["status"], { text: string; tone: string }> = {
  pending: { text: "Waiting", tone: "busy" },
  running: { text: "Running", tone: "busy" },
  done: { text: "Finished", tone: "ok" },
  failed: { text: "Failed", tone: "bad" },
};
const active = (r: Run) => r.status === "pending" || r.status === "running";
export const runName = (r: RunListItem) => r.label || `${r.golden_set} v${r.golden_version}`;

// FR-WEBEVAL-04/05/08: start a run, follow it in the list, read the open one's report.
export function Runs() {
  const runs = useLoad<RunListItem[]>("/api/admin/eval/runs");
  const { data, failed, reload } = runs;
  const [selected, setSelected] = useState<string | null>(null);

  // The list carries every run's status, so one poll follows them all until none is active.
  const waiting = data?.some(active) ?? false;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(reload, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, reload]);

  const current = data?.find((r) => r.id === selected) ?? data?.[0];
  return (
    <div className={styles.columns} data-wide="detail">
      <div className={styles.stack}>
        <StartRun
          onStarted={(run) => {
            setSelected(run.id);
            reload();
          }}
        />
        <section aria-labelledby="runs-title">
          <div className={ui.sectionHead}>
            <h2 id="runs-title">
              Runs<span className={ui.count}>{data?.length ?? ""}</span>
            </h2>
          </div>
          <LoadState loaded={!!data} failed={failed} what="runs" onRetry={reload} />
          {data?.length === 0 && (
            <p className={ui.empty}>
              <strong>No runs yet</strong>
              Start one to see how well the assistant answers.
            </p>
          )}
          <ul className={styles.list}>
            {data?.map((r) => (
              <li key={r.id} className={styles.row} data-current={r.id === current?.id}>
                <div className={styles.rowText}>
                  <button
                    type="button"
                    className={styles.open}
                    aria-current={r.id === current?.id ? "true" : undefined}
                    onClick={() => setSelected(r.id)}
                  >
                    {runName(r)}
                  </button>
                  <span className={ui.muted}>
                    {r.label && `${r.golden_set} v${r.golden_version}, `}
                    {when(r.created_at)}
                  </span>
                </div>
                <span className={ui.status} data-tone={STATUS[r.status].tone}>
                  {STATUS[r.status].text}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {current && (
        <section aria-labelledby="run-title" className={styles.stack}>
          <div className={ui.sectionHead}>
            <h2 id="run-title">{runName(current)}</h2>
          </div>
          {active(current) && (
            <p role="status" className={ui.muted}>
              The assistant is answering each question in turn. This can take an hour or more, and
              you can leave this page.
            </p>
          )}
          {current.status === "failed" && (
            <p role="alert" className={ui.alert}>
              This run stopped before it finished{current.error ? ` (${current.error})` : ""}. Start
              a new one to try again.
            </p>
          )}
          {current.status === "done" && (
            <RunReport
              key={current.id}
              run={current}
              baselines={(data ?? []).filter((r) => r.status === "done" && r.id !== current.id)}
            />
          )}
        </section>
      )}
    </div>
  );
}

function StartRun({ onStarted }: { onStarted: (run: Run) => void }) {
  const { authFetch } = useSession();
  const sets = useLoad<GoldenSet[]>("/api/admin/eval/golden-sets");
  const [setId, setSetId] = useState("");
  const [scope, setScope] = useState<DepartmentScope>([]);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  // Newest version first within each name; the first is chosen until another is.
  const options = [...(sets.data ?? [])].sort(
    (a, b) => a.name.localeCompare(b.name) || b.version - a.version,
  );
  const chosen = options.find((s) => s.id === setId) ?? options[0];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!chosen) return;
    setBusy(true);
    try {
      const resp = await authFetch("/api/admin/eval/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          golden_set: chosen.name,
          version: chosen.version,
          label: label.trim(),
          ...scopeField(scope),
        }),
      });
      if (resp.ok) {
        setLabel("");
        setNotice({ kind: "ok", text: "Run started." });
        onStarted((await resp.json()) as Run);
      } else {
        setNotice({ kind: "error", text: await detail(resp, "Could not start the run.") });
      }
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={styles.stack} aria-labelledby="start-title" onSubmit={(e) => void submit(e)}>
      <div className={ui.sectionHead}>
        <h2 id="start-title">Start a run</h2>
      </div>
      <NoticeLine notice={notice} />
      <LoadState
        loaded={!!sets.data}
        failed={sets.failed}
        what="question sets"
        onRetry={sets.reload}
      />
      {sets.data?.length === 0 && (
        <p className={ui.muted}>Import a question set first, under Question sets.</p>
      )}
      <label className={ui.field}>
        Question set
        <select
          className={ui.input}
          value={chosen?.id ?? ""}
          disabled={!chosen}
          onChange={(e) => setSetId(e.target.value)}
        >
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} v{s.version} ({s.items})
            </option>
          ))}
        </select>
      </label>
      <label className={ui.field}>
        Label (optional)
        <input
          className={ui.input}
          value={label}
          maxLength={200}
          placeholder="What changed since the last run"
          onChange={(e) => setLabel(e.target.value)}
        />
      </label>
      <div className={styles.formRow}>
        <DepartmentScopeSelect authFetch={authFetch} value={scope} onChange={setScope} allowAll />
        <button type="submit" className={ui.button} disabled={busy || !chosen}>
          Start run
        </button>
      </div>
      {scope !== "all" && scope.length === 0 && (
        <p className={ui.muted}>Covers only your own departments and Org-wide.</p>
      )}
    </form>
  );
}
