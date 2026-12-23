import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

import { DepartmentsAdmin, slugify } from "./departments-admin";

const session = {
  authFetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
};
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

const FIN = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const OLD = "4f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const U1 = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";
const dept = (id: string, name: string, status = "active", kind = "normal") => ({
  id,
  slug: slugify(name),
  name,
  kind,
  status,
});

type Routes = Record<string, (init?: RequestInit) => Response>;
function backend(routes: Routes) {
  session.authFetch.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    return Promise.resolve(routes[key]?.(init) ?? Response.json([], { status: 200 }));
  });
}
const call = (key: string) =>
  session.authFetch.mock.calls.find(([u, i]) => `${i?.method ?? "GET"} ${u}` === key);

const DEPTS = () =>
  Response.json([
    dept(FIN, "Finance"),
    dept(OLD, "Old", "archived"),
    dept("org", "Org-wide", "active", "org_wide"),
  ]);

beforeEach(() => {
  access.value = accessValue(superAdminMe());
  session.authFetch.mockReset();
});

describe("FR-WEBACC-05 departments (Super Admin)", () => {
  it("creates with a slug from the name", async () => {
    backend({
      "GET /api/departments": DEPTS,
      "POST /api/admin/departments": () => Response.json(dept("n", "Legal Ops"), { status: 201 }),
    });
    render(<DepartmentsAdmin />);
    await screen.findByRole("button", { name: "Finance" });
    fireEvent.change(screen.getByLabelText("New department"), { target: { value: " Legal Ops " } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Department Legal Ops created.")).toBeTruthy();
    const body = JSON.parse(String(call("POST /api/admin/departments")?.[1]?.body)) as unknown;
    expect(body).toEqual({ name: "Legal Ops", slug: "legal-ops" });
  });

  it("archives active departments; system departments have no actions", async () => {
    backend({
      "GET /api/departments": DEPTS,
      [`POST /api/admin/departments/${FIN}/archive`]: () => Response.json(dept(FIN, "Finance")),
    });
    render(<DepartmentsAdmin />);
    await screen.findByRole("button", { name: "Finance" });
    expect(screen.getAllByRole("button", { name: "Archive" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(call(`POST /api/admin/departments/${FIN}/archive`)).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Archive department" }));
    expect(await screen.findByText("Finance archived.")).toBeTruthy();
  });

  const openPurge = async () => {
    render(<DepartmentsAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Purge" }));
    return screen.getByLabelText("Type Old to confirm");
  };

  it("purges an archived department in two steps after the name is typed", async () => {
    backend({
      "GET /api/departments": DEPTS,
      [`POST /api/admin/departments/${OLD}/purge`]: () =>
        Response.json({ confirm_token: "tok", expires_in: 300 }),
      [`POST /api/admin/departments/${OLD}/purge/confirm`]: () =>
        new Response(null, { status: 204 }),
    });
    fireEvent.change(await openPurge(), { target: { value: "Old" } });
    fireEvent.click(screen.getByRole("button", { name: "Purge department" }));
    expect(await screen.findByText("Old purged.")).toBeTruthy();
    const confirm = call(`POST /api/admin/departments/${OLD}/purge/confirm`);
    expect(JSON.parse(String(confirm?.[1]?.body))).toEqual({ confirm_token: "tok" });
  });

  it("does not purge while the typed name does not match", async () => {
    backend({ "GET /api/departments": DEPTS });
    const input = await openPurge();
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "old" } });
    expect(screen.getByRole("button", { name: "Purge department" })).toBeDisabled();
    fireEvent.submit(input.closest("form")!);
    // FR-ACC-16: nothing is requested when the name does not match.
    expect(call(`POST /api/admin/departments/${OLD}/purge`)).toBeUndefined();
  });

  it("renames in a dialog", async () => {
    backend({
      "GET /api/departments": DEPTS,
      [`PATCH /api/admin/departments/${FIN}`]: () => Response.json(dept(FIN, "Treasury")),
    });
    render(<DepartmentsAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Treasury " } });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    expect(await screen.findByText("Renamed.")).toBeTruthy();
    const body = call(`PATCH /api/admin/departments/${FIN}`)?.[1]?.body;
    expect(JSON.parse(String(body))).toEqual({ name: "Treasury" });
  });
});

describe("FR-WEBACC-06 members", () => {
  it("finds a user by email prefix and adds them with a role", async () => {
    backend({
      "GET /api/departments": DEPTS,
      [`GET /api/departments/${FIN}/members`]: () => Response.json([]),
      "GET /api/users/lookup?q=ali": () => Response.json([{ id: U1, email: "alice@example.com" }]),
      [`PUT /api/departments/${FIN}/members`]: () =>
        Response.json({ user_id: U1, department_id: FIN, role: "contributor" }),
    });
    render(<DepartmentsAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Finance" }));
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "contributor" } });
    fireEvent.change(screen.getByLabelText("Find user by email"), { target: { value: "ali" } });
    fireEvent.click(await screen.findByRole("button", { name: "Add as Contributor" }));
    expect(await screen.findByText("Member saved.")).toBeTruthy();
    const put = call(`PUT /api/departments/${FIN}/members`);
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ user_id: U1, role: "contributor" });
  });

  it("does not search under 2 characters", async () => {
    backend({ "GET /api/departments": DEPTS });
    render(<DepartmentsAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Finance" }));
    fireEvent.change(screen.getByLabelText("Find user by email"), { target: { value: "a" } });
    await new Promise((r) => setTimeout(r, 400));
    expect(session.authFetch.mock.calls.some(([u]) => u.startsWith("/api/users/lookup"))).toBe(
      false,
    );
  });

  it("a Dept Admin sees only own departments, cannot grant or remove Dept Admin", async () => {
    access.value = accessValue(memberMe({ [FIN]: "dept_admin" }));
    backend({
      "GET /api/departments": DEPTS,
      [`GET /api/departments/${FIN}/members`]: () =>
        Response.json([{ user_id: U1, department_id: FIN, role: "dept_admin" }]),
      [`DELETE /api/departments/${FIN}/members/${U1}`]: () => new Response(null, { status: 204 }),
    });
    render(<DepartmentsAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Finance" }));
    expect(screen.queryByRole("button", { name: "Old" })).toBeNull();
    expect(screen.queryByLabelText("New department")).toBeNull();
    await screen.findByText(U1);
    const options = [...screen.getByLabelText("Role").querySelectorAll("option")].map(
      (o) => o.value,
    );
    expect(options).toEqual(["viewer", "contributor"]);
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("a member without Dept Admin sees a notice", async () => {
    access.value = accessValue(memberMe({ [FIN]: "viewer" }));
    backend({ "GET /api/departments": DEPTS });
    render(<DepartmentsAdmin />);
    expect(
      await screen.findByText("Only Super Admins and Dept Admins manage departments."),
    ).toBeTruthy();
  });

  it("shows backend errors such as 429 from the lookup", async () => {
    backend({
      "GET /api/departments": DEPTS,
      "GET /api/users/lookup?q=al": () => new Response("{}", { status: 429 }),
    });
    render(<DepartmentsAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Finance" }));
    fireEvent.change(screen.getByLabelText("Find user by email"), { target: { value: "al" } });
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe("Too many lookups; wait a minute."),
    );
  });
});
