"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { NoticeLine } from "@/components/evaluation/parts";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { departmentNames } from "@/lib/access/department-view";
import { ago } from "@/lib/documents";
import type { Category, Correction, Detection, Label, ReviewDetail } from "@/lib/privacy/types";
import { LABEL_TEXT, STATE, typeName } from "@/lib/privacy/words";

import { type Change, FindingCard, type Target } from "./finding-card";
import { GroupList } from "./group-list";
import { type NewRequest, RequestDialog } from "./request-dialog";
import { RequestList } from "./request-list";
import { ReviewText, type View } from "./review-text";
import styles from "./reviews.module.css";
import { type ReviewHook, useReview } from "./use-review";

type Asking =
  | { approve: number }
  | "reject"
  | { kind: NewRequest["kind"]; entity?: string; label?: Label }
  | null;

// FR-WEBPII-14 to FR-WEBPII-24: one review, from reading to the decision.
export function ReviewPage({
  id,
  categories,
  onBack,
  pollMs = 3000,
}: {
  id: string;
  categories: Category[];
  onBack: () => void;
  pollMs?: number;
}) {
  const { authFetch, user } = useSession();
  const hook = useReview(authFetch, id, pollMs);
  const { review, problem, busy, change } = hook;
  const [asking, setAsking] = useState<Asking>(null);
  const [reason, setReason] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const loaded = review !== null;

  // The list it replaces is gone, so reading starts here.
  useEffect(() => {
    if (loaded) heading.current?.focus();
  }, [loaded]);

  const back = (
    <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={onBack}>
      <Icon name="back" size={16} />
      All reviews
    </button>
  );
  if (!review)
    return (
      <div className={styles.review}>
        {back}
        {problem === "gone" ? (
          <p className={ui.empty}>
            <strong>This review is gone, or you can no longer open it</strong>
          </p>
        ) : problem === "failed" ? (
          <p role="alert" className={ui.alert}>
            Could not load the review. Trying again…
          </p>
        ) : (
          <p className={ui.muted}>Loading…</p>
        )}
      </div>
    );

  const close = () => !busy && setAsking(null);
  const ask = (next: Asking) => {
    setReason("");
    hook.setNotice(null);
    setAsking(next);
  };
  const state = STATE[review.state];
  const approveInstead = review.can_approve && review.owner_id !== user?.id;

  return (
    <article className={styles.review} aria-label={review.title}>
      <header className={styles.head}>
        {back}
        <h2 ref={heading} tabIndex={-1}>
          {review.title}
        </h2>
        <span className={ui.status} data-tone={state.tone} aria-live="polite">
          {state.text}
        </span>
        {review.overdue && (
          <span className={ui.status} data-tone="bad">
            Overdue
          </span>
        )}
        <span className={styles.actions}>
          {review.can_edit && (
            <>
              <button
                type="button"
                className={ui.ghost}
                disabled={busy}
                onClick={() => ask({ kind: "manual_review" })}
              >
                Ask an admin
              </button>
              <button
                type="button"
                className={ui.secondary}
                disabled={busy}
                onClick={() => ask("reject")}
              >
                Reject
              </button>
            </>
          )}
          {review.can_approve && hook.text && (
            <button
              type="button"
              className={ui.button}
              disabled={busy}
              onClick={() => ask({ approve: review.revision })}
            >
              Approve
            </button>
          )}
        </span>
      </header>
      <Facts review={review} categories={categories} busy={busy} change={change} me={user?.id} />
      <NoticeLine notice={hook.notice} />
      <Standing hook={hook} review={review} />
      {hook.text && hook.found && <Body hook={hook} review={review} me={user?.id} ask={ask} />}
      {/* Not while the text loads: beside the text it is another list, and an open dialog would go. */}
      {!hook.text && hook.textState !== "loading" && (
        <RequestList
          review={review}
          me={user?.id}
          busy={busy}
          onDecide={decide(hook)}
          onWithdraw={withdraw(hook)}
        />
      )}

      {asking !== null && typeof asking === "object" && "approve" in asking && (
        <Dialog title="Approve this document?" onClose={close}>
          <p>
            <strong>{review.title}</strong>
          </p>
          <p>
            Exactly the text under “As released” becomes searchable for everyone who may read this
            document. What the check did not find stays readable.
          </p>
          {approveInstead && (
            <p className={ui.notice}>
              You approve in place of {review.owner_email ?? "the uploader"}. That is recorded.
            </p>
          )}
          <DialogActions>
            <button type="button" className={ui.ghost} disabled={busy} onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className={ui.button}
              disabled={busy}
              onClick={() =>
                // What came of it, also a refusal, shows on the page.
                void change(
                  "POST",
                  "/approve",
                  { revision: asking.approve }, // the text the person decided about
                  "Approved. It is released to the index now.",
                ).then(() => setAsking(null))
              }
            >
              {busy ? "Approving…" : "Approve document"}
            </button>
          </DialogActions>
        </Dialog>
      )}
      {asking === "reject" && (
        <Dialog title="Reject this document?" onClose={close}>
          <p>
            <strong>{review.title}</strong> does not become searchable, and this review with all its
            changes is deleted. The original file is kept. This cannot be undone from here.
          </p>
          <label className={ui.field}>
            Reason (optional)
            <textarea
              className={ui.input}
              rows={2}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <DialogActions>
            <button type="button" className={ui.ghost} disabled={busy} onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className={ui.danger}
              disabled={busy}
              onClick={() =>
                void change(
                  "POST",
                  "/reject",
                  { reason: reason.trim() || null },
                  "Rejected. The original file is kept.",
                ).then(() => setAsking(null))
              }
            >
              {busy ? "Rejecting…" : "Reject document"}
            </button>
          </DialogActions>
        </Dialog>
      )}
      {asking !== null && typeof asking === "object" && "kind" in asking && (
        <RequestDialog
          start={asking}
          types={review.types}
          busy={busy}
          error={hook.notice?.kind === "error" ? hook.notice.text : null}
          onSend={(request) =>
            void change("POST", "/requests", request, "Sent. An admin decides next.").then(
              (ok) => ok && setAsking(null),
            )
          }
          onClose={close}
        />
      )}
    </article>
  );
}

