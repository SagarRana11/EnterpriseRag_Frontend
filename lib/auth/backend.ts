// Same-origin proxy to the backend (FR-FND-08); API_URL is read per request (task 009).
export async function backendFetch(
  path: string,
  init: RequestInit = {},
  timeoutMs = 5000,
): Promise<Response> {
  const apiUrl = process.env.API_URL ?? "http://localhost:8000";
  try {
    return await fetch(`${apiUrl}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return Response.json({ error: "backend unreachable" }, { status: 502 });
  }
}

export function jsonInit(body: unknown, authorization?: string | null): RequestInit {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (authorization) headers.authorization = authorization;
  return { method: "POST", headers, body: JSON.stringify(body) };
}

// Pass status, body and Retry-After through (BR-WEBAUTH-02) without other backend headers.
export async function relay(upstream: Response): Promise<Response> {
  const headers = new Headers({
    "content-type": upstream.headers.get("content-type") ?? "application/json",
  });
  const retryAfter = upstream.headers.get("retry-after");
  if (retryAfter) headers.set("retry-after", retryAfter);
  const body = upstream.status === 204 ? null : await upstream.text();
  return new Response(body, { status: upstream.status, headers });
}

interface TokenPair {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

// FR-WEBAUTH-02/04: the refresh token goes to the cookie, never into the JSON body.
export async function tokenResponse(
  upstream: Response,
  setCookie: (token: string) => string,
): Promise<Response> {
  if (!upstream.ok) return relay(upstream);
  const pair = (await upstream.json()) as TokenPair;
  return Response.json(
    { access_token: pair.access_token, expires_in: pair.expires_in },
    { headers: { "set-cookie": setCookie(pair.refresh_token), "cache-control": "no-store" } },
  );
}
