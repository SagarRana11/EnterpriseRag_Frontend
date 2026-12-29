import { afterEach, describe, expect, it, vi } from "vitest";

import { forward } from "./proxy";

afterEach(() => vi.unstubAllGlobals());

function stub() {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(new Response(null, { status: 204 })),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("FR-WEBDRIVE-01 forward", () => {
  it("POST sends JSON content-type and the body unchanged", async () => {
    const fn = stub();
    const req = new Request("http://web/x", {
      method: "POST",
      headers: { authorization: "Bearer t", "content-type": "text/plain" },
      body: '{"a":1}',
    });
    await forward(req, "/connectors/gdrive/folders");
    const init = fn.mock.calls[0][1];
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(init?.body).toBe('{"a":1}');
  });

  it("POST without body sends {}", async () => {
    const fn = stub();
    await forward(
      new Request("http://web/x", { method: "POST", headers: { authorization: "Bearer t" } }),
      "/connectors/gdrive/sync",
    );
    expect(fn.mock.calls[0][1]?.body).toBe("{}");
  });

  it("GET carries no body and relays 204", async () => {
    const fn = stub();
    const resp = await forward(
      new Request("http://web/x", { headers: { authorization: "Bearer t" } }),
      "/connectors/gdrive",
    );
    expect(fn.mock.calls[0][1]?.body).toBeUndefined();
    expect(resp.status).toBe(204);
  });
});
