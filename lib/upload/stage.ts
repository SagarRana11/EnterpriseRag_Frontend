import type { CheckResult } from "@/components/upload/check-list";

// The part of a backend document that says how far it got (FR-ING-06, FR-CHK-18).
export type Progress = {
  index_status?: "pending" | "indexing" | "indexed" | "failed" | null;
  indexed_version?: number | null;
  chunk_count?: number | null;
  latest_version?: {
    version?: number;
    status?:
      | "pending"
      | "processing"
      | "ready"
      | "failed"
      | "quarantined"
      | "rejected"
      | "awaiting_review";
    // Backend spec 023: where the review of its personal data stands.
    review?: { review_id: string; state: string } | null;
    checks?: CheckResult[];
  } | null;
};

export type Stage = {
  text: string;
  tone: "ok" | "warn" | "bad" | "busy" | "idle";
  // `checks`: still being checked and parsed. `index`: parsed, not searchable yet.
  phase: "checks" | "index" | "settled";
  // More about it, in a sentence of its own.
  note?: string;
};

// FR-WEBUPLOAD-13: the step the backend says is running.
const RUNNING: Record<CheckResult["name"], string> = {
  malware: "Scanning for malware…",
  parsing: "Parsing…",
  picture_description: "Describing pictures…",
  prompt_injection: "Checking for prompt injection…",
  pii: "Scanning for PII…",
};

// FR-WEBPII-08: only the check and the release go on without a person.
function reviewStage(doc: Progress): Stage {
  const version = doc.latest_version;
  const state = version?.review?.state;
  const earlier =
    doc.index_status === "indexed" &&
    doc.indexed_version &&
    doc.indexed_version !== version?.version
      ? { note: `Version ${doc.indexed_version} stays searchable until then.` }
      : {};
  if (state === "admin_decision")
    return { text: "Waiting for an admin", tone: "warn", phase: "settled", ...earlier };
  if (state === "uploader_review")
    return { text: "Waiting for approval", tone: "warn", phase: "settled", ...earlier };
  if (state === "releasing" || state === "released")
    return { text: "Approved, being released…", tone: "busy", phase: "index", ...earlier };
  return { text: "Checking personal data…", tone: "busy", phase: "index", ...earlier };
}

// BR-WEBUPLOAD-03: only "Indexed" means people can find the document.
export function stageOf(doc: Progress): Stage {
  const version = doc.latest_version;
  const checks = version?.checks ?? [];
  if (version?.status === "failed") return { text: "Failed", tone: "bad", phase: "settled" };
  if (version?.status === "rejected") return { text: "Rejected", tone: "bad", phase: "settled" };
  if (version?.status === "quarantined")
    return { text: "On hold for review", tone: "warn", phase: "settled" };
  if (version?.status === "awaiting_review") return reviewStage(doc);
  if (version?.status === "pending")
    return { text: "Waiting to be parsed", tone: "idle", phase: "checks" };
  if (version?.status !== "ready") {
    const running = checks.find((c) => c.result === "running");
    const text = (running && RUNNING[running.name]) ?? "Parsing…";
    return { text, tone: "busy", phase: "checks" };
  }

  if (doc.index_status === "failed")
    return { text: "Parsed, indexing failed", tone: "bad", phase: "settled" };
  if (doc.index_status === "indexing")
    return { text: "Parsed, indexing…", tone: "busy", phase: "index" };
  // An older version may be the one indexed while a new one waits.
  if (doc.index_status !== "indexed" || doc.indexed_version !== version.version)
    return { text: "Parsed, waiting to be indexed", tone: "idle", phase: "index" };
  const n = doc.chunk_count ?? 0;
  return {
    text: `Indexed, ${n} ${n === 1 ? "chunk" : "chunks"}`,
    // Indexed can still hold a flagged check, so it is not green then.
    tone: checks.some((c) => ["issue_found", "incomplete", "failed"].includes(c.result))
      ? "warn"
      : "ok",
    phase: "settled",
  };
}

// FR-WEBDOCS-06: a file is previewed only after its malware scan. Documents from before that
// check was reported have no such entry; theirs was over when they left processing.
export function scanned(version: Progress["latest_version"]): boolean {
  const scan = version?.checks?.find((c) => c.name === "malware");
  if (scan) return scan.result === "passed";
  return !!version?.status && !["pending", "processing"].includes(version.status);
}
