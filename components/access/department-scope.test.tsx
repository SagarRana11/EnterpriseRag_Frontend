import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { type DepartmentScope, scopeField } from "@/lib/access/tags";

import { DepartmentScopeSelect } from "./department-scope";

const dept = (id: string, name: string, status = "active") => ({
  id,
  slug: id,
  name,
  kind: "normal",
  status,
});

function setup(allowAll: boolean, initial: DepartmentScope, only?: string[]) {
  const authFetch = vi.fn(() =>
    Promise.resolve(
      Response.json([dept("fin", "Finance"), dept("hr", "HR"), dept("old", "Old", "archived")]),
    ),
  );
  const seen: DepartmentScope[] = [];
  function Host() {
    const [scope, setScope] = useState<DepartmentScope>(initial);
    return (
      <DepartmentScopeSelect
        authFetch={authFetch}
        value={scope}
        allowAll={allowAll}
        only={only}
        onChange={(s) => {
          seen.push(s);
          setScope(s);
        }}
      />
    );
  }
  render(<Host />);
  return { seen };
}

describe("FR-WEBACC-04, AC-WEBACC-04 department scope", () => {
  it("Super Admin starts on All; unticking All allows a narrower choice", async () => {
    const { seen } = setup(true, "all");
    expect(await screen.findByLabelText("Finance")).toBeDisabled();
    expect(screen.queryByLabelText("Old")).toBeNull();
    fireEvent.click(screen.getByLabelText("All"));
    fireEvent.click(screen.getByLabelText("Finance"));
    fireEvent.click(screen.getByLabelText("HR"));
    expect(seen.at(-1)).toEqual(["fin", "hr"]);
    fireEvent.click(screen.getByLabelText("All"));
    expect(seen.at(-1)).toBe("all");
  });

  it("D-0195: offers only the departments it is told to", async () => {
    setup(false, [], ["hr"]);
    await screen.findByLabelText("HR");
    expect(screen.queryByLabelText("Finance")).toBeNull();
  });

  it("without All, an empty choice means the caller's default scope", async () => {
    setup(false, []);
    await screen.findByLabelText("Finance");
    expect(screen.queryByLabelText("All")).toBeNull();
    expect(screen.getByText("None chosen: every department you can search.")).toBeTruthy();
  });

  it("maps a scope to the request field", () => {
    expect(scopeField("all")).toEqual({ departments: "all" });
    expect(scopeField(["fin"])).toEqual({ departments: ["fin"] });
    expect(scopeField([])).toEqual({});
  });
});
