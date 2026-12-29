import { backendFetch, jsonInit, tokenResponse } from "@/lib/auth/backend";
import { setRefreshCookie } from "@/lib/auth/cookie";

export const dynamic = "force-dynamic";

// FR-AUTH-09 revokes every refresh token and returns a new pair, so the cookie is replaced here.
export async function POST(request: Request): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid body" }, { status: 400 });
  }
  const upstream = await backendFetch("/auth/password", jsonInit(body, authorization));
  return tokenResponse(upstream, setRefreshCookie);
}
