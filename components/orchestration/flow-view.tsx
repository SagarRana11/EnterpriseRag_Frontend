"use client";

import type { Flow, Lane, Stage } from "@/lib/agent/flow";

import { Inspector } from "./inspector";
import { seconds, summary } from "./labels";
import styles from "./orchestration.module.css";

type Props = { flow: Flow; now: number; selected: string | null; onSelect: (id: string) => void };

const STATUS_TEXT = {
  pending: "waiting",
  running: "running",
  done: "done",
  failed: "failed",
  fallback: "fell back",
} as const;

function Node({
  id,
  title,
  stage,
  flow,
  now,
  selected,
  onSelect,
}: Props & { id: string; title: string; stage: Stage }) {
  const kind = id.replace(/^round-\d+-/, "");
  return (
    <li className={styles.node} data-status={stage.status}>
      <span className={styles.dot} aria-hidden="true" />
      <button
        type="button"
        className={styles.nodeButton}
        aria-pressed={selected === id}
        disabled={stage.status === "pending"}
        onClick={() => onSelect(id)}
      >
        <span className={styles.nodeHead}>
          <span className={styles.nodeTitle}>{title}</span>
          <span className={styles.nodeTime}>{seconds(stage, now)}</span>
        </span>
        <span className={styles.nodeSummary}>
          {summary(kind, stage, flow) || STATUS_TEXT[stage.status]}
        </span>
        <span className={styles.srOnly}>{STATUS_TEXT[stage.status]}</span>
      </button>
      {selected === id && (
        <div className={styles.dropdown}>
          <Inspector flow={flow} id={id} onClose={() => onSelect(id)} />
        </div>
      )}
    </li>
  );
}

function Lanes({
  flow,
  lanes,
  status,
  selected,
  onSelect,
}: {
  flow: Flow;
  lanes: Lane[];
  status: Stage["status"];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <li
      className={styles.fork}
      data-status={status}
      style={{ "--lanes": lanes.length } as React.CSSProperties}
    >
      <ol className={styles.lanes} aria-label="Sub-questions">
        {lanes.map((lane, i) => (
          <li key={i} className={styles.lane}>
            <button
              type="button"
              className={styles.laneButton}
              aria-pressed={selected === `lane-${i}`}
              onClick={() => onSelect(`lane-${i}`)}
            >
              <span className={styles.laneIndex}>Part {i + 1}</span>
              <span className={styles.laneQuestion}>{lane.subquestion}</span>
              {lane.expansions.length > 0 && (
                <span className={styles.chips}>
                  {lane.expansions.map((e) => (
                    <span key={e} className={styles.chip}>
                      {e}
                    </span>
                  ))}
                </span>
              )}
              {lane.hyde && <span className={styles.hyde}>Draft: {lane.hyde}</span>}
            </button>
          </li>
        ))}
      </ol>
      {selected?.startsWith("lane-") && (
        <div className={styles.dropdown}>
          <Inspector flow={flow} id={selected} onClose={() => onSelect(selected)} />
        </div>
      )}
    </li>
  );
}

// FR-WEBORCH-04: the spine. L2 forks into one lane per sub-question and rejoins at search.
export function FlowView(props: Props) {
  const { flow } = props;
  const l2 = flow.route === "l2";
  const terminal = flow.route === "small_talk" || flow.route === "out_of_scope";
  const showRewrite = flow.rewrite.status !== "pending" || (!terminal && flow.route !== null);
  return (
    <ol className={styles.spine} aria-label="Agent steps" aria-live="polite">
      <Node {...props} id="classify" title="Understand" stage={flow.classify} />
      {!terminal && showRewrite && (
        <Node {...props} id="rewrite" title="Rewrite" stage={flow.rewrite} />
      )}
      {l2 && <Node {...props} id="plan" title="Plan" stage={flow.plan} />}
      {l2 && flow.plan.status !== "fallback" && (
        <Node {...props} id="enhance" title="Expand" stage={flow.enhance} />
      )}
      {l2 && flow.lanes.length > 0 && !flow.fallback && (
        <Lanes
          flow={flow}
          lanes={flow.lanes}
          status={flow.enhance.status}
          selected={props.selected}
          onSelect={props.onSelect}
        />
      )}
      {(!l2 || flow.fallback) && !terminal && (
        <Node {...props} id="l1Search" title="Search" stage={flow.l1Search} />
      )}
      {flow.rounds.map((r) => (
        <li key={r.loop} className={styles.round}>
          {r.loop > 0 && <span className={styles.roundMark}>Round {r.loop + 1}</span>}
          <ol className={styles.roundSteps}>
            <Node {...props} id={`round-${r.loop}-search`} title="Merged search" stage={r.search} />
            <Node
              {...props}
              id={`round-${r.loop}-evaluate`}
              title="Judge evidence"
              stage={r.evaluate}
            />
            {r.reformulate && (
              <Node
                {...props}
                id={`round-${r.loop}-reformulate`}
                title="Retry"
                stage={r.reformulate}
              />
            )}
          </ol>
        </li>
      ))}
      <Node {...props} id="answer" title={terminal ? "Reply" : "Answer"} stage={flow.answer} />
    </ol>
  );
}
