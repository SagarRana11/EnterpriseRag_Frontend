import { afterEach, describe, expect, it, vi } from "vitest";

import { GET as documents } from "@/app/api/documents/route";

import { DELETE, GET, POST } from "./route";

const UUID = "123e4567-e89b-12d3-a456-426614174000";

function stub() {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(Response.json({ ok: true }, { status: 202 })),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

const ctx = (path?: string[]) => ({ params: Promise.resolve({ path }) });
const req = (method: string, body?: string, auth = "Bearer t") =>
  new Request("http://web/x", {
    method,
    headers: auth ? { authorization: auth, cookie: "rag_refresh=secret" } : {},
    body,
  });

afterEach(() => vi.unstubAllGlobals());

describe("AC-WEBDRIVE-01 connector proxy", () => {
  it("forwards Authorization only and relays the status", async () => {
    vi.stubEnv("API_URL", "http://api:8000");
    const fn = stub();
    const resp = await POST(req("POST", '{"folder_id":"abc"}'), ctx(["folders"]));
    expect(resp.status).toBe(202);
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe("http://api:8000/connectors/gdrive/folders");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe("Bearer t");
    expect(headers.get("cookie")).toBeNull();
    expect(init?.body).toBe('{"folder_id":"abc"}');
    vi.unstubAllEnvs();
  });

  it("returns 401 without a token and does not call the backend", async () => {
    const fn = stub();
    const resp = await GET(req("GET", undefined, ""), ctx(["auth-url"]));
    expect(resp.status).toBe(401);
    expect(fn).not.toHaveBeenCalled();
  });

  it.each([
    ["GET", undefined, "/connectors/gdrive"],
    ["DELETE", undefined, "/connectors/gdrive"],
    ["GET", ["auth-url"], "/connectors/gdrive/auth-url"],
    ["GET", ["folders"], "/connectors/gdrive/folders"],
    ["POST", ["sync"], "/connectors/gdrive/sync"],
    ["POST", ["import"], "/connectors/gdrive/import"],
    ["GET", ["imports"], "/connectors/gdrive/imports"],
    ["GET", ["browse"], "/connectors/gdrive/browse\\?folder_id=root"],
    ["DELETE", ["folders", UUID], `/connectors/gdrive/folders/${UUID}`],
  ])("%s %j → %s", async (method, path, expected) => {
    const fn = stub();
    const handler = { GET, POST, DELETE }[method as "GET"];
    await handler(req(method), ctx(path));
    expect(fn.mock.calls[0][0]).toMatch(new RegExp(`${expected}$`));
  });

  it.each([
    ["GET", ["callback"]],
    ["POST", ["auth-url"]],
    ["DELETE", ["folders", "../../documents"]],
    ["GET", ["folders", UUID, "x"]],
    ["POST", ["browse"]],
    ["GET", ["import"]],
  ])("refuses %s %j", async (method, path) => {
    const fn = stub();
    const handler = { GET, POST, DELETE }[method as "GET"];
    expect((await handler(req(method), ctx(path))).status).toBe(404);
    expect(fn).not.toHaveBeenCalled();
  });

  it("passes a valid browse folder id and refuses a bad one", async () => {
    const fn = stub();
    const at = (q: string) =>
      new Request(`http://web/x?${q}`, { headers: { authorization: "Bearer t" } });
    await GET(at("folder_id=abc_-1"), ctx(["browse"]));
    expect(fn.mock.calls[0][0]).toMatch(/\/connectors\/gdrive\/browse\?folder_id=abc_-1$/);
    expect((await GET(at("folder_id=a%27b"), ctx(["browse"]))).status).toBe(404);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("proxies GET /api/documents", async () => {
    const fn = stub();
    await documents(req("GET"));
    expect(fn.mock.calls[0][0]).toMatch(/\/documents$/);
  });
});
