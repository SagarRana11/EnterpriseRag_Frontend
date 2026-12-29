import type { SseFrame } from "./sse";

// backend spec 010 trace payloads (docs/api/conversation-sse.md).
export type TraceHit = {
  n: number;
  document_id: string;
  title: string;
  page_start: number | null;
  page_end: number | null;
  section: string[];
  score: number;
  snippet: string;
};

export type Lane = { subquestion: string; expansions: string[]; hyde: string | null };

export type Status = "pending" | "running" | "done" | "failed" | "fallback";

export type Stage = {
  status: Status;
  data: Record<string, unknown> | null;
  startedAt?: number;
  endedAt?: number;
};

export type Round = { loop: number; search: Stage; evaluate: Stage; reformulate: Stage | null };

export type Flow = {
  classify: Stage;
  rewrite: Stage;
  plan: Stage;
  enhance: Stage;
  l1Search: Stage;
  rounds: Round[];
  answer: Stage;
  lanes: Lane[];
  intent: string | null;
  route: string | null; // "l1" | "l2" | "small_talk" | "out_of_scope"
  fallback: boolean;
  outcome: string | null;
  answerText: string;
  error: string | null;
  finished: boolean;
  messageId: string | null;
  startedAt: number | null;
  endedAt: number | null;
};

const stage = (): Stage => ({ status: "pending", data: null });

export function emptyFlow(): Flow {
  return {
    classify: stage(),
    rewrite: stage(),
    plan: stage(),
    enhance: stage(),
    l1Search: stage(),
    rounds: [],
    answer: stage(),
    lanes: [],
    intent: null,
    route: null,
    fallback: false,
    outcome: null,
    answerText: "",
    error: null,
    finished: false,
    messageId: null,
    startedAt: null,
    endedAt: null,
  };
}

let now = 0; // set per frame by `reduce`, so helpers stay pure for a given call

const running = (s: Stage): Stage =>
  s.status === "pending" ? { ...s, status: "running", startedAt: now } : s;

