import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

function stub(resp = Response.json({ hits: [], degraded: [] })) {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(resp),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

const req = (body: string, auth = "Bearer t") =>
  new Request("http://web/api/retrieval/search", {
    method: "POST",
    headers: auth ? { authorization: auth, cookie: "rag_refresh=secret" } : {},
    body,
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AC-WEBSEARCH-01 search proxy", () => {
  it("forwards Authorization and body only, relays the status", async () => {
    vi.stubEnv("API_URL", "http://api:8000");
    const fn = stub(Response.json({ detail: "search unavailable" }, { status: 503 }));
    const resp = await POST(req('{"query":"leave"}'));
    expect(resp.status).toBe(503);
    expect(await resp.json()).toEqual({ detail: "search unavailable" });
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe("http://api:8000/retrieval/search");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe("Bearer t");
    expect(headers.get("cookie")).toBeNull();
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"query":"leave"}');
  });

  it("returns 401 without a token and does not call the backend", async () => {
    const fn = stub();
    const resp = await POST(req('{"query":"leave"}', ""));
    expect(resp.status).toBe(401);
    expect(fn).not.toHaveBeenCalled();
  });
});
