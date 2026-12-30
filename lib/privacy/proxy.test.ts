import { afterEach, describe, expect, it, vi } from "vitest";

import { DELETE, GET, POST } from "@/app/api/privacy/[...path]/route";

import { privacyTarget } from "./proxy";

afterEach(() => vi.unstubAllGlobals());

const R = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const C = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";
const ctx = (...path: string[]) => ({ params: Promise.resolve({ path }) });

describe("AC-WEBPII-10 privacy proxy", () => {
  it.each([
    ["GET", "settings", "/privacy/settings"],
    ["GET", "reviews", "/privacy/reviews"],
    [
      "GET",
      "reviews?state=releasing&state=evaluating&mine=true&x=1",
      "/privacy/reviews?state=releasing&state=evaluating&mine=true",
    ],
    ["POST", "reviews/bulk-approve", "/privacy/reviews/bulk-approve"],
    ["GET", `reviews/${R}`, `/privacy/reviews/${R}`],
    [
      "GET",
      `reviews/${R}/elements?offset=30&limit=30`,
      `/privacy/reviews/${R}/elements?offset=30&limit=30`,
    ],
    [
      "GET",
      `reviews/${R}/groups?entity=PERSON&uncertain=true&value=Asha`,
      `/privacy/reviews/${R}/groups?entity=PERSON&uncertain=true`,
    ],
    ["POST", `reviews/${R}/corrections`, `/privacy/reviews/${R}/corrections`],
    ["DELETE", `reviews/${R}/corrections/${C}`, `/privacy/reviews/${R}/corrections/${C}`],
    ["POST", `reviews/${R}/marks`, `/privacy/reviews/${R}/marks`],
    ["PUT", `reviews/${R}/category`, `/privacy/reviews/${R}/category`],
    ["POST", `reviews/${R}/evaluate`, `/privacy/reviews/${R}/evaluate`],
    ["POST", `reviews/${R}/requests`, `/privacy/reviews/${R}/requests`],
    ["DELETE", `reviews/${R}/requests/${C}`, `/privacy/reviews/${R}/requests/${C}`],
    ["POST", `reviews/${R}/requests/${C}/decide`, `/privacy/reviews/${R}/requests/${C}/decide`],
    ["POST", `reviews/${R}/approve`, `/privacy/reviews/${R}/approve`],
    ["POST", `reviews/${R}/reject`, `/privacy/reviews/${R}/reject`],
    ["GET", "categories", "/privacy/categories"],
    ["POST", "categories", "/privacy/categories"],
    ["PATCH", `categories/${C}`, `/privacy/categories/${C}`],
    [
      "GET",
      `policies/category?category_id=${C}&version=2`,
      `/privacy/policies/category?category_id=${C}&version=2`,
    ],
    ["PUT", `policies/platform?version=2`, "/privacy/policies/platform"],
    ["GET", "policies/organisation/versions", "/privacy/policies/organisation/versions"],
    ["GET", "overview", "/privacy/overview"],
    [
      "GET",
      "audit?kind=viewed&kind=marked&cursor=a&q=1",
      "/privacy/audit?kind=viewed&kind=marked&cursor=a",
    ],
    ["GET", "re-evaluations", "/privacy/re-evaluations"],
    ["POST", "re-evaluations", "/privacy/re-evaluations"],
    ["GET", "reviews/x", null],
    ["GET", `reviews/${R}/marks`, null],
    ["POST", `reviews/${R}/elements`, null],
    ["DELETE", `reviews/${R}`, null],
    ["DELETE", `reviews/${R}/marks/${C}`, null],
    ["POST", `reviews/${R}/requests/${C}/other`, null],
    ["POST", `reviews/${R}/requests/${C}/decide/x`, null],
    ["GET", "reviews/bulk-approve", null],
    ["GET", "policies", null],
    ["GET", "policies/mark", null],
    ["GET", "policies/category?category_id=../x", null],
    ["POST", "policies/platform", null],
    ["PATCH", "categories/x", null],
    ["POST", "overview", null],
    ["GET", "audit/x", null],
    ["GET", "other", null],
  ])("%s %s", (method, address, to) => {
    const [path, query] = address.split("?");
    expect(privacyTarget(method, path.split("/"), new URLSearchParams(query))).toBe(to);
  });

  it("401 without a token, 404 off the list; the backend is not called", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    expect((await GET(new Request("http://web/x"), ctx("settings"))).status).toBe(401);
    const off = await GET(new Request("http://web/x"), ctx("nope"));
    expect([off.status, off.headers.get("cache-control")]).toEqual([404, "no-store"]);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("answers are never stored, also those without a body", async () => {
    const answers = [Response.json([{ title: "x" }]), new Response(null, { status: 204 })];
    vi.stubGlobal("fetch", () => Promise.resolve(answers.shift()));
    const headers = { authorization: "Bearer t" };
    const list = await GET(new Request("http://web/x", { headers }), ctx("reviews"));
    expect([list.status, list.headers.get("cache-control")]).toEqual([200, "no-store"]);
    const gone = await DELETE(
      new Request("http://web/x", { method: "DELETE", headers }),
      ctx("reviews", R, "requests", C),
    );
    expect([gone.status, gone.headers.get("cache-control")]).toEqual([204, "no-store"]);
  });

  it("passes the body on", async () => {
    const fetched = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(Response.json({ revision: 2 })),
    );
    vi.stubGlobal("fetch", fetched);
    await POST(
      new Request("http://web/x", {
        method: "POST",
        headers: { authorization: "Bearer t" },
        body: '{"revision":1}',
      }),
      ctx("reviews", R, "approve"),
    );
    expect(fetched.mock.calls[0][1]?.body).toBe('{"revision":1}');
  });
});
