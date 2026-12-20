import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type AccessTags, EMPTY_TAGS } from "@/lib/access/tags";

import { AccessTagsPicker } from "./access-tags-picker";
import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

// FR-WEBACC-03: page gates read the access context (Super Admin unless a test says otherwise).
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

const dept = (id: string, name: string, kind = "normal", status = "active") => ({
  id,
  slug: id,
  name,
  kind,
  status,
});

function setup(reply: Response) {
  const authFetch = vi.fn(() => Promise.resolve(reply));
  const seen: AccessTags[] = [];
  function Host() {
    const [tags, setTags] = useState<AccessTags>(EMPTY_TAGS);
    return (
      <AccessTagsPicker
        authFetch={authFetch}
        value={tags}
        onChange={(t) => {
          seen.push(t);
          setTags(t);
        }}
      />
    );
  }
  render(<Host />);
  return { authFetch, seen };
}

beforeEach(() => {
  access.value = accessValue(superAdminMe());
});

describe("FR-WEBACC-01/02, AC-WEBACC-01/02 access tags picker", () => {
  it("lists active departments except Unassigned and archived; toggles and classifies", async () => {
    const { authFetch, seen } = setup(
      Response.json([
        dept("fin", "Finance"),
        dept("hr", "HR"),
        dept("old", "Old", "normal", "archived"),
        dept("un", "Unassigned", "unassigned"),
      ]),
    );
    fireEvent.click(await screen.findByLabelText("Finance"));
    expect(authFetch).toHaveBeenCalledWith("/api/departments");
    expect(screen.queryByLabelText("Old")).toBeNull();
    expect(screen.queryByLabelText("Unassigned")).toBeNull();
    fireEvent.change(screen.getByLabelText("Classification"), {
      target: { value: "confidential" },
    });
    expect(seen.at(-1)).toEqual({ departmentIds: ["fin"], classification: "confidential" });
    fireEvent.click(screen.getByLabelText("Finance"));
    expect(seen.at(-1)?.departmentIds).toEqual([]);
    expect(screen.getByText("Choose at least one department.")).toBeTruthy();
  });

  it("Org-wide narrows the classification to Public (backend can_tag, TD-0055)", async () => {
    const { seen } = setup(Response.json([dept("org", "Org-wide", "org_wide")]));
    fireEvent.click(await screen.findByLabelText("Org-wide"));
    expect(seen.at(-1)).toEqual({ departmentIds: ["org"], classification: "public" });
    const options = [...screen.getByLabelText("Classification").querySelectorAll("option")];
    expect(options.map((o) => o.value)).toEqual(["public"]);
  });

  it("AC-WEBACC-03 a contributor sees only own departments, up to Internal", async () => {
    access.value = accessValue(memberMe({ fin: "contributor" }));
    const { seen } = setup(
      Response.json([
        dept("fin", "Finance"),
        dept("hr", "HR"),
        dept("org", "Org-wide", "org_wide"),
      ]),
    );
    fireEvent.click(await screen.findByLabelText("Finance"));
    expect(screen.queryByLabelText("HR")).toBeNull();
    expect(screen.queryByLabelText("Org-wide")).toBeNull();
    const options = [...screen.getByLabelText("Classification").querySelectorAll("option")];
    expect(options.map((o) => o.value)).toEqual(["public", "internal"]);
    expect(seen.at(-1)).toEqual({ departmentIds: ["fin"], classification: "internal" });
  });

  it("shows an error when departments cannot be loaded", async () => {
    setup(new Response(null, { status: 503 }));
    expect((await screen.findByRole("alert")).textContent).toBe("Could not load departments.");
  });

  it("caps the choice at 20 departments", async () => {
    const many = Array.from({ length: 21 }, (_, i) => dept(`d${i}`, `Dept ${i}`));
    const { seen } = setup(Response.json(many));
    await screen.findByLabelText("Dept 0");
    for (let i = 0; i < 21; i++) fireEvent.click(screen.getByLabelText(`Dept ${i}`));
    expect(seen.at(-1)?.departmentIds).toHaveLength(20);
  });

  it("says when no department is available", async () => {
    setup(Response.json([]));
    expect(await screen.findByText("No departments available.")).toBeTruthy();
  });
});
