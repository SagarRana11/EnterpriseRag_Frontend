import { type Flow, hits, type Stage } from "@/lib/agent/flow";

// Plain words for backend names (backend specs 008/009).
export const INTENT: Record<string, string> = {
  knowledge: "Knowledge question",
  follow_up: "Follow-up",
  small_talk: "Small talk",
  out_of_scope: "Out of scope",
};

export const OUTCOME: Record<string, string> = {
  answered: "Answered",
  partial: "Partly answered",
  no_info: "No information found",
  conflicting: "Sources conflict",
  retrieval_unavailable: "Search unavailable",
  llm_unavailable: "Model unavailable",
};

export function seconds(stage: { startedAt?: number; endedAt?: number }, now: number): string {
  if (stage.startedAt === undefined) return "";
  const s = ((stage.endedAt ?? now) - stage.startedAt) / 1000;
  return s < 10 ? `${s.toFixed(1)} s` : `${Math.round(s)} s`;
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

export function summary(id: string, stage: Stage, flow: Flow): string {
  const d = stage.data ?? {};
  if (stage.status === "pending") return "";
  if (stage.status === "running") return RUNNING[id.replace(/^round-\d+-/, "")] ?? "Working";
  if (d.error) return `Failed: ${String(d.error).replace(/_/g, " ")}`;
  if (d.fallback) return "Fell back to the simple path";
  switch (id) {
    case "classify": {
      const intent = INTENT[String(d.intent)] ?? String(d.intent ?? "");
      if (d.route === "l2") return `${intent}, complex: deep path`;
      if (d.route === "l1") return `${intent}, simple: direct path`;
      return intent;
    }
    case "rewrite":
      return d.rewritten ? `Rewritten as “${String(d.query)}”` : "Used as asked";
    case "plan":
      return `Split into ${list(d.subquestions).length} sub-questions`;
    case "enhance": {
      const exp = flow.lanes.reduce((n, l) => n + l.expansions.length, 0);
      const hyde = flow.lanes.filter((l) => l.hyde).length;
      return `${exp} alternative phrasings, ${hyde} drafted answers${d.hyde_dropped ? " (drafts dropped)" : ""}`;
    }
    case "l1Search":
    case "search": {
      const h = hits(stage);
      if (!h.length) return "No matching chunks";
      const best = Math.max(...h.map((x) => x.score));
      return `${h.length} chunks from ${list(d.queries).length} queries, best ${best.toFixed(2)}`;
    }
    case "evaluate":
      return d.sufficient
        ? "Evidence covers the question"
        : `Missing: ${list(d.missing).map(String).join("; ") || "unspecified"}`;
    case "reformulate":
      return `Searching again with ${list(d.queries).length} new queries`;
    case "answer":
      if (d.kind === "small_talk") return "Replied conversationally";
      if (d.kind === "decline") return "Declined: outside the knowledge base";
      return `${OUTCOME[String(d.outcome)] ?? String(d.outcome ?? "")}, ${list(d.cited).length} sources used`;
    default:
      return "";
  }
}

const RUNNING: Record<string, string> = {
  classify: "Reading the question",
  rewrite: "Resolving references to earlier turns",
  plan: "Breaking the question into parts",
  enhance: "Writing alternative phrasings and draft answers",
  l1Search: "Searching the knowledge base",
  search: "Searching with every query, merging results",
  evaluate: "Checking whether the evidence is enough",
  reformulate: "Rephrasing the missing parts",
  answer: "Writing the answer",
};
