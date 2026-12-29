// Test helper: a fake backend and an address that works. It must not import the page: the mocks
// of the modules the page uses come from here.
import { fireEvent, screen } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { vi } from "vitest";

import { accessValue, superAdminMe } from "@/lib/access/test-access";
import type { MyDepartment } from "@/lib/access/ability";

export const session = {
  authFetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
};
export const access = { value: accessValue(superAdminMe()) };

// Like Next: pushState updates useSearchParams.
let search = new URLSearchParams();
const listeners = new Set<() => void>();
export const go = (query: string) => {
  search = new URLSearchParams(query);
  listeners.forEach((l) => l());
};
export const useSearchParams = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => search,
  );

export type Routes = Record<string, () => Response | Promise<Response>>;
export function backend(routes: Routes) {
  session.authFetch.mockImplementation((url, init) =>
    Promise.resolve(
      routes[`${init?.method ?? "GET"} ${url}`]?.() ??
        (/^\/api\/documents\/.+/.test(url)
          ? new Response(null, { status: 404 })
          : Response.json([])),
    ),
  );
}
export const calls = () =>
  session.authFetch.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${url}`);
export const bodyOf = (call: string) =>
  session.authFetch.mock.calls.find(
    ([url, init]) => `${init?.method ?? "GET"} ${url}` === call,
  )?.[1]?.body;

export function reset() {
  window.sessionStorage.clear();
  session.authFetch.mockReset();
  search = new URLSearchParams();
  vi.spyOn(window.history, "pushState").mockImplementation((_s, _t, url) =>
    go(String(url).split("?")[1] ?? ""),
  );
}

export const dept = (
  id: string,
  name: string,
  kind: "normal" | "org_wide" = "normal",
): MyDepartment => ({ id, slug: id, name, kind, role: "super_admin" });
export const asSuper = (...departments: MyDepartment[]) => {
  access.value = accessValue({ ...superAdminMe(), departments });
};

export const VER = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";
export const checks = (result: string, names = ["malware", "parsing", "prompt_injection", "pii"]) =>
  names.map((name) => ({ name, result, detail: null as string | null }));
// Ready and indexed unless a test says otherwise.
export const doc = (id: string, title: string, over: object = {}, version: object = {}) => ({
  id,
  title,
  source: "upload",
  department_ids: ["hr"],
  classification: "internal",
  index_status: "indexed",
  indexed_version: 1,
  chunk_count: 7,
  ...over,
  latest_version: {
    id: VER,
    version: 1,
    status: "ready",
    filename: title,
    size_bytes: 2048,
    mime_type: "application/pdf",
    checks: checks("passed"),
    ...version,
  },
});

export const click = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }));
export function file(name: string, size = 5): File {
  const f = new File(["x"], name);
  Object.defineProperty(f, "size", { value: size });
  return f;
}
export const drop = (...files: File[]) =>
  fireEvent.drop(document.body, { dataTransfer: { types: ["Files"], files } });
export const row = (name: string) => screen.findByRole("row", { name });
