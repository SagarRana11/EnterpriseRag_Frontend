"use client";

import { type FormEvent, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { isSuperAdmin } from "@/lib/access/ability";
import { type Department, taggable } from "@/lib/access/tags";
import { type DraftForm, draftProblem, toEdit, toForm } from "@/lib/evaluation/draft";
import {
  type Draft,
  type DraftStatus,
  QUESTION_TYPES,
  TYPE_TEXT,
  typeText,
} from "@/lib/evaluation/types";

import styles from "./evaluation.module.css";
import { LoadState, NoticeLine } from "./parts";
import { detail, type Notice, useLoad } from "./use-load";

const STATUS_TEXT: Record<DraftStatus, string> = {
  pending: "To review",
  approved: "Approved",
  rejected: "Rejected",
};
const NEW_SET = "\n"; // cannot be a set name: the backend trims names

// FR-WEBEVAL-10..13: draft test questions, for Super Admins and Dept Admins.
export function DraftReview() {
  const [status, setStatus] = useState<DraftStatus>("pending");
  const drafts = useLoad<Draft[]>(`/api/eval/drafts?status=${status}`);
  const departments = useLoad<Department[]>("/api/departments");
  const sets = useLoad<string[]>("/api/eval/drafts/golden-sets");
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const names = new Map(departments.data?.map((d) => [d.id, d.name]));
  const decided = (text: string) => {
    setNotice({ kind: "ok", text });
    setOpen(null);
    drafts.reload();
    sets.reload();
  };

  return (
    <div className={styles.columns} data-wide="first">
      <section aria-labelledby="drafts-title" className={styles.stack}>
        <div className={ui.sectionHead}>
          <h2 id="drafts-title">
            Draft questions<span className={ui.count}>{drafts.data?.length ?? ""}</span>
          </h2>
          <div className={styles.tools}>
            <select
              className={ui.input}
              aria-label="Show drafts"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as DraftStatus);
                setOpen(null);
              }}
            >
              {(Object.keys(STATUS_TEXT) as DraftStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_TEXT[s]}
                </option>
              ))}
            </select>
            <button type="button" className={ui.secondary} onClick={drafts.reload}>
              Refresh
            </button>
          </div>
        </div>
        <NoticeLine notice={notice} />
        <LoadState
          loaded={!!drafts.data}
          failed={drafts.failed}
          what="drafts"
          onRetry={drafts.reload}
        />
        {drafts.data?.length === 0 && (
          <p className={ui.empty}>
            <strong>{status === "pending" ? "Nothing to review" : "None here"}</strong>
            {status === "pending"
              ? "Draft some questions from a department's documents to start."
              : "Drafts appear here once someone decides on them."}
          </p>
        )}
        <ul className={styles.list}>
          {drafts.data?.map((d) => (
            <li key={d.id} className={styles.entry}>
              <div className={styles.row} data-current={open === d.id}>
                <div className={styles.rowText}>
                  <button
                    type="button"
                    className={styles.open}
                    aria-expanded={open === d.id}
                    onClick={() => setOpen(open === d.id ? null : d.id)}
                  >
                    {d.question}
                  </button>
                  <span className={ui.muted}>
                    {typeText(d.type)},{" "}
                    {(d.department_id && names.get(d.department_id)) || "no department"},{" "}
                    {d.source === "feedback" ? "from a poor answer" : "drafted from documents"}
                  </span>
                </div>
              </div>
              {open === d.id &&
                (d.status === "pending" ? (
                  <Review
                    draft={d}
                    sets={sets.data}
                    setsFailed={sets.failed}
                    onRetrySets={sets.reload}
                    onDecided={decided}
                  />
                ) : (
                  <Decided draft={d} />
                ))}
            </li>
          ))}
        </ul>
      </section>
      <Generate
        departments={departments.data}
        failed={departments.failed}
        onRetry={departments.reload}
      />
    </div>
  );
}

