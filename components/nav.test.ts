import { describe, expect, it } from "vitest";

import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

import { navFor } from "./nav";

const keys = (me: ReturnType<typeof memberMe>) =>
  navFor(me, accessValue(me).ability).map((n) => n.key);

describe("D-0195 menu by role", () => {
  it.each([
    ["viewer", ["home"]],
    ["contributor", ["home", "documents", "reviews"]],
    ["dept_admin", ["home", "search", "documents", "reviews", "departments", "evaluation"]],
  ])("%s", (role, expected) => {
    expect(keys(memberMe({ hr: role }))).toEqual(expected);
  });

  it("leaves only Home to someone who just reads Org-wide", () => {
    const me = memberMe({});
    me.departments.push({
      id: "org",
      slug: "org-wide",
      name: "Org-wide",
      kind: "org_wide",
      role: "org_reader",
    });
    expect(keys(me)).toEqual(["home"]);
  });

  it("keeps every page for a Super Admin", () => {
    expect(keys(superAdminMe())).toHaveLength(8);
  });
});
