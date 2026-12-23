"use client";

import { type KeyboardEvent, useState } from "react";

import { AccessPending } from "@/components/access/access-pending";
import { useAccess } from "@/components/access/access-provider";
import ui from "@/components/ui/ui.module.css";
import { isSuperAdmin } from "@/lib/access/ability";

import { DraftReview } from "./draft-review";
import styles from "./evaluation.module.css";
import { FeedbackQueue } from "./feedback-queue";
import { GoldenSets } from "./golden-sets";
import { Runs } from "./runs";

const TABS = [
  { key: "runs", label: "Runs", Panel: Runs },
  { key: "sets", label: "Question sets", Panel: GoldenSets },
  { key: "feedback", label: "Poor answers", Panel: FeedbackQueue },
  { key: "drafts", label: "Draft questions", Panel: DraftReview },
] as const;

// FR-WEBEVAL-02: a Super Admin sees every section; a Dept Admin only reviews drafts.
export function EvaluationPage() {
  const access = useAccess();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("runs");

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!isSuperAdmin(access.me)) {
    const deptAdmin = access.me?.departments.some((d) => d.role === "dept_admin");
    return (
      <div className={styles.page}>
        {deptAdmin ? (
          <DraftReview />
        ) : (
          <p className={ui.empty}>Only Super Admins and Dept Admins evaluate answers.</p>
        )}
      </div>
    );
  }

  const at = TABS.findIndex((t) => t.key === tab);
  const { Panel } = TABS[at];
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? TABS.length - 1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (at + step) % TABS.length;
    setTab(TABS[next].key);
    (e.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <div className={styles.page}>
      <div
        className={styles.tabs}
        role="tablist"
        aria-label="Evaluation sections"
        onKeyDown={onKeyDown}
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={t.key === tab}
            aria-controls="evaluation-panel"
            tabIndex={t.key === tab ? 0 : -1}
            className={styles.tab}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        id="evaluation-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className={styles.panel}
      >
        <Panel />
      </div>
    </div>
  );
}
