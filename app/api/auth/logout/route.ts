import { backendFetch, jsonInit } from "@/lib/auth/backend";
import { clearRefreshCookie, readRefreshCookie } from "@/lib/auth/cookie";

export const dynamic = "force-dynamic";

// FR-WEBAUTH-06: the refresh token must be revoked server-side, but backend logout needs a valid
// access token. If the caller's is missing or expired, rotate the cookie token once and log out
// with the fresh pair. The cookie is cleared whatever the backend answers.
export async function POST(request: Request): Promise<Response> {
  const done = () =>
    new Response(null, { status: 204, headers: { "set-cookie": clearRefreshCookie() } });
  const token = readRefreshCookie(request);
  if (!token) return done();

  const authorization = request.headers.get("authorization");
  if (authorization) {
    const first = await backendFetch(
      "/auth/logout",
      jsonInit({ refresh_token: token }, authorization),
    );
    if (first.status !== 401) return done();
  }

  const refreshed = await backendFetch("/auth/refresh", jsonInit({ refresh_token: token }));
  if (refreshed.ok) {
    const pair = (await refreshed.json()) as { access_token: string; refresh_token: string };
    await backendFetch(
      "/auth/logout",
      jsonInit({ refresh_token: pair.refresh_token }, `Bearer ${pair.access_token}`),
    );
  }
  return done();
}
