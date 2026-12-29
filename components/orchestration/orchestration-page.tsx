"use client";

import { useEffect, useRef, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { AccessPending } from "@/components/access/access-pending";
import { DepartmentScopeSelect } from "@/components/access/department-scope";
import { useSession } from "@/components/auth/session-provider";
import { Composer } from "@/components/ui/composer";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { canAsk, isSuperAdmin } from "@/lib/access/ability";
import { type DepartmentScope, scopeField } from "@/lib/access/tags";
import { download, toMarkdown } from "@/lib/agent/export";
import { emptyFlow, type Flow, hits, reduce, type TraceHit } from "@/lib/agent/flow";
import { readSse } from "@/lib/agent/sse";
import { onHandOff, takeHandOff } from "@/lib/ui/handoff";

import { AnswerText } from "./answer";
import { AnswerFeedback } from "./answer-feedback";
import { FlowView } from "./flow-view";
import { OUTCOME, seconds } from "./labels";
import styles from "./orchestration.module.css";

const MAX_MESSAGE = 4000;

const EXAMPLES = [
  "Compare the leave policy for full-time and part-time staff",
  "Who approves a purchase, and up to what amount?",
  "Summarise what changed in the latest version of a policy",
];

type Turn = { question: string; flow: Flow };

// The passages behind an answer: the last search step, cut to the numbers the answer cited.
function cited(flow: Flow): { step: string; hits: TraceHit[] } {
  const round = flow.rounds.at(-1);
  const numbers = flow.answer.data?.cited;
  const used = new Set(Array.isArray(numbers) ? (numbers as unknown[]) : []);
  const all = hits(round ? round.search : flow.l1Search);
  return {
    step: round ? `round-${round.loop}-search` : "l1Search",
    hits: all.filter((h) => used.has(h.n)),
  };
}

function path(flow: Flow): string {
  if (flow.route === "l2") return flow.fallback ? "Simple (L1, after fallback)" : "Deep (L2)";
  if (flow.route === "l1") return "Simple (L1)";
  return flow.route ? "Direct reply" : "Deciding";
}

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

// FR-WEBORCH-02/03/06: chat for every department member (D-0195); a Super Admin also sees a live
// view of every agent step. Home shows it (D-0204).
export function OrchestrationPage() {
  const { authFetch } = useSession();
  const access = useAccess();
  // Traces, and with them sources and steps, reach Super Admins only (backend D-0101).
  const superAdmin = isSuperAdmin(access.me);
  // D-0130/D-0133: a Super Admin chat covers All unless narrowed; others may not send "all" and
  // start on every department they belong to.
  const [chosen, setScope] = useState<DepartmentScope | null>(null);
  const scope = chosen ?? (superAdmin ? "all" : []);
  const [conversation, setConversation] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [busy]);

  // A source opens its search step: bring the cited passages into view.
  const flowRef = useRef<HTMLElement>(null);
  function showSource(index: number, step: string | null) {
    setActive(index);
    setSelected(step);
    if (!step) return;
    requestAnimationFrame(() =>
      flowRef.current
        ?.querySelector('[data-cited="true"]')
        ?.scrollIntoView?.({ block: "center", behavior: "smooth" }),
    );
  }

  const lastText = turns.at(-1)?.flow.answerText;
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [turns.length, lastText]);

  // A question typed on Home, in Search or in the command menu is sent as soon as the page opens.
  const sendRef = useRef<(text: string, within?: DepartmentScope) => Promise<void>>(undefined);
  useEffect(() => {
    // While an answer is being written the question waits in the box.
    sendRef.current = busy ? async (text) => setDraft(text) : send;
  });
  const ready = access.status === "ready";
  useEffect(() => {
    if (!ready) return;
    const take = () => {
      const handed = takeHandOff("ask");
      if (!handed) return;
      if (handed.scope) setScope(handed.scope); // follow-ups stay in the same departments
      void sendRef.current?.(handed.text, handed.scope);
    };
    const t = setTimeout(take, 0);
    const stop = onHandOff(take);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [ready]);

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!canAsk(access.me)) {
    return (
      <div className={styles.blocked}>
        <p className={ui.empty}>You have no department yet. Ask a department admin to add you.</p>
      </div>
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

  async function send(text: string, within: DepartmentScope = scope): Promise<void> {
    const content = text.trim();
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
        body: JSON.stringify({ content, ...scopeField(within) }),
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

  const composer = (
    <div className={styles.composer}>
      {error && (
        <p role="alert" className={ui.alert}>
          {error}
        </p>
      )}
      <Composer
        label="Message"
        value={draft}
        onChange={setDraft}
        onSubmit={() => void send(draft)}
        placeholder={turns.length ? "Ask a follow-up" : "Ask about your documents"}
        submitLabel={busy ? "Working…" : "Send"}
        submitDisabled={busy || !draft.trim()}
        maxLength={MAX_MESSAGE}
        inputRef={inputRef}
        autoFocus
      >
        <DepartmentScopeSelect
          authFetch={authFetch}
          value={scope}
          onChange={setScope}
          allowAll={superAdmin}
          up={turns.length > 0}
        />
        {turns.length > 0 && (
          <button
            type="button"
            className={`${ui.ghost} ${ui.small} ${styles.fresh}`}
            onClick={newConversation}
            disabled={busy}
          >
            <Icon name="plus" size={15} />
            New conversation
          </button>
        )}
        {turns.length > 0 && (
          <button
            type="button"
            className={`${ui.ghost} ${ui.small}`}
            onClick={() => download("conversation.md", toMarkdown(turns))}
            disabled={busy}
          >
            <Icon name="download" size={15} />
            Export
          </button>
        )}
      </Composer>
    </div>
  );

  if (!flow) {
    return (
      <section className={styles.welcome} aria-label="Conversation">
        <h2>What do you need to know?</h2>
        {composer}
        <ul className={styles.examples} aria-label="Example questions">
          {EXAMPLES.map((q) => (
            <li key={q}>
              <button
                type="button"
                onClick={() => {
                  setDraft(q);
                  inputRef.current?.focus();
                }}
              >
                {q}
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <div className={styles.layout} data-steps={superAdmin}>
      <section className={styles.chat} aria-label="Conversation">
        <div className={styles.messages}>
          {turns.map((t, i) => (
            <Exchange
              key={i}
              turn={t}
              conversationId={conversation}
              live={busy && i === turns.length - 1}
              shown={i === active}
              onShow={superAdmin ? (step) => showSource(i, step) : undefined}
            />
          ))}
          <div ref={endRef} />
        </div>
        {composer}
      </section>

      {superAdmin && (
        <section ref={flowRef} className={styles.flowPanel} aria-label="Agent flow">
          <h2 className={styles.flowTitle}>How it got this answer</h2>
          <dl className={styles.strip}>
            <div>
              <dt>Path</dt>
              <dd>{path(flow)}</dd>
            </div>
            <div>
              <dt>Outcome</dt>
              <dd>
                {flow.outcome ? (OUTCOME[flow.outcome] ?? flow.outcome) : live ? "Running" : "None"}
              </dd>
            </div>
            <div>
              <dt>Retries</dt>
              <dd>{Math.max(0, flow.rounds.length - 1)}</dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>
                {flow.startedAt !== null
                  ? seconds({ startedAt: flow.startedAt, endedAt: flow.endedAt ?? undefined }, now)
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
        </section>
      )}
    </div>
  );
}

function Exchange({
  turn,
  conversationId,
  live,
  shown,
  onShow,
}: {
  turn: Turn;
  conversationId: string | null;
  live: boolean;
  shown: boolean;
  onShow?: (step: string | null) => void;
}) {
  const { flow, question } = turn;
  const [copied, setCopied] = useState(false);
  const sources = cited(flow);

  async function copy() {
    try {
      await navigator.clipboard.writeText(flow.answerText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked by the browser: the text can still be selected.
    }
  }

  return (
    <article className={styles.exchange}>
      <h3 className={styles.question}>{question}</h3>
      {flow.answerText ? (
        <AnswerText text={flow.answerText} live={live} />
      ) : (
        !flow.error && (
          <p className={styles.thinking}>{live ? "Thinking" : "No answer was returned."}</p>
        )
      )}
      {flow.error && <p className={ui.alert}>{flow.error}</p>}
      {!live && !flow.finished && !flow.error && flow.answerText && (
        <p className={ui.notice}>This answer was interrupted and may be incomplete.</p>
      )}
      {onShow && sources.hits.length > 0 && (
        <div className={styles.sources} role="group" aria-label="Sources used">
          {sources.hits.map((h) => (
            <button
              key={h.n}
              type="button"
              className={styles.source}
              onClick={() => onShow(sources.step)}
              title="Show the passage"
            >
              <span className={styles.sourceTitle}>{h.title}</span>
              {h.page_start !== null && <span>page {h.page_start}</span>}
            </button>
          ))}
        </div>
      )}
      {!live && (
        <div className={styles.actions}>
          {flow.answerText && (
            <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={() => void copy()}>
              <Icon name={copied ? "check" : "copy"} size={15} />
              {copied ? "Copied" : "Copy"}
            </button>
          )}
          {conversationId && flow.finished && flow.messageId && (
            <AnswerFeedback conversationId={conversationId} messageId={flow.messageId} />
          )}
          {onShow && !shown && (
            <button
              type="button"
              className={`${ui.ghost} ${ui.small}`}
              aria-label={`Show the steps for: ${question}`}
              onClick={() => onShow(null)}
            >
              <Icon name="steps" size={15} />
              Show steps
            </button>
          )}
        </div>
      )}
    </article>
  );
}
