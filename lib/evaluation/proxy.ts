import { UUID } from "@/lib/access/proxy";

import type { DraftStatus } from "./types";

// FR-WEBEVAL-01: allowlist of backend evaluation paths; anything else is a 404 from the proxy.
export function evalAdminTarget(
  method: string,
  parts: string[],
  search: URLSearchParams,
): string | null {
  const [area, id, action, ...rest] = parts;
  if (rest.length) return null;
  const get = method === "GET";
  const base = `/admin/eval/${area}`;
  if (area !== "golden-sets" && area !== "runs" && area !== "feedback") return null;
  if (id === undefined) return get || (method === "POST" && area !== "feedback") ? base : null;
  if (area === "golden-sets" || !UUID.test(id)) return null;
  const one = `${base}/${id}`;
  if (action === undefined) return get ? one : null;
  if (area === "feedback")
    return action === "promote" && method === "POST" ? `${one}/promote` : null;
  if (!get) return null;
  if (action === "results") return `${one}/results`;
  if (action !== "report") return null;
  const query = new URLSearchParams();
  const baseline = search.get("baseline");
  if (baseline !== null) {
    if (!UUID.test(baseline)) return null;
    query.set("baseline", baseline);
  }
  if (search.get("format") === "md") query.set("format", "md");
  return `${one}/report${query.size ? `?${query}` : ""}`;
}

const STATUSES: readonly string[] = ["pending", "approved", "rejected"] satisfies DraftStatus[];

export function draftsTarget(
  method: string,
  parts: string[],
  search: URLSearchParams,
): string | null {
  const [head, action, ...rest] = parts;
  const base = "/eval/drafts";
  if (rest.length) return null;
  if (head === undefined) {
    const status = search.get("status");
    if (method !== "GET" || (status !== null && !STATUSES.includes(status))) return null;
    return status ? `${base}?status=${status}` : base;
  }
  if (action === undefined) {
    if (head === "generate" && method === "POST") return `${base}/generate`;
    if (head === "golden-sets" && method === "GET") return `${base}/golden-sets`;
    return null;
  }
  return action === "decision" && method === "POST" && UUID.test(head)
    ? `${base}/${head}/decision`
    : null;
}
