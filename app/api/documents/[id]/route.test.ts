import { afterEach, expect, it, vi } from "vitest";

import { DELETE } from "./route";

const ID = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const call = (id: string) =>
  DELETE(
    new Request("http://x/api/documents/x", {
      method: "DELETE",
      headers: { authorization: "Bearer t" },
    }),
    { params: Promise.resolve({ id }) },
  );

afterEach(() => vi.unstubAllGlobals());

it("FR-WEBUPLOAD-09: forwards the delete and passes the empty 204 through", async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  expect((await call(ID)).status).toBe(204);
  const [url, init] = fetchMock.mock.calls[0];
  expect(String(url)).toMatch(new RegExp(`/documents/${ID}$`));
  expect(init.method).toBe("DELETE");
});

it("rejects an id that is not a UUID without calling the backend", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  expect((await call("../users")).status).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
});
