import { afterEach, describe, expect, it, vi } from "vitest";

import {
  GET as usersGet,
  PATCH as usersPatch,
  POST as usersPost,
} from "@/app/api/admin/users/[[...path]]/route";
import { PUT as feedback } from "@/app/api/conversations/[id]/messages/[messageId]/feedback/route";
import { POST as markSafe } from "@/app/api/documents/[id]/versions/[versionId]/mark-safe/route";
import { POST as decide } from "@/app/api/documents/[id]/versions/[versionId]/quarantine-decision/route";
import { POST as quarantine } from "@/app/api/documents/[id]/versions/[versionId]/quarantine/route";

const A = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";
const B = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const upstream = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
vi.stubGlobal("fetch", upstream);
afterEach(() => upstream.mockReset());

const req = (method: string, body?: string, auth = true) =>
  new Request("http://x/", {
    method,
    body,
    headers: { cookie: "secret=1", ...(auth ? { authorization: "Bearer t" } : {}) },
  });
const p = <T>(value: T) => ({ params: Promise.resolve(value) });

const routes = [
  {
    ac: "AC-WEBFB-01 feedback",
    call: (r: Request, id: string, sub: string) => feedback(r, p({ id, messageId: sub })),
    method: "PUT",
    path: `/conversations/${A}/messages/${B}/feedback`,
  },
  {
    ac: "AC-WEBRISK-01 quarantine",
    call: (r: Request, id: string, sub: string) => quarantine(r, p({ id, versionId: sub })),
    method: "POST",
    path: `/documents/${A}/versions/${B}/quarantine`,
  },
  {
    ac: "FR-WEBRRV-03 mark safe",
    call: (r: Request, id: string, sub: string) => markSafe(r, p({ id, versionId: sub })),
    method: "POST",
    path: `/documents/${A}/versions/${B}/mark-safe`,
  },
  {
    ac: "AC-WEBRISK-01 decision",
    call: (r: Request, id: string, sub: string) => decide(r, p({ id, versionId: sub })),
    method: "POST",
    path: `/documents/${A}/versions/${B}/quarantine-decision`,
  },
];

describe.each(routes)("$ac", ({ call, method, path }) => {
  it.each([200, 403, 404, 409])("forwards token and body only and relays %s", async (status) => {
    upstream.mockResolvedValue(Response.json({ detail: "d" }, { status }));
    const res = await call(req(method, '{"a":1}'), A, B);
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ detail: "d" });
    const [url, init] = upstream.mock.calls[0];
    expect(new URL(url).pathname).toBe(path);
    expect(init.method).toBe(method);
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toEqual({
      authorization: "Bearer t",
      "content-type": "application/json",
    });
  });

  it("stops a missing token and a bad id before the backend", async () => {
    expect((await call(req(method, "{}", false), A, B)).status).toBe(401);
    expect((await call(req(method, "{}"), "../admin", B)).status).toBe(404);
    expect((await call(req(method, "{}"), A, "x")).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });
});

describe("AC-WEBCON-01 user administration proxy", () => {
  it.each([
    [usersGet, "GET", undefined, "/admin/users"],
    [usersPost, "POST", undefined, "/admin/users"],
    [usersPatch, "PATCH", [A], `/admin/users/${A}`],
    [usersPost, "POST", [A, "reset-password"], `/admin/users/${A}/reset-password`],
  ] as const)("%o %s %j reaches %s", async (handler, method, path, target) => {
    upstream.mockResolvedValue(Response.json([]));
    const body = method === "GET" ? undefined : "{}";
    await handler(req(method, body), p({ path: path ? [...path] : undefined }));
    expect(new URL(upstream.mock.calls[0][0]).pathname).toBe(target);
  });

  it.each([
    [usersPatch, "PATCH", []],
    [usersGet, "GET", [A]],
    [usersPatch, "PATCH", ["..%2Fauth"]],
    [usersPost, "POST", [A, "promote"]],
    [usersPost, "POST", [A, "reset-password", "x"]],
  ] as const)("%o %s %j is a 404", async (handler, method, path) => {
    const body = method === "GET" ? undefined : "{}";
    expect((await handler(req(method, body), p({ path: [...path] }))).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });
});
