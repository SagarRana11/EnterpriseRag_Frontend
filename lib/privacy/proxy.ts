import { UUID } from "@/lib/access/proxy";

import { LEVELS } from "./types";

// FR-WEBPII-01: query parameters each path may pass on; `state` and `kind` can repeat.
function withQuery(path: string, search: URLSearchParams, keys: readonly string[]): string {
  const query = new URLSearchParams();
  for (const [key, value] of search) if (keys.includes(key)) query.append(key, value);
  return query.size ? `${path}?${query}` : path;
}

const POST_ONLY = ["corrections", "marks", "evaluate", "requests", "approve", "reject"];

function reviewsTarget(method: string, parts: string[], search: URLSearchParams): string | null {
  const [id, sub, subId, action, ...rest] = parts;
  const base = "/privacy/reviews";
  if (rest.length) return null;
  const get = method === "GET";
  if (id === undefined) return get ? withQuery(base, search, ["state", "mine", "overdue"]) : null;
  if (id === "bulk-approve")
    return method === "POST" && sub === undefined ? `${base}/bulk-approve` : null;
  if (!UUID.test(id)) return null;
  const one = `${base}/${id}`;
  if (sub === undefined) return get ? one : null;
  if (subId === undefined) {
    if (get && sub === "elements") return withQuery(`${one}/elements`, search, ["offset", "limit"]);
    if (get && sub === "groups")
      return withQuery(`${one}/groups`, search, [
        "entity",
        "label",
        "action",
        "uncertain",
        "offset",
        "limit",
      ]);
    if (method === "PUT" && sub === "category") return `${one}/category`;
    return method === "POST" && POST_ONLY.includes(sub) ? `${one}/${sub}` : null;
  }
  if (!UUID.test(subId)) return null;
  if (action === undefined)
    return method === "DELETE" && (sub === "corrections" || sub === "requests")
      ? `${one}/${sub}/${subId}`
      : null;
  return method === "POST" && sub === "requests" && action === "decide"
    ? `${one}/requests/${subId}/decide`
    : null;
}

// Allowlist of backend privacy paths (privacy/api.py); anything else is a 404 from the proxy.
export function privacyTarget(
  method: string,
  parts: string[],
  search: URLSearchParams,
): string | null {
  const [area, id, sub, ...rest] = parts;
  if (area === "reviews") return reviewsTarget(method, parts.slice(1), search);
  if (rest.length) return null;
  const get = method === "GET";
  const base = `/privacy/${area}`;
  if (area === "policies") {
    const category = search.get("category_id");
    if (!(LEVELS as readonly string[]).includes(id)) return null;
    if (category !== null && !UUID.test(category)) return null;
    if (sub === "versions")
      return get ? withQuery(`${base}/${id}/versions`, search, ["category_id"]) : null;
    if (sub !== undefined) return null;
    if (get) return withQuery(`${base}/${id}`, search, ["category_id", "version"]);
    return method === "PUT" ? withQuery(`${base}/${id}`, search, ["category_id"]) : null;
  }
  if (sub !== undefined) return null;
  if (area === "categories") {
    if (id === undefined) return get || method === "POST" ? base : null;
    return method === "PATCH" && UUID.test(id) ? `${base}/${id}` : null;
  }
  if (id !== undefined) return null;
  if (area === "re-evaluations") return get || method === "POST" ? base : null;
  if (!get) return null;
  if (area === "settings" || area === "overview") return base;
  if (area === "audit")
    return withQuery(base, search, ["cursor", "limit", "kind", "document_id", "user_id"]);
  return null;
}

// Up to 100 documents in one call; the rest works on one review, which can be a large sheet.
export function privacyTimeout(method: string, path: string): number {
  if (path.endsWith("/bulk-approve") || path.endsWith("/re-evaluations")) return 60_000;
  return method === "GET" && !path.includes("/reviews/") ? 10_000 : 20_000;
}
