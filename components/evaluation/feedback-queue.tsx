"use client";

import { useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import ui from "@/components/ui/ui.module.css";
import type { FeedbackDetail, FeedbackItem } from "@/lib/evaluation/types";

import styles from "./evaluation.module.css";
import { LoadState, NoticeLine } from "./parts";
import { detail, type Notice, useLoad, when } from "./use-load";

// FR-WEBEVAL-09: thumbs-down answers. The text opens one at a time: each read is audited.
export function FeedbackQueue() {
  const queue = useLoad<FeedbackItem[]>("/api/admin/eval/feedback");
  const [open, setOpen] = useState<string | null>(null);

  return (
    <section aria-labelledby="feedback-title" className={styles.reading}>
      <div className={ui.sectionHead}>
        <h2 id="feedback-title">
          Answers rated poor<span className={ui.count}>{queue.data?.length ?? ""}</span>
        </h2>
        <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={queue.reload}>
          Refresh
        </button>
      </div>
      <p className={ui.muted}>
        Opening an answer shows someone else&apos;s conversation, so each one is recorded.
      </p>
      <LoadState
        loaded={!!queue.data}
        failed={queue.failed}
        what="rated answers"
        onRetry={queue.reload}
      />
      {queue.data?.length === 0 && (
        <p className={ui.empty}>
          <strong>No poor answers</strong>
          Answers that people rate thumbs-down appear here.
        </p>
      )}
      <ul className={styles.list}>
        {queue.data?.map((f) => (
          <li key={f.message_id} className={styles.entry}>
            <div className={styles.row}>
              <span className={styles.rowText}>Rated {when(f.updated_at)}</span>
              {f.promoted && (
                <span className={ui.status} data-tone="ok">
                  Test question made
                </span>
              )}
              <button
                type="button"
                className={`${ui.ghost} ${ui.small}`}
                aria-expanded={open === f.message_id}
                onClick={() => setOpen(open === f.message_id ? null : f.message_id)}
              >
                {open === f.message_id ? "Hide answer" : "Show answer"}
              </button>
            </div>
            {open === f.message_id && <Answer id={f.message_id} onPromoted={queue.reload} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Answer({ id, onPromoted }: { id: string; onPromoted: () => void }) {
  const { authFetch } = useSession();
  const url = `/api/admin/eval/feedback/${id}`;
  const item = useLoad<FeedbackDetail>(url);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [notice, setNotice] = useState<Notice>(null);

  const promote = async () => {
    setState("busy");
    try {
      const resp = await authFetch(`${url}/promote`, { method: "POST" });
      if (resp.ok) {
        setState("done");
        setNotice({ kind: "ok", text: "Test question made. Review it under Draft questions." });
        return onPromoted();
      }
      setNotice({ kind: "error", text: await detail(resp, "Could not make a test question.") });
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Try again." });
    }
    setState("idle");
  };

  return (
    <div className={styles.detail}>
      <LoadState
        loaded={!!item.data}
        failed={item.failed}
        what="the answer"
        onRetry={item.reload}
      />
      {item.data && (
        <>
          <dl className={styles.qa}>
            <dt>Question</dt>
            <dd>{item.data.question}</dd>
            <dt>Answer</dt>
            <dd>{item.data.answer}</dd>
          </dl>
          <NoticeLine notice={notice} />
          {!item.data.promoted && state !== "done" && (
            <button
              type="button"
              className={ui.secondary}
              disabled={state === "busy"}
              onClick={() => void promote()}
            >
              Make a test question
            </button>
          )}
        </>
      )}
    </div>
  );
}
