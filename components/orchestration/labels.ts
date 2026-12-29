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

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const queries = (n: number, kind = "") => `${n} ${kind}${n === 1 ? "query" : "queries"}`;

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
      return `${count(exp, "alternative phrasing")}, ${count(hyde, "drafted answer")}${d.hyde_dropped ? " (drafts dropped)" : ""}`;
    }
    case "l1Search":
    case "search": {
      const h = hits(stage);
      const weak = Number(d.below_min_score ?? 0);
      const limit = Number(d.min_score ?? 0).toFixed(2);
      if (!h.length)
        return weak
          ? `${count(weak, "chunk")} found, all scored below ${limit}`
          : "No matching chunks";
      const best = Math.max(...h.map((x) => x.score));
      return `${count(h.length, "chunk")} from ${queries(list(d.queries).length)}, best ${best.toFixed(2)}${weak ? `, ${weak} below ${limit} left out` : ""}`;
    }
    case "evaluate":
      return d.sufficient
        ? "Evidence covers the question"
        : `Missing: ${list(d.missing).map(String).join("; ") || "unspecified"}`;
    case "reformulate":
      return `Searching again with ${queries(list(d.queries).length, "new ")}`;
    case "answer":
      if (d.kind === "small_talk") return "Replied conversationally";
      if (d.kind === "decline") return "Declined: outside the knowledge base";
      return `${OUTCOME[String(d.outcome)] ?? String(d.outcome ?? "")}, ${count(list(d.cited).length, "source")} used`;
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
