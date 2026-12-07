import { backendFetch, jsonInit, tokenResponse } from "@/lib/auth/backend";
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from "@/lib/auth/cookie";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const token = readRefreshCookie(request);
  if (!token) return Response.json({ error: "no session" }, { status: 401 });
  const upstream = await backendFetch("/auth/refresh", jsonInit({ refresh_token: token }));
  const resp = await tokenResponse(upstream, setRefreshCookie);
  // A rejected refresh token (revoked, expired, reused or malformed) is dead: drop the cookie.
  if (upstream.status >= 400 && upstream.status < 500)
    resp.headers.set("set-cookie", clearRefreshCookie());
  return resp;
}
