import { afterEach, describe, expect, it, vi } from "vitest";

import { createConversation, sendMessage } from "./proxy";

const ID = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";

function stub(resp: Response) {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(resp),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

const req = (body = "", auth = "Bearer t") =>
  new Request("http://web/api/x", {
    method: "POST",
    headers: auth ? { authorization: auth, cookie: "rag_refresh=secret" } : {},
    body,
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AC-WEBORCH-01 conversation proxies", () => {
  it("creates a conversation with Authorization only", async () => {
    vi.stubEnv("API_URL", "http://api:8000");
    const fn = stub(Response.json({ id: ID }, { status: 201 }));
    const resp = await createConversation(req());
    expect(resp.status).toBe(201);
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe("http://api:8000/conversations");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe("Bearer t");
    expect(headers.get("cookie")).toBeNull();
  });

  it("returns 401 without a token and 404 for a bad id", async () => {
    const fn = stub(Response.json({}));
    expect((await createConversation(req("", ""))).status).toBe(401);
    expect((await sendMessage(req("{}"), "nope")).status).toBe(404);
    expect(fn).not.toHaveBeenCalled();
  });

  it("streams SSE through", async () => {
    vi.stubEnv("API_URL", "http://api:8000");
    const sse = 'event: step\ndata: {"name":"classifying"}\n\n';
    const fn = stub(new Response(sse, { headers: { "content-type": "text/event-stream" } }));
    const resp = await sendMessage(req('{"content":"hi"}'), ID);
    expect(resp.headers.get("content-type")).toBe("text/event-stream");
    expect(await resp.text()).toBe(sse);
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe(`http://api:8000/conversations/${ID}/messages`);
    expect(init?.body).toBe('{"content":"hi"}');
  });

  it("relays errors before the stream as JSON", async () => {
    stub(Response.json({ detail: "conversation not found" }, { status: 404 }));
    const resp = await sendMessage(req('{"content":"hi"}'), ID);
    expect(resp.status).toBe(404);
    expect(await resp.json()).toEqual({ detail: "conversation not found" });
  });
});
