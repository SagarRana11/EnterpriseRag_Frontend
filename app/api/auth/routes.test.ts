import { afterEach, describe, expect, it, vi } from "vitest";

import { POST as login } from "./login/route";
import { POST as logout } from "./logout/route";
import { GET as me } from "./me/route";
import { POST as password } from "./password/route";
import { POST as refresh } from "./refresh/route";

const pair = {
  access_token: "acc",
  refresh_token: "ref-secret",
  token_type: "bearer",
  expires_in: 900,
};

function mockFetch(resp: () => Response) {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(resp()),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

function post(path: string, body?: unknown, headers: Record<string, string> = {}) {
  return new Request(`http://web${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AC-WEBAUTH-03 login sets httpOnly refresh cookie", () => {
  it("keeps the refresh token out of the body and in a locked-down cookie", async () => {
    vi.stubEnv("API_URL", "http://api:8000");
    vi.stubEnv("NODE_ENV", "production");
    const fn = mockFetch(() => Response.json(pair));
    const resp = await login(post("/api/auth/login", { email: "a@b.co", password: "pw" }));
    expect(fn.mock.calls[0]![0]).toBe("http://api:8000/auth/login");
    const text = await resp.text();
    expect(text).not.toContain("ref-secret");
    expect(JSON.parse(text)).toEqual({ access_token: "acc", expires_in: 900 });
    const cookie = resp.headers.get("set-cookie")!;
    expect(cookie).toContain("rag_refresh=ref-secret");
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
  });

  it("BR-WEBAUTH-02 relays 429 with Retry-After and sets no cookie", async () => {
    mockFetch(
      () =>
        new Response('{"detail":"Too many"}', { status: 429, headers: { "retry-after": "42" } }),
    );
    const resp = await login(post("/api/auth/login", { email: "a@b.co", password: "pw" }));
    expect(resp.status).toBe(429);
    expect(resp.headers.get("retry-after")).toBe("42");
    expect(resp.headers.get("set-cookie")).toBeNull();
  });

  it("returns 502 when the backend is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("refused"))),
    );
    const resp = await login(post("/api/auth/login", { email: "a@b.co", password: "pw" }));
    expect(resp.status).toBe(502);
  });

  it("rejects a non-JSON body with 400", async () => {
    const req = new Request("http://web/api/auth/login", { method: "POST", body: "x" });
    expect((await login(req)).status).toBe(400);
  });
});

describe("AC-WEBAUTH-04 refresh rotates the cookie", () => {
  it("sends the cookie token and stores the rotated one", async () => {
    const fn = mockFetch(() => Response.json({ ...pair, refresh_token: "ref-2" }));
    const resp = await refresh(
      post("/api/auth/refresh", undefined, { cookie: "x=1; rag_refresh=ref-1" }),
    );
    expect(JSON.parse((fn.mock.calls[0]![1] as RequestInit).body as string)).toEqual({
      refresh_token: "ref-1",
    });
    expect(resp.status).toBe(200);
    expect(resp.headers.get("set-cookie")).toContain("rag_refresh=ref-2");
    expect(await resp.text()).not.toContain("ref-2");
  });

  it("returns 401 without calling the backend when there is no cookie", async () => {
    const fn = mockFetch(() => Response.json(pair));
    const resp = await refresh(post("/api/auth/refresh"));
    expect(resp.status).toBe(401);
    expect(fn).not.toHaveBeenCalled();
  });

  it.each([401, 422])("clears the cookie when the backend rejects the token (%i)", async (code) => {
    mockFetch(() => new Response('{"detail":"x"}', { status: code }));
    const resp = await refresh(
      post("/api/auth/refresh", undefined, { cookie: "rag_refresh=dead" }),
    );
    expect(resp.status).toBe(code);
    expect(resp.headers.get("set-cookie")).toMatch(/Max-Age=0/);
  });
});

describe("AC-WEBAUTH-07 logout", () => {
  it("revokes the token with the access token and clears the cookie", async () => {
    const fn = mockFetch(() => new Response(null, { status: 204 }));
    const resp = await logout(
      post("/api/auth/logout", undefined, {
        cookie: "rag_refresh=ref-1",
        authorization: "Bearer acc",
      }),
    );
    const init = fn.mock.calls[0]![1] as RequestInit;
    expect(fn.mock.calls[0]![0]).toMatch(/\/auth\/logout$/);
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer acc");
    expect(JSON.parse(init.body as string)).toEqual({ refresh_token: "ref-1" });
    expect(resp.status).toBe(204);
    expect(resp.headers.get("set-cookie")).toMatch(/rag_refresh=;.*Max-Age=0/);
  });

  it("refreshes and retries when the access token has expired", async () => {
    const calls: string[] = [];
    const fn = vi.fn((url: string, init?: RequestInit) => {
      calls.push(`${url} ${new Headers(init?.headers).get("authorization") ?? "-"}`);
      if (url.endsWith("/auth/refresh")) {
        return Promise.resolve(
          Response.json({ ...pair, access_token: "acc-2", refresh_token: "ref-2" }),
        );
      }
      const auth = new Headers(init?.headers).get("authorization");
      return Promise.resolve(new Response(null, { status: auth === "Bearer acc-2" ? 204 : 401 }));
    });
    vi.stubGlobal("fetch", fn);
    const resp = await logout(
      post("/api/auth/logout", undefined, {
        cookie: "rag_refresh=ref-1",
        authorization: "Bearer stale",
      }),
    );
    expect(calls).toEqual([
      "http://localhost:8000/auth/logout Bearer stale",
      "http://localhost:8000/auth/refresh -",
      "http://localhost:8000/auth/logout Bearer acc-2",
    ]);
    expect(JSON.parse((fn.mock.calls[2]![1] as RequestInit).body as string)).toEqual({
      refresh_token: "ref-2",
    });
    expect(resp.headers.get("set-cookie")).toMatch(/Max-Age=0/);
  });

  it("revokes via refresh when no access token is held", async () => {
    const fn = mockFetch(() =>
      Response.json({ ...pair, access_token: "acc-2", refresh_token: "ref-2" }),
    );
    await logout(post("/api/auth/logout", undefined, { cookie: "rag_refresh=ref-1" }));
    expect(fn.mock.calls.map(([u]) => u)).toEqual([
      "http://localhost:8000/auth/refresh",
      "http://localhost:8000/auth/logout",
    ]);
  });

  it("clears the cookie even if the backend is down", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("refused"))),
    );
    const resp = await logout(
      post("/api/auth/logout", undefined, {
        cookie: "rag_refresh=ref-1",
        authorization: "Bearer acc",
      }),
    );
    expect(resp.status).toBe(204);
    expect(resp.headers.get("set-cookie")).toMatch(/Max-Age=0/);
  });
});

describe("FR-WEBAUTH-10 me and password forward Authorization", () => {
  it("me relays the backend user", async () => {
    const fn = mockFetch(() => Response.json({ email: "a@b.co" }));
    const req = new Request("http://web/api/auth/me", { headers: { authorization: "Bearer acc" } });
    const resp = await me(req);
    expect((fn.mock.calls[0]![1] as RequestInit).headers).toEqual({ authorization: "Bearer acc" });
    expect(await resp.json()).toEqual({ email: "a@b.co" });
  });

  it("me and password return 401 without Authorization", async () => {
    const fn = mockFetch(() => Response.json({}));
    expect((await me(new Request("http://web/api/auth/me"))).status).toBe(401);
    expect((await password(post("/api/auth/password", {}))).status).toBe(401);
    expect(fn).not.toHaveBeenCalled();
  });

  it("password relays backend errors without touching the cookie", async () => {
    mockFetch(() => new Response('{"detail":"bad"}', { status: 401 }));
    const resp = await password(
      post(
        "/api/auth/password",
        { current_password: "a", new_password: "b" },
        { authorization: "Bearer acc" },
      ),
    );
    expect(resp.status).toBe(401);
    expect(resp.headers.get("set-cookie")).toBeNull();
  });

  it("password stores the new refresh token in the cookie only", async () => {
    mockFetch(() => Response.json({ ...pair, refresh_token: "ref-new" }));
    const resp = await password(
      post(
        "/api/auth/password",
        { current_password: "a", new_password: "b" },
        { authorization: "Bearer acc" },
      ),
    );
    expect(resp.headers.get("set-cookie")).toContain("rag_refresh=ref-new");
    expect(await resp.text()).not.toContain("ref-new");
  });
});
