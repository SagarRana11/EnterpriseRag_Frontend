import { backendFetch, jsonInit, tokenResponse } from "@/lib/auth/backend";
import { setRefreshCookie } from "@/lib/auth/cookie";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid body" }, { status: 400 });
  }
  const upstream = await backendFetch("/auth/login", jsonInit(body));
  return tokenResponse(upstream, setRefreshCookie);
}
