"use client";

import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";

import home from "@/components/auth/home.module.css";
import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { DepartmentScopeSelect } from "@/components/access/department-scope";
import { isSuperAdmin } from "@/lib/access/ability";
import { type DepartmentScope, scopeField } from "@/lib/access/tags";
import { emptyFlow, type Flow, reduce } from "@/lib/agent/flow";
import { readSse } from "@/lib/agent/sse";

import { FlowView } from "./flow-view";
import { OUTCOME, seconds } from "./labels";
import styles from "./orchestration.module.css";

const MAX_MESSAGE = 4000;

type Turn = { question: string; flow: Flow };

async function errorText(resp: Response): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown; error?: unknown };
    if (typeof body.detail === "string") return body.detail;
    if (typeof body.error === "string") return body.error;
  } catch {
    // fall through
  }
  return `Request failed (${resp.status})`;
}

// FR-WEBORCH-02/03/06: Admin chat with a live view of every agent step.
export function OrchestrationPage() {
  const { authFetch } = useSession();
  const access = useAccess();
  // D-0130/D-0133: a Super Admin chat covers All unless narrowed.
  const [scope, setScope] = useState<DepartmentScope>("all");
  const [conversation, setConversation] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [busy]);

  const lastText = turns.at(-1)?.flow.answerText;
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [turns.length, lastText]);

  if (access.status === "loading") return <p role="status">Loading…</p>;
  if (access.status === "error")
    return <p role="alert">Could not load your permissions. Reload the page to try again.</p>;
  // Traces are Super Admin only (D-0101).
  if (!isSuperAdmin(access.me)) {
    return (
      <section className={home.panel}>
        <p className={styles.muted}>Admins only.</p>
      </section>
    );
  }

  function update(index: number, frameFlow: (f: Flow) => Flow) {
    setTurns((ts) => ts.map((t, i) => (i === index ? { ...t, flow: frameFlow(t.flow) } : t)));
  }

  async function ensureConversation(): Promise<string | null> {
    if (conversation) return conversation;
    const resp = await authFetch("/api/conversations", { method: "POST" });
    if (!resp.ok) {
      setError(await errorText(resp));
      return null;
    }
    const { id } = (await resp.json()) as { id: string };
    setConversation(id);
    return id;
  }

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    if (content.length > MAX_MESSAGE)
      return setError(`Message is longer than ${MAX_MESSAGE} characters.`);
    setError(null);
    setBusy(true);
    try {
      const id = await ensureConversation();
      if (!id) return;
      const index = turns.length;
      setTurns((ts) => [...ts, { question: content, flow: emptyFlow() }]);
      setActive(index);
      setSelected(null);
      setDraft("");
      const resp = await authFetch(`/api/conversations/${id}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content, ...scopeField(scope) }),
      });
      if (!resp.ok || !resp.body) {
        const message = await errorText(resp);
        update(index, (f) => reduce(f, { event: "error", data: { message } }));
        return;
      }
      for await (const frame of readSse(resp.body)) {
        const at = Date.now();
        update(index, (f) => reduce(f, frame, at));
      }
    } catch {
      setError("Connection lost. The part already shown is saved.");
    } finally {
      setBusy(false);
      setNow(Date.now());
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  function newConversation() {
    setConversation(null);
    setTurns([]);
    setActive(null);
    setSelected(null);
    setError(null);
  }

  const shown = active !== null ? turns[active] : undefined;
  const flow = shown?.flow;
  const live = busy && active === turns.length - 1;

  return (
    <div className={styles.layout}>
      <section className={styles.chat} aria-label="Conversation">
        <header className={styles.chatHead}>
          <h2>Ask the agent</h2>
          <button type="button" className={styles.ghost} onClick={newConversation} disabled={busy}>
            New conversation
          </button>
        </header>
        <div className={styles.messages}>
          {turns.length === 0 && (
            <p className={styles.empty}>
              Ask something your documents can answer. Comparisons and multi-part questions take the
              deep path, so you can watch it plan, search per part and check its own evidence.
            </p>
          )}
          {turns.map((t, i) => (
            <div key={i} className={styles.exchange}>
              <p className={styles.question}>{t.question}</p>
              <button
                type="button"
                className={styles.answer}
                data-active={i === active}
                onClick={() => {
                  setActive(i);
                  setSelected(null);
                }}
                aria-label={`Show the steps for: ${t.question}`}
              >
                {t.flow.answerText ||
                  (t.flow.error ? "" : <span className={styles.thinking}>Thinking</span>)}
                {t.flow.error && <span className={styles.answerError}>{t.flow.error}</span>}
                {busy && i === turns.length - 1 && t.flow.answerText && (
                  <span className={styles.caret} aria-hidden="true" />
                )}
              </button>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <DepartmentScopeSelect authFetch={authFetch} value={scope} onChange={setScope} allowAll />
        <form className={styles.composer} onSubmit={send}>
          <label className={styles.srOnly} htmlFor="orch-message">
            Message
          </label>
          <textarea
            id="orch-message"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            placeholder="Compare the leave policy for full-time and part-time staff"
            rows={2}
            maxLength={MAX_MESSAGE}
          />
          <button type="submit" className={styles.send} disabled={busy || !draft.trim()}>
            {busy ? "Running" : "Send"}
          </button>
        </form>
        {error && (
          <p role="alert" className={styles.alert}>
            {error}
          </p>
        )}
      </section>

      <section className={styles.flowPanel} aria-label="Agent flow">
        {flow ? (
          <>
            <dl className={styles.strip}>
              <div>
                <dt>Path</dt>
                <dd>
                  {flow.route === "l2" && !flow.fallback
                    ? "Deep (L2)"
                    : flow.route === "l2"
                      ? "Simple (L1, after fallback)"
                      : flow.route === "l1"
                        ? "Simple (L1)"
                        : flow.route
                          ? "Direct reply"
                          : "Deciding"}
                </dd>
              </div>
              <div>
                <dt>Retries</dt>
                <dd>{Math.max(0, flow.rounds.length - 1)}</dd>
              </div>
              <div>
                <dt>Outcome</dt>
                <dd>
                  {flow.outcome
                    ? (OUTCOME[flow.outcome] ?? flow.outcome)
                    : live
                      ? "Running"
                      : "None"}
                </dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>
                  {flow.startedAt !== null
                    ? seconds(
                        { startedAt: flow.startedAt, endedAt: flow.endedAt ?? undefined },
                        now,
                      )
                    : "0.0 s"}
                </dd>
              </div>
            </dl>
            <div className={styles.flowBody} data-live={live}>
              <FlowView
                flow={flow}
                now={now}
                selected={selected}
                onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
              />
            </div>
          </>
        ) : (
          <p className={styles.empty}>Send a question to see each step as the backend runs it.</p>
        )}
      </section>
    </div>
  );
}
