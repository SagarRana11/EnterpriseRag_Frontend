import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DriveAdmin } from "./drive-admin";
import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

let search = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => search }));

const session = {
  user: { role: "admin" } as { role: string },
  authFetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
};
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));

// FR-WEBACC-03: page gates read the access context (Super Admin unless a test says otherwise).
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

const assign = vi.fn();

type Routes = Record<string, () => Response>;
function backend(routes: Routes) {
  session.authFetch.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    return Promise.resolve(routes[key]?.() ?? Response.json([], { status: 200 }));
  });
}
const calls = () => session.authFetch.mock.calls.map(([u, i]) => `${i?.method ?? "GET"} ${u}`);

beforeEach(() => {
  access.value = accessValue(superAdminMe());
  search = new URLSearchParams();
  session.user = { role: "admin" };
  session.authFetch.mockReset();
  vi.stubGlobal("location", { ...window.location, assign });
  assign.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const connected = {
  "GET /api/connectors/gdrive": () =>
    Response.json({ account_email: "me@drive.example", status: "active" }),
  "GET /api/connectors/gdrive/folders": () =>
    Response.json([{ id: "r1", folder_id: "F1", name: "Reports", last_synced_at: null }]),
  "GET /api/documents": () =>
    Response.json([
      { id: "d1", title: "Plan", source: "gdrive", latest_version: { status: "ready" } },
    ]),
  "GET /api/departments": () =>
    Response.json([
      { id: "fin", slug: "finance", name: "Finance", kind: "normal", status: "active" },
    ]),
};

// FR-WEBACC-02: a department must be chosen before folders can be added.
const chooseFinance = async () => fireEvent.click(await screen.findByLabelText("Finance"));

describe("AC-WEBDRIVE-02 connect", () => {
  it("navigates to the Google URL from auth-url", async () => {
    backend({
      "GET /api/connectors/gdrive": () => Response.json({ detail: "Not found" }, { status: 404 }),
      "GET /api/connectors/gdrive/auth-url": () =>
        Response.json({ url: "https://accounts.google.com/x" }),
    });
    render(<DriveAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect Google Drive" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/x"));
  });

  it("explains when the server has no Drive config", async () => {
    backend({ "GET /api/connectors/gdrive": () => new Response(null, { status: 503 }) });
    render(<DriveAdmin />);
    expect(await screen.findByText(/not configured on the server/)).toBeTruthy();
  });
});

describe("AC-WEBDRIVE-03 connected", () => {
  it("shows account, folders and documents; adds by URL, removes, syncs", async () => {
    backend({
      ...connected,
      "POST /api/connectors/gdrive/folders": () => Response.json({}, { status: 201 }),
      "DELETE /api/connectors/gdrive/folders/r1": () => new Response(null, { status: 204 }),
      "POST /api/connectors/gdrive/sync": () => Response.json({ queued: true }, { status: 202 }),
    });
    render(<DriveAdmin />);
    expect(await screen.findByText("me@drive.example")).toBeTruthy();
    expect(await screen.findByText("Reports")).toBeTruthy();
    expect(await screen.findByText("Plan")).toBeTruthy();

    await chooseFinance();

    fireEvent.change(screen.getByLabelText("Folder ID or URL"), {
      target: { value: "https://drive.google.com/drive/folders/NEW_1?usp=sharing" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add folder" }));
    await waitFor(() => expect(calls()).toContain("POST /api/connectors/gdrive/folders"));
    const post = session.authFetch.mock.calls.find(
      ([u, i]) => i?.method === "POST" && u.endsWith("/folders"),
    );
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      folder_id: "NEW_1",
      department_ids: ["fin"],
      classification: "internal",
    });

    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() => expect(calls()).toContain("DELETE /api/connectors/gdrive/folders/r1"));

    fireEvent.click(screen.getByRole("button", { name: "Sync now" }));
    expect(await screen.findByText(/Sync queued/)).toBeTruthy();
  });

  it("rejects an invalid folder input without calling the backend", async () => {
    backend(connected);
    render(<DriveAdmin />);
    await chooseFinance();
    fireEvent.change(await screen.findByLabelText("Folder ID or URL"), {
      target: { value: "not a folder" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add folder" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/folder ID or folder URL/);
    expect(calls()).not.toContain("POST /api/connectors/gdrive/folders");
  });
});

describe("AC-WEBDRIVE-04 notices and roles", () => {
  it("shows an error notice for ?gdrive=error", async () => {
    search = new URLSearchParams("gdrive=error");
    backend(connected);
    render(<DriveAdmin />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/connection failed/);
  });

  it("non-admin sees no controls and no calls", async () => {
    access.value = accessValue(memberMe({}));
    backend(connected);
    render(<DriveAdmin />);
    expect(screen.getByText("Admins only.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    await new Promise((r) => setTimeout(r, 10));
    expect(session.authFetch).not.toHaveBeenCalled();
  });
});

describe("FR-WEBDRIVE-03/05 error paths", () => {
  it("shows the folder id next to its name", async () => {
    backend(connected);
    render(<DriveAdmin />);
    expect(await screen.findByText("F1")).toBeTruthy();
  });

  it("shows a message when removing a folder fails", async () => {
    backend({
      ...connected,
      "DELETE /api/connectors/gdrive/folders/r1": () =>
        Response.json({ detail: "Not found" }, { status: 404 }),
    });
    render(<DriveAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Not found");
  });

  it("shows Drive 404 on add as a message", async () => {
    backend({
      ...connected,
      "POST /api/connectors/gdrive/folders": () => new Response(null, { status: 404 }),
    });
    render(<DriveAdmin />);
    await chooseFinance();
    fireEvent.change(await screen.findByLabelText("Folder ID or URL"), {
      target: { value: "Missing1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add folder" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/not found in Drive/);
  });

  it("revoked connection offers Reconnect", async () => {
    backend({
      ...connected,
      "GET /api/connectors/gdrive": () =>
        Response.json({ account_email: "me@drive.example", status: "revoked" }),
      "GET /api/connectors/gdrive/auth-url": () =>
        Response.json({ url: "https://accounts.google.com/o/oauth2/auth?x=1" }),
    });
    render(<DriveAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Reconnect" }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/auth?x=1"),
    );
  });

  it("refuses a sign-in URL that is not Google's", async () => {
    backend({
      "GET /api/connectors/gdrive": () => new Response(null, { status: 404 }),
      "GET /api/connectors/gdrive/auth-url": () => Response.json({ url: "javascript:alert(1)" }),
    });
    render(<DriveAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect Google Drive" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Unexpected sign-in address/);
    expect(assign).not.toHaveBeenCalled();
  });

  it("server error on connection is reported, not shown as disconnected", async () => {
    backend({ "GET /api/connectors/gdrive": () => new Response(null, { status: 500 }) });
    render(<DriveAdmin />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Could not load/);
    expect(screen.queryByRole("button", { name: "Connect Google Drive" })).toBeNull();
  });
});
