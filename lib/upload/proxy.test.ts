import { afterEach, describe, expect, it, vi } from "vitest";

import { GET as getDocument } from "@/app/api/documents/[id]/route";
import { GET as getParsed } from "@/app/api/documents/[id]/versions/[versionId]/parsed/route";

import { forwardUpload } from "./proxy";

afterEach(() => vi.unstubAllGlobals());

function stub(resp = new Response(null, { status: 202 })) {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(resp),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

const ID = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";

describe("FR-WEBUPLOAD-01 forwardUpload", () => {
  it("401 without a token, backend not called", async () => {
    const fn = stub();
    const resp = await forwardUpload(new Request("http://web/x", { method: "POST", body: "x" }));
    expect(resp.status).toBe(401);
    expect(fn).not.toHaveBeenCalled();
  });

  it("streams the multipart body with only authorization and content-type", async () => {
    const fn = stub();
    const form = new FormData();
    form.append("file", new Blob(["hello"]), "a.txt");
    const req = new Request("http://web/api/documents", {
      method: "POST",
      headers: { authorization: "Bearer t", cookie: "x=1" },
      body: form,
    });
    const contentType = req.headers.get("content-type");
    await forwardUpload(req);
    const [url, init] = fn.mock.calls[0];
    expect(url).toMatch(/\/documents$/);
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers);
    expect([...headers.keys()].sort()).toEqual(["authorization", "content-type"]);
    expect(headers.get("content-type")).toBe(contentType);
    expect(contentType).toContain("boundary=");
    expect((init as RequestInit & { duplex?: string }).duplex).toBe("half");
    expect(init?.body).toBeInstanceOf(ReadableStream);
  });

  it("relays a backend 415 with its body", async () => {
    stub(Response.json({ detail: "Unsupported file type" }, { status: 415 }));
    const resp = await forwardUpload(
      new Request("http://web/x", {
        method: "POST",
        headers: { authorization: "Bearer t", "content-type": "multipart/form-data; boundary=b" },
        body: "--b--",
      }),
    );
    expect(resp.status).toBe(415);
    expect(await resp.json()).toEqual({ detail: "Unsupported file type" });
  });
});

describe("FR-WEBUPLOAD-01 document detail route", () => {
  it("forwards GET /api/documents/{id} to /documents/{id}", async () => {
    const fn = stub(Response.json({ id: ID }));
    const req = new Request(`http://web/api/documents/${ID}`, {
      headers: { authorization: "Bearer t" },
    });
    const resp = await getDocument(req, { params: Promise.resolve({ id: ID }) });
    expect(resp.status).toBe(200);
    expect(fn.mock.calls[0][0]).toMatch(new RegExp(`/documents/${ID}$`));
  });

  it("404 for a non-UUID id without calling the backend", async () => {
    const fn = stub();
    const req = new Request("http://web/api/documents/..%2Fusers", {
      headers: { authorization: "Bearer t" },
    });
    const resp = await getDocument(req, { params: Promise.resolve({ id: "../users" }) });
    expect(resp.status).toBe(404);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("FR-WEBUPLOAD-07 parsed output route", () => {
  const VID = "9a8b7c6d-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
  it("forwards to /documents/{id}/versions/{vid}/parsed", async () => {
    const fn = stub(Response.json({ page_count: 1, elements: [] }));
    const req = new Request("http://web/x", { headers: { authorization: "Bearer t" } });
    const resp = await getParsed(req, { params: Promise.resolve({ id: ID, versionId: VID }) });
    expect(resp.status).toBe(200);
    expect(fn.mock.calls[0][0]).toMatch(new RegExp(`/documents/${ID}/versions/${VID}/parsed$`));
  });

  it("404 for non-UUID ids without calling the backend", async () => {
    const fn = stub();
    const req = new Request("http://web/x", { headers: { authorization: "Bearer t" } });
    const resp = await getParsed(req, { params: Promise.resolve({ id: ID, versionId: "x/../y" }) });
    expect(resp.status).toBe(404);
    expect(fn).not.toHaveBeenCalled();
  });
});
