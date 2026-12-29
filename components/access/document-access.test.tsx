import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

import { DocumentAccess } from "./document-access";

const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

const DOC = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const dept = (id: string, name: string) => ({
  id,
  slug: id,
  name,
  kind: "normal",
  status: "active",
});

function setup(patch: () => Response, departmentIds = ["fin"]) {
  const onSaved = vi.fn();
  const authFetch = vi.fn((url: string) =>
    Promise.resolve(
      url === "/api/departments" ? Response.json([dept("fin", "fin"), dept("hr", "hr")]) : patch(),
    ),
  );
  render(
    <DocumentAccess
      authFetch={authFetch}
      documentId={DOC}
      title="Plan"
      departmentIds={departmentIds}
      classification="internal"
      onSaved={onSaved}
    />,
  );
  return { authFetch, onSaved };
}

beforeEach(() => {
  access.value = accessValue(superAdminMe());
});

describe("FR-WEBACC-07 document access", () => {
  it("moves a document to another department and saves", async () => {
    const { authFetch, onSaved } = setup(() => Response.json({}));
    fireEvent.click(screen.getByRole("button", { name: "Edit access of Plan" }));
    fireEvent.click(await screen.findByLabelText("hr"));
    fireEvent.click(screen.getByLabelText("fin"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patch = authFetch.mock.calls.find(([u]) => u.endsWith("/access")) as unknown as [
      string,
      RequestInit,
    ];
    expect(patch[0]).toBe(`/api/documents/${DOC}/access`);
    expect(patch[1].method).toBe("PATCH");
    expect(JSON.parse(String(patch[1].body))).toEqual({
      department_ids: ["hr"],
      classification: "internal",
    });
  });

  it("on 503 asks to send the same change again", async () => {
    setup(() => new Response("{}", { status: 503 }));
    fireEvent.click(screen.getByRole("button", { name: "Edit access of Plan" }));
    await screen.findByLabelText("fin");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Save again to retry/);
    expect(screen.getByRole("button", { name: "Save again" })).toBeTruthy();
  });

  it("only managers of every department may edit (backend FR-ACC-19)", () => {
    access.value = accessValue(memberMe({ fin: "dept_admin", hr: "contributor" }));
    setup(() => Response.json({}), ["fin", "hr"]);
    expect(screen.getByText("fin, hr · internal")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit access of Plan" })).toBeNull();
  });

  it("a Dept Admin of the only department may edit", () => {
    access.value = accessValue(memberMe({ fin: "dept_admin" }));
    setup(() => Response.json({}));
    expect(screen.getByRole("button", { name: "Edit access of Plan" })).toBeTruthy();
  });
});