function Decided({ draft }: { draft: Draft }) {
  return (
    <div className={styles.detail}>
      <dl className={styles.qa}>
        <dt>Expected answer</dt>
        <dd>{draft.answer ?? "None: this question cannot be answered."}</dd>
        {draft.evidence.map((e, i) => (
          <div key={i}>
            <dt>Evidence</dt>
            <dd>
              {e.doc}
              {e.all.length > 0 && <span className={ui.muted}>{e.all.join("; ")}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Review({
  draft,
  sets,
  setsFailed,
  onRetrySets,
  onDecided,
}: {
  draft: Draft;
  sets: string[] | null;
  setsFailed: boolean;
  onRetrySets: () => void;
  onDecided: (text: string) => void;
}) {
  const { authFetch } = useSession();
  const [form, setForm] = useState<DraftForm>(() => toForm(draft));
  const [choice, setChoice] = useState("");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<Notice>(null);

  const answerable = form.type !== "unanswerable";
  const target = choice === NEW_SET ? newName.trim() : choice;
  const change = (part: Partial<DraftForm>) => setForm((f) => ({ ...f, ...part }));
  const changeEvidence = (at: number, part: Partial<DraftForm["evidence"][number]>) =>
    change({ evidence: form.evidence.map((e, i) => (i === at ? { ...e, ...part } : e)) });

  const decide = async (body: object, done: string) => {
    setBusy(true);
    setError(null);
    try {
      const resp = await authFetch(`/api/eval/drafts/${draft.id}/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.ok) return onDecided(done);
      setError({ kind: "error", text: await detail(resp, "Could not save the decision.") });
    } catch {
      setError({ kind: "error", text: "Could not reach the server. Try again." });
    }
    setBusy(false);
  };

  const approve = (event: FormEvent) => {
    event.preventDefault();
    const problem =
      draftProblem(form) ?? (target ? null : "Choose the question set this belongs to.");
    if (problem) return setError({ kind: "error", text: problem });
    if (choice === NEW_SET && sets?.includes(target))
      return setError({ kind: "error", text: `${target} already exists. Choose it in the list.` });
    void decide(
      { action: "approve", golden_set: target, edit: toEdit(form) },
      `Question added to ${target}.`,
    );
  };

  return (
    <form className={styles.detail} aria-label="Review draft" onSubmit={approve}>
      <label className={ui.field}>
        Question
        <textarea
          className={ui.input}
          rows={2}
          value={form.question}
          onChange={(e) => change({ question: e.target.value })}
        />
      </label>
      <label className={ui.field}>
        Type
        <select
          className={ui.input}
          value={form.type}
          onChange={(e) => change({ type: e.target.value })}
        >
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_TEXT[t]}
            </option>
          ))}
        </select>
      </label>
      {answerable ? (
        <>
          <label className={ui.field}>
            Expected answer
            <textarea
              className={ui.input}
              rows={4}
              value={form.answer}
              onChange={(e) => change({ answer: e.target.value })}
            />
          </label>
          {form.evidence.map((e, i) => (
            <fieldset key={i} className={styles.evidence}>
              <legend>Evidence {i + 1}</legend>
              <label className={ui.field}>
                Document code or title
                <input
                  className={ui.input}
                  value={e.doc}
                  onChange={(ev) => changeEvidence(i, { doc: ev.target.value })}
                />
              </label>
              <label className={ui.field}>
                Phrases the cited passage must contain, one per line
                <textarea
                  className={ui.input}
                  rows={2}
                  value={e.phrases}
                  onChange={(ev) => changeEvidence(i, { phrases: ev.target.value })}
                />
              </label>
              {!e.phrases.trim() && (
                <p className={ui.notice}>
                  Add a phrase. Without one, citing any part of this document counts as correct.
                </p>
              )}
              <button
                type="button"
                className={`${ui.ghost} ${ui.small}`}
                onClick={() => change({ evidence: form.evidence.filter((_, at) => at !== i) })}
              >
                Remove evidence {i + 1}
              </button>
            </fieldset>
          ))}
          <button
            type="button"
            className={`${ui.secondary} ${ui.small}`}
            onClick={() =>
              change({
                evidence: [...form.evidence, { doc: "", phrases: "", grade: 3, row: false }],
              })
            }
          >
            <Icon name="plus" size={14} />
            Add evidence
          </button>
        </>
      ) : (
        <p className={ui.muted}>
          The assistant should say it does not know, so there is no answer or evidence.
        </p>
      )}
      {(setsFailed || !sets) && (
        <LoadState loaded={!!sets} failed={setsFailed} what="question sets" onRetry={onRetrySets} />
      )}
      <label className={ui.field}>
        Add to question set
        <select
          className={ui.input}
          value={choice}
          disabled={!sets}
          onChange={(e) => setChoice(e.target.value)}
        >
          <option value="">Choose a set</option>
          {sets?.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
          <option value={NEW_SET}>New set…</option>
        </select>
      </label>
      {choice === NEW_SET && (
        <label className={ui.field}>
          New set name
          <input
            className={ui.input}
            value={newName}
            maxLength={120}
            onChange={(e) => setNewName(e.target.value)}
          />
        </label>
      )}
      <NoticeLine notice={error} />
      <div className={styles.buttons}>
        <button type="submit" className={ui.button} disabled={busy}>
          Approve question
        </button>
        <button
          type="button"
          className={ui.ghost}
          disabled={busy}
          onClick={() => setRejecting(true)}
        >
          Reject
        </button>
      </div>
      {rejecting && (
        <Dialog title="Reject this question?" onClose={() => setRejecting(false)}>
          <p>It will not be used to test the assistant, and it cannot be reviewed again.</p>
          <DialogActions>
            <button type="button" className={ui.ghost} onClick={() => setRejecting(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={ui.danger}
              onClick={() => {
                setRejecting(false);
                void decide({ action: "reject" }, "Question rejected.");
              }}
            >
              Reject question
            </button>
          </DialogActions>
        </Dialog>
      )}
    </form>
  );
}

// Backend SynthRequest.per_type and its defaults.
const COUNTS = { fact: 2, paraphrase: 2, table: 1, unanswerable: 1 };
type SynthType = keyof typeof COUNTS;
const MAX_PER_TYPE = 20;

function Generate({
  departments,
  failed,
  onRetry,
}: {
  departments: Department[] | null;
  failed: boolean;
  onRetry: () => void;
}) {
  const { authFetch } = useSession();
  const { me } = useAccess();
  const [chosen, setChosen] = useState("");
  const [counts, setCounts] = useState<Record<SynthType, number>>(COUNTS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const options = taggable(departments ?? []).filter(
    (d) =>
      isSuperAdmin(me) || me?.departments.some((m) => m.id === d.id && m.role === "dept_admin"),
  );
  const department = options.find((d) => d.id === chosen) ?? options[0];
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!department) return;
    setBusy(true);
    try {
      const resp = await authFetch("/api/eval/drafts/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ department_id: department.id, per_type: counts }),
      });
      setNotice(
        resp.ok
          ? {
              kind: "ok",
              text: `Drafting from ${department.name}. Questions appear in the list when they are ready; refresh it to check.`,
            }
          : { kind: "error", text: await detail(resp, "Could not start drafting.") },
      );
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className={styles.stack}
      aria-labelledby="generate-title"
      onSubmit={(e) => void submit(e)}
    >
      <div className={ui.sectionHead}>
        <h2 id="generate-title">Draft new questions</h2>
      </div>
      <NoticeLine notice={notice} />
      <LoadState loaded={!!departments} failed={failed} what="departments" onRetry={onRetry} />
      <label className={ui.field}>
        From the documents of
        <select
          className={ui.input}
          value={department?.id ?? ""}
          disabled={!department}
          onChange={(e) => setChosen(e.target.value)}
        >
          {options.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className={styles.counts}>
        <legend>How many of each type</legend>
        {(Object.keys(COUNTS) as SynthType[]).map((t) => (
          <label key={t} className={ui.field}>
            {TYPE_TEXT[t]}
            <input
              className={ui.input}
              type="number"
              min={0}
              max={MAX_PER_TYPE}
              value={counts[t]}
              onChange={(e) =>
                setCounts({
                  ...counts,
                  [t]: Math.min(MAX_PER_TYPE, Math.max(0, Math.trunc(Number(e.target.value)) || 0)),
                })
              }
            />
          </label>
        ))}
      </fieldset>
      <button type="submit" className={ui.button} disabled={busy || !department || total === 0}>
        Draft questions
      </button>
    </form>
  );
}
