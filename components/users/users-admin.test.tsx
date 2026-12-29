import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { navFor } from "@/components/nav";
import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

import { UsersAdmin } from "./users-admin";

const session = vi.hoisted(() => ({
  user: { id: "me" },
  authFetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
}));
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

const person = (id: string, email: string, over = {}) => ({
  id,
  email,
  role: "user",
  is_active: true,
  must_change_password: false,
  ...over,
});
let write: () => Response;

beforeEach(() => {
  access.value = accessValue(superAdminMe());
  write = () => Response.json({});
  session.authFetch
    .mockReset()
    .mockImplementation((_, init) =>
      Promise.resolve(
        init?.method
          ? write()
          : Response.json([
              person("u", "zoe@x.io"),
              person("me", "admin@x.io", { role: "admin" }),
              person("off", "old@x.io", { is_active: false }),
            ]),
      ),
    );
});

const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const writes = () =>
  session.authFetch.mock.calls
    .filter(([, i]) => i?.method)
    .map(([url, i]) => [i?.method, url, JSON.parse(String(i?.body))]);

describe("AC-WEBCON-02 user list", () => {
  it("lists accounts with their state and no actions on the caller's own", async () => {
    render(<UsersAdmin />);
    const rows = within(await screen.findByRole("list", { name: "Users" })).getAllByRole(
      "listitem",
    );
    expect(rows.map((r) => r.textContent)).toEqual([
      "admin@x.ioSuper AdminActiveYou",
      expect.stringContaining("old@x.ioMemberDisabled"),
      expect.stringContaining("zoe@x.ioMemberActive"),
    ]);
  });

  it("is for Super Admins only, in the page and in the menu", () => {
    access.value = accessValue(memberMe({ fin: "dept_admin" }));
    render(<UsersAdmin />);
    expect(screen.getByText("Admins only.")).toBeTruthy();
    expect(session.authFetch).not.toHaveBeenCalled();
    const keys = (v: typeof access.value) => navFor(v.me, v.ability).map((n) => n.key);
    expect(keys(access.value)).not.toContain("users");
    expect(keys(accessValue(superAdminMe()))).toContain("users");
  });
});

describe("AC-WEBCON-03 account changes", () => {
  it("creates an account and clears the temporary password", async () => {
    render(<UsersAdmin />);
    await screen.findByText("zoe@x.io");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " new@x.io " } });
    const password = screen.getByLabelText<HTMLInputElement>("Temporary password");
    fireEvent.change(password, { target: { value: "temporary-pass" } });
    await act(async () => {
      fireEvent.submit(screen.getByRole("form", { name: "Create account" }));
    });
    expect(writes()).toEqual([
      ["POST", "/api/admin/users", { email: "new@x.io", password: "temporary-pass", role: "user" }],
    ]);
    expect(password.value).toBe("");
  });

  it("asks before it changes a role, disables, enables or resets", async () => {
    render(<UsersAdmin />);
    await screen.findByText("zoe@x.io");
    await click("Make Super Admin: zoe@x.io");
    expect(writes()).toEqual([]);
    await click("Change account type");
    await click("Disable: zoe@x.io");
    await click("Disable account");
    await click("Enable: old@x.io");
    await click("Enable account");
    await click("Reset password: zoe@x.io");
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Temporary password"), {
      target: { value: "another-pass-1" },
    });
    await act(async () => {
      fireEvent.click(dialog.getByRole("button", { name: "Reset password" }));
    });
    expect(writes()).toEqual([
      ["PATCH", "/api/admin/users/u", { role: "admin" }],
      ["PATCH", "/api/admin/users/u", { is_active: false }],
      ["PATCH", "/api/admin/users/off", { is_active: true }],
      ["POST", "/api/admin/users/u/reset-password", { password: "another-pass-1" }],
    ]);
  });

  it("shows the backend's reason when it refuses", async () => {
    write = () =>
      Response.json({ detail: "the last active admin cannot be disabled" }, { status: 409 });
    render(<UsersAdmin />);
    await screen.findByText("zoe@x.io");
    await click("Disable: zoe@x.io");
    await click("Disable account");
    expect(screen.getByRole("alert").textContent).toMatch(/last active admin/);
  });

  it("shows why an address was rejected", async () => {
    const msg = "value is not a valid email address: special-use domain.";
    write = () =>
      Response.json({ detail: [{ loc: ["body", "email"], msg, type: "x" }] }, { status: 422 });
    render(<UsersAdmin />);
    await screen.findByText("zoe@x.io");
    await act(async () => {
      fireEvent.submit(screen.getByRole("form", { name: "Create account" }));
    });
    expect(screen.getByRole("alert").textContent).toBe(msg);
  });

  it("keeps the dialog open while the change is being sent", async () => {
    let answer: (r: Response) => void = () => {};
    const list = session.authFetch.getMockImplementation()!;
    session.authFetch.mockImplementation((url, init) =>
      init?.method ? new Promise((resolve) => (answer = resolve)) : list(url, init),
    );
    render(<UsersAdmin />);
    await screen.findByText("zoe@x.io");
    await click("Disable: zoe@x.io");
    await click("Disable account");
    await click("Close");
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(async () => answer(Response.json({})));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
