import { backendFetch, relay } from "@/lib/auth/backend";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// FR-WEBACC-05/06: forward Authorization and a JSON body for allowlisted access paths.
export async function forwardJson(
  request: Request,
  path: string,
  timeoutMs?: number,
): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  const headers: Record<string, string> = { authorization };
  const init: RequestInit = { method: request.method, headers };
  if (["POST", "PUT", "PATCH"].includes(request.method)) {
    headers["content-type"] = "application/json";
    init.body = (await request.text()) || "{}";
  }
  return relay(await backendFetch(path, init, timeoutMs));
}

// Allowlist (backend access/api.py); anything else is a 404 from the proxy.
export function departmentsTarget(method: string, parts: string[]): string | null {
  const [id, sub, userId, ...rest] = parts;
  if (rest.length || !id || !UUID.test(id) || sub !== "members") return null;
  const base = `/departments/${id}/members`;
  if (userId === undefined) return method === "GET" || method === "PUT" ? base : null;
  return method === "DELETE" && UUID.test(userId) ? `${base}/${userId}` : null;
}

export function adminDepartmentsTarget(method: string, parts: string[]): string | null {
  const [id, action, step, ...rest] = parts;
  if (rest.length || !id || !UUID.test(id)) return null;
  const base = `/admin/departments/${id}`;
  if (action === undefined) return method === "PATCH" ? base : null;
  if (method !== "POST") return null;
  if (action === "archive" && step === undefined) return `${base}/archive`;
  if (action === "purge" && step === undefined) return `${base}/purge`;
  if (action === "purge" && step === "confirm") return `${base}/purge/confirm`;
  return null;
}

export function adminUsersTarget(method: string, parts: string[]): string | null {
  const [id, action, ...rest] = parts;
  if (id === undefined) return method === "GET" || method === "POST" ? "/admin/users" : null;
  if (rest.length || !UUID.test(id)) return null;
  if (action === undefined) return method === "PATCH" ? `/admin/users/${id}` : null;
  return method === "POST" && action === "reset-password"
    ? `/admin/users/${id}/reset-password`
    : null;
}
