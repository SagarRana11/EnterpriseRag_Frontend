import type { Classification } from "@/lib/access/tags";

// The parts of backend `GET /documents` the screens use.
export interface DocumentRow {
  id: string;
  title: string;
  source: string;
  active_version_id: string | null;
  latest_version: { id: string; status: string; mime_type: string; size_bytes: number } | null;
  updated_at: string;
  // Backend DocumentOut (spec 013 FR-ACC-07).
  department_ids?: string[];
  classification?: Classification;
}

export type Tone = "ok" | "bad" | "busy";

export function documentTone(status: string | undefined): Tone {
  if (status === "ready") return "ok";
  if (status === "failed" || status === "quarantined") return "bad";
  return "busy";
}

export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}