const decide =
  (hook: ReviewHook) => (id: string, accept: boolean, revision: number, reason: string) =>
    hook.change(
      "POST",
      `/requests/${id}/decide`,
      { accept, revision, reason: reason || null },
      accept ? "Request accepted." : "Request refused.",
    );
const withdraw = (hook: ReviewHook) => (id: string) =>
  void hook.change("DELETE", `/requests/${id}`, undefined, "Request withdrawn.");

function Facts({
  review,
  categories,
  busy,
  change,
  me,
}: {
  review: ReviewDetail;
  categories: Category[];
  busy: boolean;
  change: ReviewHook["change"];
  me: string | undefined;
}) {
  const access = useAccess();
  const current = categories.find((c) => c.id === review.category_id);
  const uploader = review.owner_id === me ? "you" : (review.owner_email ?? "someone who left");
  return (
    <div className={styles.about}>
      <span>
        {departmentNames(access.me, review.department_ids)}, uploaded by {uploader}
        {review.waiting_since && `, waiting since ${ago(review.waiting_since)}`}
      </span>
      {review.can_edit && categories.length > 0 ? (
        <label>
          Category
          <select
            className={ui.input}
            value={review.category_id}
            disabled={busy}
            onChange={(e) =>
              void change(
                "PUT",
                "/category",
                { revision: review.revision, category_id: e.target.value },
                "Category changed. The document is checked again with its rules.",
              )
            }
          >
            {!current && <option value={review.category_id}>Unknown</option>}
            {categories
              .filter((c) => c.enabled || c.id === review.category_id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
      ) : (
        current && <span>Category: {current.name}</span>
      )}
    </div>
  );
}

// Why there is no text, and what to do about it (FR-WEBPII-22).
function Standing({ hook, review }: { hook: ReviewHook; review: ReviewDetail }) {
  const { textState, busy, change, load } = hook;
  const again = (
    <button
      type="button"
      className={ui.textButton}
      disabled={busy}
      onClick={() => void change("POST", "/evaluate", undefined, "The check runs again.")}
    >
      Check again
    </button>
  );
  if (review.error && review.state === "releasing")
    return (
      <p role="alert" className={ui.alert}>
        This document is approved, but not released yet. {review.error}
      </p>
    );
  if (review.error && review.state === "evaluating")
    return (
      <p role="alert" className={ui.alert}>
        The check for personal data failed. It is tried again a few times. If this stays, start it
        yourself. {again}
      </p>
    );
  if (review.state === "evaluating")
    return (
      <p role="status" className={ui.muted}>
        The document is being checked. A long one can take some minutes, and you can leave this
        page.
      </p>
    );
  if (review.state === "rejected")
    return (
      <p className={ui.empty}>
        <strong>This document was rejected</strong>
        It is not searchable. The original file is kept.
      </p>
    );
  if (textState === "closed" || (review.state === "released" && !hook.text))
    return (
      <p className={ui.empty}>
        <strong>This document was approved</strong>
        <span>
          Its review is closed. <Link href={`/documents?open=${review.document_id}`}>Open it</Link>{" "}
          to follow the indexing.
        </span>
      </p>
    );
  if (textState === "unreadable")
    return (
      <p role="alert" className={ui.alert}>
        The stored text of this review cannot be read. {again}
      </p>
    );
  if (textState === "failed")
    return (
      <p role="alert" className={ui.alert}>
        Could not load the text.{" "}
        <button type="button" className={ui.textButton} onClick={() => void load()}>
          Try again
        </button>
      </p>
    );
  if (textState === "loading") return <p className={ui.muted}>Loading the text…</p>;
  if (review.state === "admin_decision")
    return (
      <p className={ui.notice} role="status">
        {review.can_decide
          ? "Decide the open requests. After that the uploader can approve."
          : "An admin has to decide the open requests before this can be approved."}
      </p>
    );
  return null;
}

function Body({
  hook,
  review,
  me,
  ask,
}: {
  hook: ReviewHook;
  review: ReviewDetail;
  me: string | undefined;
  ask: (next: Asking) => void;
}) {
  const { text, found, busy, change } = hook;
  const [view, setView] = useState<View>("original");
  // Numbers of marks change with each revision, so a mark is known by its correction as well.
  const [chosen, setChosen] = useState<{ id: number; mark: string | null } | null>(null);
  // Set when a group was chosen: its place in the text comes into view.
  const [jump, setJump] = useState<{ id: number } | null>(null);
  const [searching, setSearching] = useState<number | null>(null);

  useEffect(() => {
    if (jump === null) return;
    const el = document.querySelector<HTMLElement>(`[data-detection="${jump.id}"]`);
    el?.scrollIntoView?.({ block: "center" });
  }, [jump]); // once: reading on must not come back here

  const all = text?.parts.flatMap((p) => p.detections) ?? [];
  const markOf = (d: Detection) => (d.marked ? d.correction_id : null);
  const detection = all.find((d) => d.id === chosen?.id && markOf(d) === chosen.mark);
  const selected = detection?.id ?? null;

  // On a phone the card would cover the place that was tapped.
  useEffect(() => {
    if (selected === null || selected === jump?.id) return;
    const el = document.querySelector<HTMLElement>(`[data-detection="${selected}"]`);
    el?.scrollIntoView?.({ block: "nearest" });
  }, [selected, jump]);

  if (!text || !found) return null;
  const group = found.groups.find((g) => g.group === detection?.group);
  const type = review.types.find((t) => t.entity === detection?.entity);
  const correction = review.corrections.find((c) => c.id === detection?.correction_id);

  const correct = (target: Target, what: Change) =>
    void change(
      "POST",
      "/corrections",
      { revision: review.revision, ...target, ...what },
      (after) =>
        // FR-PII-16: opening a locked type is a request, not a change.
        after?.corrections.some(
          (c) => c.pending && !review.corrections.some((known) => known.id === c.id),
        )
          ? "This type is locked, so an admin has to agree. Until then the value stays masked."
          : "Changed.",
    );
  const undo = (id: string) =>
    void change("DELETE", `/corrections/${id}`, undefined, "Taken back.");

  return (
    <div className={styles.columns}>
      <section aria-label="Text of the document" className={styles.main}>
        <div className={styles.tools}>
          <div className={styles.switch} role="group" aria-label="Text to show">
            {(["original", "released"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => {
                  setView(v);
                  setJump(null);
                }}
              >
                {v === "original" ? "Original" : "As released"}
              </button>
            ))}
          </div>
          {view === "original" ? (
            <p className={styles.legend}>
              <span>
                <mark className={styles.found} data-look="masked">
                  Replaced
                </mark>
                <mark className={styles.found} data-look="readable">
                  Stays readable
                </mark>
                <mark className={styles.found} data-look="masked" data-uncertain="true">
                  Uncertain
                </mark>
              </span>
              {review.can_edit && "Something missed? Select it in the text."}
            </p>
          ) : (
            <p className={ui.muted}>This is what people can search and read after approval.</p>
          )}
        </div>
        <ReviewText
          text={text}
          view={view}
          selected={selected}
          onSelect={(id) => {
            setJump(null);
            const d = all.find((x) => x.id === id);
            setChosen(d ? { id, mark: markOf(d) } : null);
          }}
          onMore={() => void hook.more()}
          onEarlier={() => void hook.earlier()}
          types={review.types}
          canMark={review.can_edit}
          busy={busy}
          onMark={(mark) =>
            change(
              "POST",
              "/marks",
              { revision: review.revision, ...mark },
              `Marked as ${typeName(mark.entity).toLowerCase()} everywhere in this document.`,
            )
          }
        />
      </section>
      <div className={styles.aside}>
        {detection && (
          <FindingCard
            key={detection.id}
            detection={detection}
            count={group?.count}
            type={type}
            correction={correction}
            mine={correction?.user_id === me}
            by={correction && review.people[correction.user_id]}
            canEdit={review.can_edit}
            busy={busy}
            onCorrect={correct}
            onUndo={undo}
            onException={() =>
              ask({ kind: "exception", entity: detection.entity, label: detection.label })
            }
            onClose={() => setChosen(null)}
          />
        )}
        <RequestList
          review={review}
          me={me}
          busy={busy}
          onDecide={decide(hook)}
          onWithdraw={withdraw(hook)}
        />
        {searching !== null && (
          <p role="status" className={ui.muted}>
            Looking for it in the text…
          </p>
        )}
        <GroupList
          found={found}
          total={review.detections}
          types={review.types}
          filter={hook.filter}
          onFilter={hook.setFilter}
          selected={detection?.group ?? null}
          onChoose={(g) => {
            setSearching(g.group);
            void hook.find(g).then((d) => {
              setSearching((now) => (now === g.group ? null : now));
              if (!d) return;
              setView("original");
              setChosen({ id: d.id, mark: markOf(d) });
              setJump({ id: d.id });
            });
          }}
          onMore={() => void hook.moreGroups()}
        />
        <Changes review={review} me={me} busy={busy} onUndo={undo} />
      </div>
    </div>
  );
}

const CHANGE: Record<Correction["kind"], (c: Correction) => string> = {
  wrong: () => "Not personal data",
  label: (c) => `Set to ${LABEL_TEXT[c.label ?? "unknown"].toLowerCase()}`,
  mark: (c) => `Marked as ${typeName(c.entity ?? "").toLowerCase()}`,
};

// Every change, also one whose place is not loaded.
function Changes({
  review,
  me,
  busy,
  onUndo,
}: {
  review: ReviewDetail;
  me: string | undefined;
  busy: boolean;
  onUndo: (id: string) => void;
}) {
  if (!review.corrections.length) return null;
  return (
    <details className={styles.changes}>
      <summary>
        Changes<span className={ui.count}>{review.corrections.length}</span>
      </summary>
      <ul>
        {[...review.corrections].reverse().map((c) => (
          <li key={c.id}>
            <span>
              {CHANGE[c.kind](c)}
              <span className={ui.muted}>
                {c.user_id === me ? "You" : (review.people[c.user_id] ?? "Someone else")},{" "}
                {ago(c.created_at)}
                {c.pending && ", waits for an admin"}
              </span>
            </span>
            {review.can_edit && c.user_id === me && (
              <button
                type="button"
                className={`${ui.ghost} ${ui.small}`}
                aria-label={`Take back: ${CHANGE[c.kind](c)}`}
                disabled={busy}
                onClick={() => onUndo(c.id)}
              >
                Take back
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
