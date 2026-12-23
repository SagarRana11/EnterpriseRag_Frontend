import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/admin/eval/[...path]/route";
import { GET as getDrafts } from "@/app/api/eval/drafts/[[...path]]/route";

import { draftsTarget, evalAdminTarget } from "./proxy";

afterEach(() => vi.unstubAllGlobals());

const R = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const B = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";
const q = (s = "") => new URLSearchParams(s);

describe("AC-WEBEVAL-01 evaluation proxy allowlist", () => {
  it.each([
    ["GET", ["golden-sets"], "", "/admin/eval/golden-sets"],
    ["POST", ["golden-sets"], "", "/admin/eval/golden-sets"],
    ["GET", ["runs"], "x=1", "/admin/eval/runs"],
    ["POST", ["runs"], "", "/admin/eval/runs"],
    ["GET", ["runs", R], "", `/admin/eval/runs/${R}`],
    ["GET", ["runs", R, "results"], "", `/admin/eval/runs/${R}/results`],
    ["GET", ["runs", R, "report"], "", `/admin/eval/runs/${R}/report`],
    [
      "GET",
      ["runs", R, "report"],
      `baseline=${B}&format=md&x=1`,
      `/admin/eval/runs/${R}/report?baseline=${B}&format=md`,
    ],
    ["GET", ["feedback"], "", "/admin/eval/feedback"],
    ["GET", ["feedback", B], "", `/admin/eval/feedback/${B}`],
    ["POST", ["feedback", B, "promote"], "", `/admin/eval/feedback/${B}/promote`],
    ["POST", ["feedback"], "", null],
    ["GET", ["feedback", B, "promote"], "", null],
    ["GET", ["runs", "../users"], "", null],
    ["GET", ["runs", R, "report"], "baseline=../x", null],
    ["POST", ["runs", R], "", null],
    ["GET", ["golden-sets", R], "", null],
    ["GET", ["runs", R, "results", "x"], "", null],
    ["GET", ["other"], "", null],
  ] as const)("%s %j ?%s", (method, parts, search, to) => {
    expect(evalAdminTarget(method, [...parts], q(search))).toBe(to);
  });

  it.each([
    ["GET", [], "status=pending", "/eval/drafts?status=pending"],
    ["GET", [], "", "/eval/drafts"],
    ["GET", ["golden-sets"], "", "/eval/drafts/golden-sets"],
    ["POST", ["generate"], "", "/eval/drafts/generate"],
    ["POST", [R, "decision"], "", `/eval/drafts/${R}/decision`],
    ["GET", [], "status=x%26y", null],
    ["POST", [], "", null],
    ["GET", ["generate"], "", null],
    ["POST", ["x", "decision"], "", null],
    ["POST", [R, "delete"], "", null],
  ] as const)("drafts %s %j ?%s", (method, parts, search, to) => {
    expect(draftsTarget(method, [...parts], q(search))).toBe(to);
  });

  it("401 without a token and 404 off the list, backend not called", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const ctx = (...path: string[]) => ({ params: Promise.resolve({ path }) });
    expect((await GET(new Request("http://web/x"), ctx("runs"))).status).toBe(401);
    expect((await getDrafts(new Request("http://web/x"), { params: Promise.resolve({}) })).status) //
      .toBe(401);
    expect((await GET(new Request("http://web/x"), ctx("nope"))).status).toBe(404);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("streams the golden-set file with its multipart boundary", async () => {
    const fetched = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(Response.json({}, { status: 201 })),
    );
    vi.stubGlobal("fetch", fetched);
    const body = new FormData();
    body.append("file", new Blob(["{}"]), "q.jsonl");
    const req = new Request("http://web/x", {
      method: "POST",
      headers: { authorization: "Bearer t" },
      body,
    });
    const type = req.headers.get("content-type");
    const resp = await POST(req, { params: Promise.resolve({ path: ["golden-sets"] }) });
    expect(resp.status).toBe(201);
    const [url, init] = fetched.mock.calls[0];
    expect(url).toMatch(/\/admin\/eval\/golden-sets$/);
    expect(new Headers(init?.headers).get("content-type")).toBe(type);
  });
});
