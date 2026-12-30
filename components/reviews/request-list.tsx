"use client";

import { useState } from "react";

import { Dialog, DialogActions } from "@/components/ui/dialog";
import ui from "@/components/ui/ui.module.css";
import { ago } from "@/lib/documents";
import type { ReviewDetail, ReviewRequest } from "@/lib/privacy/types";
import { ACTION_TEXT, LABEL_TEXT, REQUEST_TEXT, typeName } from "@/lib/privacy/words";

import styles from "./reviews.module.css";

const DECIDED: Record<ReviewRequest["state"], { text: string; tone: "ok" | "warn" | "bad" | "" }> =
  {
    open: { text: "Open", tone: "warn" },
    accepted: { text: "Accepted", tone: "ok" },
    denied: { text: "Refused", tone: "bad" },
    withdrawn: { text: "Withdrawn", tone: "" },
  };

function about(r: ReviewRequest): string {
  const whose = r.label ? ` of ${LABEL_TEXT[r.label].toLowerCase()}` : "";
  if (r.kind === "exception" && r.entity && r.action)
    return `${typeName(r.entity)}${whose}: ${ACTION_TEXT[r.action].toLowerCase()}`;
  if (r.kind === "locked_correction" && r.entity)
    return r.label
      ? `${typeName(r.entity)} should count as ${LABEL_TEXT[r.label].toLowerCase()}`
      : `${typeName(r.entity)} should not count as personal data`;
  if (r.kind === "uncertain") return "It is not clear whose data some detections are";
  return "Someone else should look at this document";
}

// What accepting and refusing do (backend FR-PII-16, FR-PII-17).
const EFFECT: Record<ReviewRequest["kind"], { accept: string; refuse: string }> = {
  exception: {
    accept:
      "It applies to this document only, and only where it is clear whose data it is. Uncertain values stay masked until someone sets that and an admin confirms it.",
    refuse: "The rules stay as they are.",
  },
  manual_review: {
    accept: "You confirm that you looked at this document and it can go on.",
    refuse: "The note is closed without agreement. The uploader can still correct or reject it.",
  },
  locked_correction: {
    accept: "The correction applies, although the type is locked.",
    refuse: "The correction is removed and the value stays masked.",
  },
  uncertain: {
    accept:
      "Corrections of the uncertain ones apply. Those that nobody corrected keep the strictest treatment, also when a milder rule or an exception exists.",
    refuse: "Corrections of the uncertain ones are removed, and all keep the strictest treatment.",
  },
};

// FR-WEBPII-19, FR-WEBPII-23
export function RequestList({
  review,
  me,
  busy,
  onDecide,
  onWithdraw,
}: {
  review: ReviewDetail;
  me: string | undefined;
  busy: boolean;
  onDecide: (id: string, accept: boolean, revision: number, reason: string) => Promise<boolean>;
  onWithdraw: (id: string) => void;
}) {
  const [asking, setAsking] = useState<{
    request: ReviewRequest;
    accept: boolean;
    revision: number;
  } | null>(null);
  const [reason, setReason] = useState("");
  const name = (id: string | null) =>
    !id ? "the check" : id === me ? "you" : (review.people[id] ?? "someone else");
  const requests = [...review.requests].sort(
    (a, b) =>
      Number(b.state === "open") - Number(a.state === "open") ||
      b.requested_at.localeCompare(a.requested_at),
  );
  const ask = (request: ReviewRequest, accept: boolean) => {
    setReason("");
    setAsking({ request, accept, revision: review.revision }); // decided is what was on the page
  };
  if (!requests.length && !review.earlier_exceptions.length) return null;

  return (
    <section aria-labelledby="requests-title" className={styles.side}>
      <div className={ui.sectionHead}>
        <h2 id="requests-title">
          Requests<span className={ui.count}>{review.open_requests || ""}</span>
        </h2>
      </div>
      <ul className={styles.requests}>
        {requests.map((r) => (
          <li key={r.id} aria-label={REQUEST_TEXT[r.kind]}>
            <span className={styles.requestHead}>
              <strong>{REQUEST_TEXT[r.kind]}</strong>
              <span className={ui.status} data-tone={DECIDED[r.state].tone}>
                {DECIDED[r.state].text}
              </span>
            </span>
            <span>{about(r)}</span>
            {r.reason && <q>{r.reason}</q>}
            <span className={ui.muted}>
              From {name(r.requested_by)}, {ago(r.requested_at)}
              {r.decided_by && `. ${DECIDED[r.state].text} by ${name(r.decided_by)}`}
              {r.self_decided && ", who also asked, because nobody else could decide"}
            </span>
            {r.decision_reason && <q>{r.decision_reason}</q>}
            {r.state === "open" && (
              <span className={styles.buttons}>
                {review.can_decide && (
                  <>
                    <button
                      type="button"
                      className={`${ui.secondary} ${ui.small}`}
                      disabled={busy}
                      onClick={() => ask(r, true)}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className={`${ui.secondary} ${ui.small}`}
                      disabled={busy}
                      onClick={() => ask(r, false)}
                    >
                      Refuse
                    </button>
                  </>
                )}
                {r.requested_by === me &&
                  (r.kind === "exception" || r.kind === "manual_review") && (
                    <button
                      type="button"
                      className={`${ui.ghost} ${ui.small}`}
                      disabled={busy}
                      onClick={() => onWithdraw(r.id)}
                    >
                      Withdraw
                    </button>
                  )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {review.earlier_exceptions.length > 0 && (
        <div className={styles.earlier}>
          <strong>Exceptions of the version before</strong>
          <span className={ui.muted}>They do not apply here. Ask again for one you need.</span>
          <ul>
            {review.earlier_exceptions.map((e, i) => (
              <li key={i}>
                {typeName(e.entity)}
                {e.label && ` of ${LABEL_TEXT[e.label].toLowerCase()}`}:{" "}
                {ACTION_TEXT[e.action].toLowerCase()}
                {e.reason && <q>{e.reason}</q>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {asking && (
        <Dialog
          title={asking.accept ? "Accept this request?" : "Refuse this request?"}
          onClose={() => !busy && setAsking(null)}
        >
          <p>
            <strong>{about(asking.request)}</strong>
          </p>
          <p>{EFFECT[asking.request.kind][asking.accept ? "accept" : "refuse"]}</p>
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
              onClick={() =>
                // The answer, also a refusal, shows on the page.
                void onDecide(
                  asking.request.id,
                  asking.accept,
                  asking.revision,
                  reason.trim(),
                ).then(() => setAsking(null))
              }
            >
              {asking.accept ? "Accept request" : "Refuse request"}
            </button>
          </DialogActions>
        </Dialog>
      )}
    </section>
  );
}
