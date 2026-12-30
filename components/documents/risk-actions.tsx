"use client";

import { useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import ui from "@/components/ui/ui.module.css";
import { riskOpen, type VersionRisk } from "@/lib/documents";

import styles from "./risk-actions.module.css";

type Action = "quarantine" | "safe" | "approve" | "reject";

const TEXT: Record<Action, { title: string; body: string; button: string; busy: string }> = {
  quarantine: {
    title: "Remove this document from search?",
    body: "It moves to quarantine and stops appearing in search and answers until someone approves it. If an earlier version is ready, that one is used instead.",
    button: "Remove from search",
    busy: "Removing…",
  },
  safe: {
    title: "Mark this document as safe?",
    body: "The warning goes away and the document stays in search. You are recorded as the reviewer.",
    button: "Mark as safe",
    busy: "Saving…",
  },
  approve: {
    title: "Approve this document?",
    body: "It can appear in search and answers again. Approve it only if the flagged text is harmless.",
    button: "Approve",
    busy: "Approving…",
  },
  reject: {
    title: "Reject this document?",
    body: "It stays out of search and answers, and its parsed output is deleted. The original file is kept. This cannot be undone from here.",
    button: "Reject",
    busy: "Rejecting…",
  },
};

// FR-WEBPII-11
const THEN_REVIEW =
  "Its personal data is reviewed next, and people can search it after that. Approve it only if the flagged text is harmless.";

function failure(status: number): string {
  if (status === 403) return "You are not allowed to do that.";
  if (status === 404) return "This document is gone, or you can no longer open it.";
  return `That did not work (${status}). Try again.`;
}

// FR-WEBRISK-02..05: the risk of the latest version, and what its managers can do about it.
export function RiskActions({
  name,
  documentId,
  versionId,
  risk,
  canManage,
  reviewOn = false,
  onChanged,
}: {
  name: string;
  documentId: string;
  versionId: string;
  risk: VersionRisk;
  canManage: boolean;
  // A review of personal data comes before search (backend spec 023).
  reviewOn?: boolean;
  // Loads the document again, so the card shows what the backend says now.
  // False when that failed.
  onChanged: () => Promise<boolean>;
}) {
  const { authFetch } = useSession();
  const [asking, setAsking] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  const [next, setNext] = useState(false);
  // The state that could not be loaded again; the next poll replaces it.
  const [outdated, setOutdated] = useState<VersionRisk | null>(null);
  const stale = outdated === risk;

  const review = riskOpen(risk);
  const held = risk.status === "quarantined";

  const ask = (action: Action) => {
    setError(null);
    setMoved(false);
    setNext(false);
    setOutdated(null);
    setAsking(action);
  };

  const run = async (action: Action) => {
    setBusy(true);
    setError(null);
    const base = `/api/documents/${documentId}/versions/${versionId}`;
    try {
      const resp =
        action === "quarantine" || action === "safe"
          ? await authFetch(`${base}/${action === "safe" ? "mark-safe" : "quarantine"}`, {
              method: "POST",
            })
          : await authFetch(`${base}/quarantine-decision`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ decision: action }),
            });
      if (!resp.ok && resp.status !== 409) {
        setError(failure(resp.status));
        return;
      }
      const said =
        action === "approve" && resp.ok
          ? ((await resp.json().catch(() => null)) as { status?: string } | null)
          : null;
      setNext(said?.status === "awaiting_review");
      const loaded = await onChanged();
      setOutdated(loaded ? null : risk);
      setMoved(loaded && resp.status === 409);
      setAsking(null);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!review && !held && !moved && !next && !stale) return null;
  const button = (action: Action) => (
    <button
      type="button"
      className={`${ui.ghost} ${ui.small}`}
      aria-label={`${TEXT[action].button} ${name}`}
      onClick={() => ask(action)}
    >
      {TEXT[action].button}
    </button>
  );
  // A held version keeps the finding too: whoever decides needs it.
  const reasons = new Set(
    [
      held && risk.quarantine_reason,
      // FR-WEBRRV-04: the backend's reason here is about its own limits, not the document.
      risk.injection_incomplete
        ? "Some sections were not checked for hidden instructions."
        : risk.injection_reason,
    ].filter((r) => !!r),
  );

  return (
    <div className={styles.risk}>
      {stale && (
        <p className={ui.alert} role="alert">
          Could not load the current state, so this card may be out of date. Reload the page before
          you decide anything else.
        </p>
      )}
      {moved && (
        <p className={ui.notice} role="status">
          Someone changed this document in the meantime. This is its current state.
        </p>
      )}
      {next && !held && (
        <p className={ui.success} role="status">
          Approved. The review of its personal data comes next; people can search it after that.
        </p>
      )}
      {!stale && (review || held) && (
        <div className={styles.row}>
          <span className={ui.status} data-tone={held ? "bad" : "warn"}>
            {held ? "Quarantined" : risk.injection_incomplete ? "Not fully checked" : "Suspicious"}
          </span>
          {[...reasons].map((r) => (
            <span key={String(r)} className={styles.reason}>
              {r}
            </span>
          ))}
          {canManage && (
            <span className={styles.actions}>
              {/* FR-WEBRRV-07: an older backend sends no such field and has no such route. */}
              {review && risk.injection_reviewed_at !== undefined && button("safe")}
              {review && button("quarantine")}
              {held && button("approve")}
              {held && button("reject")}
            </span>
          )}
        </div>
      )}
      {asking && (
        <Dialog title={TEXT[asking].title} onClose={() => !busy && setAsking(null)}>
          <p>
            <strong>{name}</strong>
          </p>
          <p>{asking === "approve" && reviewOn ? THEN_REVIEW : TEXT[asking].body}</p>
          {error && (
            <p className={ui.alert} role="alert">
              {error}
            </p>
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
              className={asking === "approve" || asking === "safe" ? ui.button : ui.danger}
              disabled={busy}
              onClick={() => void run(asking)}
            >
              {busy ? TEXT[asking].busy : TEXT[asking].button}
            </button>
          </DialogActions>
        </Dialog>
      )}
    </div>
  );
}