function finish(data: Record<string, unknown>, prev?: Stage): Stage {
  return {
    status: data.error ? "failed" : data.fallback ? "fallback" : "done",
    data,
    startedAt: prev?.startedAt ?? now,
    endedAt: now,
  };
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function strs(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function withLastRound(flow: Flow, fn: (r: Round) => Round): Flow {
  if (!flow.rounds.length) return flow;
  const rounds = [...flow.rounds];
  rounds[rounds.length - 1] = fn(rounds[rounds.length - 1]);
  return { ...flow, rounds };
}

const inL2 = (f: Flow) => f.route === "l2" && !f.fallback;

function onStep(flow: Flow, name: string): Flow {
  switch (name) {
    case "classifying":
      return { ...flow, classify: running(flow.classify) };
    case "rewriting":
      return { ...flow, rewrite: running(flow.rewrite) };
    case "planning":
      return { ...flow, plan: running(flow.plan) };
    case "expanding":
      return { ...flow, enhance: running(flow.enhance) };
    case "searching":
      if (!inL2(flow)) return { ...flow, l1Search: running(flow.l1Search) };
      return {
        ...flow,
        rounds: [
          ...flow.rounds,
          {
            loop: flow.rounds.length,
            search: { status: "running", data: null, startedAt: now },
            evaluate: stage(),
            reformulate: null,
          },
        ],
      };
    case "evaluating":
      return withLastRound(flow, (r) => ({ ...r, evaluate: running(r.evaluate) }));
    case "retrying":
      return withLastRound(flow, (r) => ({
        ...r,
        reformulate: { status: "running", data: null, startedAt: now },
      }));
    case "answering":
      return { ...flow, answer: running(flow.answer) };
    default:
      return flow; // BR-WEBORCH-02
  }
}

function onTrace(flow: Flow, node: string, data: Record<string, unknown>): Flow {
  switch (node) {
    case "classify":
      return {
        ...flow,
        classify: { ...finish(data, flow.classify), status: data.error ? "failed" : "done" },
        intent: typeof data.intent === "string" ? data.intent : flow.intent,
        route: typeof data.route === "string" ? data.route : flow.route,
      };
    case "rewrite":
      return { ...flow, rewrite: finish(data, flow.rewrite) };
    case "plan": {
      const subs = strs(data.subquestions);
      return {
        ...flow,
        plan: finish(data, flow.plan),
        fallback: flow.fallback || Boolean(data.fallback),
        lanes: subs.map((q) => ({ subquestion: q, expansions: [], hyde: null })),
      };
    }
    case "enhance": {
      const lanes = Array.isArray(data.lanes)
        ? data.lanes.map((l) => {
            const o = obj(l);
            return {
              subquestion: String(o.subquestion ?? ""),
              expansions: strs(o.expansions),
              hyde: typeof o.hyde === "string" ? o.hyde : null,
            };
          })
        : flow.lanes;
      return {
        ...flow,
        enhance: finish(data, flow.enhance),
        fallback: flow.fallback || Boolean(data.fallback),
        lanes,
      };
    }
    case "retrieve":
      return { ...flow, l1Search: finish(data, flow.l1Search) };
    case "retrieve_many":
      return withLastRound(flow, (r) => ({ ...r, search: finish(data, r.search) }));
    case "evaluate":
      return withLastRound(flow, (r) => ({ ...r, evaluate: finish(data, r.evaluate) }));
    case "reformulate":
      return withLastRound(flow, (r) => ({
        ...r,
        reformulate: finish(data, r.reformulate ?? undefined),
      }));
    case "answer":
      return {
        ...flow,
        answer: finish(data, flow.answer),
        outcome: typeof data.outcome === "string" ? data.outcome : flow.outcome,
      };
    case "small_talk":
    case "decline":
      return { ...flow, answer: finish({ kind: node }, flow.answer) };
    default:
      return flow;
  }
}

function settle(s: Stage, to: Status): Stage {
  return s.status === "running" ? { ...s, status: to, endedAt: now } : s;
}

function settleAll(flow: Flow, to: Status): Flow {
  return {
    ...flow,
    classify: settle(flow.classify, to),
    rewrite: settle(flow.rewrite, to),
    plan: settle(flow.plan, to),
    enhance: settle(flow.enhance, to),
    l1Search: settle(flow.l1Search, to),
    answer: settle(flow.answer, to),
    rounds: flow.rounds.map((r) => ({
      ...r,
      search: settle(r.search, to),
      evaluate: settle(r.evaluate, to),
      reformulate: r.reformulate && settle(r.reformulate, to),
    })),
  };
}

// FR-WEBORCH-04: one pure step per SSE frame.
export function reduce(prev: Flow, frame: SseFrame, at: number = Date.now()): Flow {
  now = at;
  const flow = prev.startedAt === null ? { ...prev, startedAt: at } : prev;
  const data = obj(frame.data);
  switch (frame.event) {
    case "step":
      return typeof data.name === "string" ? onStep(flow, data.name) : flow;
    case "trace":
      return typeof data.node === "string" ? onTrace(flow, data.node, obj(data.data)) : flow;
    case "token": {
      const text = typeof data.text === "string" ? data.text : "";
      return { ...flow, answerText: flow.answerText + text, answer: running(flow.answer) };
    }
    case "error":
      return {
        ...settleAll(flow, "failed"),
        endedAt: at,
        error: typeof data.message === "string" ? data.message : "error",
      };
    case "done":
      return {
        ...settleAll(flow, "done"),
        endedAt: at,
        finished: true,
        messageId: typeof data.message_id === "string" ? data.message_id : null,
      };
    default:
      return flow;
  }
}

export function hits(stage: Stage): TraceHit[] {
  const raw = stage.data?.hits;
  return Array.isArray(raw) ? (raw as TraceHit[]) : [];
}
