"use client";

import { useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import {
  FAILED_ITEMS_LIMIT,
  METRIC_HELP,
  METRIC_TEXT,
  METRICS,
  type MetricValue,
  type Report,
  type Result,
  type RunListItem,
  typeText,
} from "@/lib/evaluation/types";

import styles from "./evaluation.module.css";
import { LoadState, NoticeLine } from "./parts";
import { type Notice, useLoad, when } from "./use-load";

const score = (v: number | null | undefined) => (v == null ? "Not applicable" : v.toFixed(3));
const change = (v: number | null | undefined) =>
  v == null ? "Not applicable" : `${v > 0 ? "+" : ""}${v.toFixed(3)}`;
const seconds = (ms: number | null | undefined) =>
  ms == null ? "Not measured" : `${(ms / 1000).toFixed(1)} s`;

// FR-WEBEVAL-07: an error and a metric that does not apply are words, never 0.
export const metricText = (m: MetricValue | undefined) =>
  m?.error ? "Error" : score(m?.value ?? null);

// Backend reasons name metrics by key; show them as the table does.
const plain = (reason: string) =>
  METRICS.reduce((text, m) => text.replaceAll(m, METRIC_TEXT[m]), reason);

// FR-WEBEVAL-05/06: rendered only for a finished run, so a verdict never shows early.
export function RunReport({ run, baselines }: { run: RunListItem; baselines: RunListItem[] }) {
  const { authFetch } = useSession();
  const [baseline, setBaseline] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const base = `/api/admin/eval/runs/${run.id}`;
  const query = baseline ? `?baseline=${baseline}` : "";
  const report = useLoad<Report>(`${base}/report${query}`);
  const results = useLoad<Result[]>(`${base}/results`);

  const download = async () => {
    setNotice(null);
    try {
      const resp = await authFetch(`${base}/report${query ? `${query}&` : "?"}format=md`);
      if (!resp.ok) throw new Error(String(resp.status));
      const url = URL.createObjectURL(await resp.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `evaluation-${run.id.slice(0, 8)}.md`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setNotice({ kind: "error", text: "Could not download the report. Try again." });
    }
  };

  return (
    <>
      <div className={styles.formRow}>
        <label className={ui.field}>
          Compare with
          <select
            className={ui.input}
            value={baseline}
            onChange={(e) => setBaseline(e.target.value)}
          >
            <option value="">No earlier run</option>
            {baselines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label || "Unlabelled"}, {r.golden_set} v{r.golden_version}, {when(r.created_at)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={ui.secondary} onClick={() => void download()}>
          <Icon name="download" size={16} />
          Download report
        </button>
      </div>
      <NoticeLine notice={notice} />
      <LoadState
        loaded={!!report.data}
        failed={report.failed}
        what="the report"
        onRetry={report.reload}
      />
      {report.data && <Verdict report={report.data} compared={!!baseline} />}
      {report.data && <Scores report={report.data} />}
      {report.data && (
        <Problems
          ids={report.data.failed_items.map((f) => f.id)}
          results={results.data}
          failed={results.failed}
          onRetry={results.reload}
        />
      )}
    </>
  );
}

function Verdict({ report, compared }: { report: Report; compared: boolean }) {
  const { gate } = report;
  return (
    <div className={ui.panel}>
      <p className={styles.verdict}>
        <span className={ui.status} data-tone={gate.passed ? "ok" : "bad"}>
          {gate.passed ? "Pass" : "Fail"}
        </span>
        {!gate.passed
          ? "This run does not meet the bar."
          : compared
            ? "No regression found."
            : "No unanswerable question was answered."}
      </p>
      {gate.reasons.length > 0 && (
        <ul className={styles.reasons}>
          {gate.reasons.map((r) => (
            <li key={r}>{plain(r)}</li>
          ))}
        </ul>
      )}
      <p className={ui.muted}>
        {compared
          ? `Fails when ${gate.gated_metrics.map(plain).join(" or ")} drops by more than ${gate.max_drop}, or when an unanswerable question is answered.`
          : "Choose an earlier run to also check that the scores did not drop."}
      </p>
    </div>
  );
}

function Scores({ report }: { report: Report }) {
  const { summary, gate } = report;
  return (
    <>
      <div className={styles.tableWrap} role="region" aria-label="Scores" tabIndex={0}>
        <table className={styles.table}>
          <caption>Average scores, from 0 to 1</caption>
          <thead>
            <tr>
              <th scope="col">Measure</th>
              <th scope="col">Score</th>
              {gate.deltas && <th scope="col">Change</th>}
            </tr>
          </thead>
          <tbody>
            {METRICS.map((m) => (
              <tr key={m}>
                <th scope="row">
                  {METRIC_TEXT[m]}
                  <span className={ui.muted}>{METRIC_HELP[m]}</span>
                </th>
                <td>{score(summary.means[m])}</td>
                {gate.deltas && <td>{change(gate.deltas[m])}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>Questions</dt>
          <dd>{summary.items ?? 0}</dd>
        </div>
        <div>
          <dt>Scoring errors</dt>
          <dd>{summary.errors ?? 0}</dd>
        </div>
        <div>
          <dt>Typical answer time</dt>
          <dd>{seconds(summary.latency_ms?.p50)}</dd>
        </div>
        <div>
          <dt>Slowest 5% take over</dt>
          <dd>{seconds(summary.latency_ms?.p95)}</dd>
        </div>
      </dl>
      <div
        className={styles.tableWrap}
        role="region"
        aria-label="Scores by question type"
        tabIndex={0}
      >
        <table className={styles.table}>
          <caption>By question type</caption>
          <thead>
            <tr>
              <th scope="col">Type</th>
              <th scope="col">Questions</th>
              {METRICS.map((m) => (
                <th key={m} scope="col">
                  {METRIC_TEXT[m]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(summary.by_type ?? {}).map(([type, row]) => (
              <tr key={type}>
                <th scope="row">{typeText(type)}</th>
                <td>{row.items}</td>
                {METRICS.map((m) => (
                  <td key={m}>{score(row[m])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// Items with a score under 0.5 or an error, as the backend report picks them.
function Problems({
  ids,
  results,
  failed,
  onRetry,
}: {
  ids: string[];
  results: Result[] | null;
  failed: boolean;
  onRetry: () => void;
}) {
  const byId = new Map(results?.map((r) => [r.item_key, r]));
  return (
    <section aria-labelledby="problems-title">
      <div className={ui.sectionHead}>
        <h2 id="problems-title">
          Questions to look at<span className={ui.count}>{ids.length}</span>
        </h2>
      </div>
      {ids.length === 0 && <p className={ui.muted}>Every question scored 0.5 or more.</p>}
      {ids.length >= FAILED_ITEMS_LIMIT && (
        <p className={ui.muted}>Only the first {FAILED_ITEMS_LIMIT} are listed.</p>
      )}
      {ids.length > 0 && (
        <LoadState loaded={!!results} failed={failed} what="the answers" onRetry={onRetry} />
      )}
      <ul className={styles.list}>
        {ids.map((id) => {
          const r = byId.get(id);
          if (!r) return null;
          return (
            <li key={id} className={styles.entry}>
              <details className={styles.problem}>
                <summary>
                  <Icon name="chevron" size={13} />
                  <span>{r.question}</span>
                  <span className={ui.muted}>{typeText(r.type)}</span>
                </summary>
                <div className={styles.detail}>
                  <dl className={styles.qa}>
                    <dt>Answer</dt>
                    <dd>{r.answer || "No answer was given."}</dd>
                    {METRICS.map((m) => {
                      const why = r.metrics[m]?.error || r.metrics[m]?.reason;
                      return (
                        <div key={m}>
                          <dt>{METRIC_TEXT[m]}</dt>
                          <dd>
                            {metricText(r.metrics[m])}
                            {why && <span className={ui.muted}>{why}</span>}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
