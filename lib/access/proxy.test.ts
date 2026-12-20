import { describe, expect, it } from "vitest";

import { adminDepartmentsTarget, departmentsTarget } from "./proxy";

const D = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const U = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";

describe("FR-WEBACC-05/06 proxy allowlist", () => {
  it("members routes", () => {
    expect(departmentsTarget("GET", [D, "members"])).toBe(`/departments/${D}/members`);
    expect(departmentsTarget("PUT", [D, "members"])).toBe(`/departments/${D}/members`);
    expect(departmentsTarget("DELETE", [D, "members", U])).toBe(`/departments/${D}/members/${U}`);
    expect(departmentsTarget("POST", [D, "members"])).toBeNull();
    expect(departmentsTarget("GET", ["x", "members"])).toBeNull();
    expect(departmentsTarget("DELETE", [D, "members", "../etc"])).toBeNull();
  });

  it("admin department routes", () => {
    expect(adminDepartmentsTarget("PATCH", [D])).toBe(`/admin/departments/${D}`);
    expect(adminDepartmentsTarget("POST", [D, "archive"])).toBe(`/admin/departments/${D}/archive`);
    expect(adminDepartmentsTarget("POST", [D, "purge"])).toBe(`/admin/departments/${D}/purge`);
    expect(adminDepartmentsTarget("POST", [D, "purge", "confirm"])).toBe(
      `/admin/departments/${D}/purge/confirm`,
    );
    expect(adminDepartmentsTarget("DELETE", [D])).toBeNull();
    expect(adminDepartmentsTarget("POST", [D, "delete"])).toBeNull();
  });
});
