"use client";

import { type Flow, hits, type Stage } from "@/lib/agent/flow";

import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";

import styles from "./orchestration.module.css";

function stageOf(flow: Flow, id: string): Stage | null {
  const round = /^round-(\d+)-(search|evaluate|reformulate)$/.exec(id);
  if (round) {
    const r = flow.rounds[Number(round[1])];
    if (!r) return null;
    return round[2] === "search" ? r.search : round[2] === "evaluate" ? r.evaluate : r.reformulate;
  }
  const keyed: Record<string, Stage> = {
    classify: flow.classify,
    rewrite: flow.rewrite,
    plan: flow.plan,
    enhance: flow.enhance,
    l1Search: flow.l1Search,
    answer: flow.answer,
  };
  return keyed[id] ?? null;
}

function Strings({ label, items }: { label: string; items: unknown }) {
  const list = Array.isArray(items) ? items.map(String) : [];
  if (!list.length) return null;
  return (
    <div className={styles.field}>
      <h4>{label}</h4>
      <ul className={styles.plainList}>
        {list.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </div>
  );
}

function pages(a: number | null, b: number | null): string {
  if (a === null) return "";
  return b !== null && b !== a ? `pages ${a}–${b}` : `page ${a}`;
}

// FR-WEBORCH-05: what the selected node received and decided.
export function Inspector({ flow, id, onClose }: { flow: Flow; id: string; onClose: () => void }) {
  const lane = /^lane-(\d+)$/.exec(id);
  if (lane) {
    const l = flow.lanes[Number(lane[1])];
    if (!l) return null;
    return (
      <section className={styles.inspector} aria-label="Step details">
        <header className={styles.inspectorHead}>
          <h3>Part {Number(lane[1]) + 1}</h3>
          <button
            type="button"
            className={ui.iconButton}
            aria-label="Close details"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </button>
        </header>
        <p className={styles.lead}>{l.subquestion}</p>
        <Strings label="Alternative phrasings" items={l.expansions} />
        {l.hyde && (
          <div className={styles.field}>
            <h4>Draft answer used for semantic search (HyDE)</h4>
            <p className={styles.quote}>{l.hyde}</p>
          </div>
        )}
      </section>
    );
  }
  const stage = stageOf(flow, id);
  if (!stage) return null;
  const d = stage.data ?? {};
  const h = hits(stage);
  const used = flow.answer.data?.cited;
  const cited = new Set(Array.isArray(used) ? (used as unknown[]) : []);
  return (
    <section className={styles.inspector} aria-label="Step details">
      <header className={styles.inspectorHead}>
        <h3>{TITLES[id.replace(/^round-\d+-/, "")] ?? id}</h3>
        <button
          type="button"
          className={ui.iconButton}
          aria-label="Close details"
          onClick={onClose}
        >
          <Icon name="close" size={16} />
        </button>
      </header>
      {stage.status === "running" && (
        <p className={styles.muted}>Running now. Details appear when this step finishes.</p>
      )}
      {typeof d.query === "string" && <p className={styles.lead}>{d.query}</p>}
      {typeof d.intent === "string" && (
        <dl className={styles.facts}>
          <dt>Intent</dt>
          <dd>{d.intent.replace(/_/g, " ")}</dd>
          <dt>Complex</dt>
          <dd>{d.complex ? "yes" : "no"}</dd>
          <dt>Path</dt>
          <dd>{String(d.route ?? "").toUpperCase()}</dd>
        </dl>
      )}
      <Strings label="Sub-questions" items={d.subquestions} />
      <Strings label="Queries sent" items={d.queries} />
      <Strings label="Missing evidence" items={d.missing} />
      {typeof d.sufficient === "boolean" && (
        <p className={d.sufficient ? styles.verdictOk : styles.verdictWarn}>
          {d.sufficient ? "Enough evidence to answer." : "Not enough evidence yet."}
        </p>
      )}
      {typeof d.hyde_count === "number" && d.hyde_count > 0 && (
        <p className={styles.muted}>
          {d.hyde_count === 1 ? "1 drafted answer" : `${d.hyde_count} drafted answers`} searched
          alongside the queries.
        </p>
      )}
      {Array.isArray(d.degraded) && d.degraded.length > 0 && (
        <p className={styles.verdictWarn}>Degraded: {d.degraded.join(", ")}</p>
      )}
      {typeof d.error === "string" && (
        <p className={styles.verdictBad}>{d.error.replace(/_/g, " ")}</p>
      )}
      {h.length > 0 && (
        <ol className={styles.hits} aria-label="Retrieved chunks">
          {h.map((x) => (
            <li key={`${x.n}-${x.document_id}`} className={styles.hit} data-cited={cited.has(x.n)}>
              <div className={styles.hitHead}>
                <span className={styles.hitRank}>{x.n}</span>
                <span className={styles.hitTitle}>{x.title}</span>
                <span className={styles.hitScore}>
                  <span
                    className={styles.bar}
                    style={
                      {
                        "--w": `${Math.round(Math.min(1, Math.max(0, x.score)) * 100)}%`,
                      } as React.CSSProperties
                    }
                  />
                  {x.score.toFixed(2)}
                </span>
              </div>
              <p className={styles.hitMeta}>
                {[x.section.join(" › "), pages(x.page_start, x.page_end)]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              <p className={styles.snippet}>
                <span>{x.snippet}</span>
              </p>
            </li>
          ))}
        </ol>
      )}
      {Array.isArray(d.cited) && (
        <p className={styles.muted}>Sources used: {d.cited.length ? d.cited.join(", ") : "none"}</p>
      )}
      <details className={styles.raw}>
        <summary>Raw trace</summary>
        <pre>{JSON.stringify(d, null, 2)}</pre>
      </details>
    </section>
  );
}

const TITLES: Record<string, string> = {
  classify: "Understand",
  rewrite: "Rewrite",
  plan: "Plan",
  enhance: "Expand",
  l1Search: "Search",
  search: "Merged search",
  evaluate: "Judge evidence",
  reformulate: "Retry",
  answer: "Answer",
};
