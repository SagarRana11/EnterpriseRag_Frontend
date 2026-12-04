import { afterEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AC-FND-08 /api/health proxy", () => {
  it("forwards status and body from API_URL read at request time", async () => {
    vi.stubEnv("API_URL", "http://api:8000");
    const fetchFn = vi.fn(() =>
      Promise.resolve(
        new Response('{"status":"error"}', {
          status: 503,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchFn);
    const resp = await GET();
    expect(fetchFn.mock.calls[0]).toEqual(["http://api:8000/health", expect.anything()]);
    expect(resp.status).toBe(503);
    expect(await resp.text()).toBe('{"status":"error"}');
  });

  it("returns 502 when the backend is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("refused"))),
    );
    const resp = await GET();
    expect(resp.status).toBe(502);
  });
});
