// Test helper: an AccessProvider value for a Super Admin or a member with department roles.
import { buildAbility, type Me } from "./ability";

const POLICY: Record<string, [string, string][]> = {
  viewer: [
    ["read", "public"],
    ["read", "internal"],
  ],
  contributor: [
    ["read", "public"],
    ["read", "internal"],
    ["tag", "public"],
    ["tag", "internal"],
  ],
  dept_admin: [
    ["read", "*"],
    ["tag", "*"],
    ["manage", ""],
  ],
};

export function superAdminMe(): Me {
  return { super_admin: true, departments: [], rules: [{ action: "manage", subject: "all" }] };
}

// Mirrors backend AccessService.me for normal departments (policy.csv, FR-ACC-21).
export function memberMe(roles: Record<string, string>): Me {
  const rules = Object.entries(roles).flatMap(([id, role]) =>
    (POLICY[role] ?? []).map(([action, level]) => ({
      action,
      subject: "Document",
      conditions: {
        department_id: id,
        ...(level && level !== "*" ? { classification: level } : {}),
      },
    })),
  );
  return {
    super_admin: false,
    departments: Object.entries(roles).map(([id, role]) => ({
      id,
      slug: id,
      name: id,
      kind: "normal" as const,
      role,
    })),
    rules,
  };
}

export function accessValue(me: Me | null, status: "loading" | "ready" | "error" = "ready") {
  return { status, me, ability: buildAbility(me) };
}
