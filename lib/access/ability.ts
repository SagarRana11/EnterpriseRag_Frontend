import { createMongoAbility, type MongoAbility, subject } from "@casl/ability";

import { CLASSIFICATIONS, type Classification, type Department } from "./tags";

// Backend access/schemas.py MeOut, AccessRule, MyDepartment (FR-ACC-21).
export interface AccessRule {
  action: string;
  subject: string;
  conditions?: Record<string, unknown> | null;
}

export interface MyDepartment {
  id: string;
  slug: string;
  name: string;
  kind: "normal" | "org_wide" | "unassigned";
  role: string;
}

export interface Me {
  super_admin: boolean;
  departments: MyDepartment[];
  rules: AccessRule[];
}

export type AppAbility = MongoAbility;

export function buildAbility(me: Me | null): AppAbility {
  return createMongoAbility(
    (me?.rules ?? []).map((r) => ({
      action: r.action,
      subject: r.subject,
      ...(r.conditions ? { conditions: r.conditions } : {}),
    })),
  );
}

export function document(departmentId: string, classification?: Classification) {
  return subject("Document", {
    department_id: departmentId,
    ...(classification ? { classification } : {}),
  });
}

// Super Admin pages (Drive, users) and the step view of an answer (backend require_admin, D-0101).
export function isSuperAdmin(me: Me | null): boolean {
  return me?.super_admin === true;
}

export function isDeptAdmin(me: Me | null): boolean {
  return me?.departments.some((d) => d.role === "dept_admin") === true;
}

// D-0195: the chat is for everyone with a role in a department, not only Org-wide reading.
export function canAsk(me: Me | null): boolean {
  return isSuperAdmin(me) || me?.departments.some((d) => d.kind === "normal") === true;
}

// D-0195: search shows raw passages, so it is for those who administer a department.
export function canSearch(me: Me | null): boolean {
  return isSuperAdmin(me) || isDeptAdmin(me);
}

// Backend FR-ACC-08: tagging needs `tag` on the classification in that department.
export function canTag(ability: AppAbility, departmentId: string, c: Classification): boolean {
  return ability.can("tag", document(departmentId, c));
}

export function canUploadAnywhere(me: Me | null, ability: AppAbility): boolean {
  if (!me) return false;
  return me.super_admin || me.departments.some((d) => canTag(ability, d.id, "public"));
}

// Backend can_tag: system departments are Super Admin only, Org-wide takes public only.
export function canTagDepartment(me: Me | null, ability: AppAbility, d: Department): boolean {
  if (d.kind !== "normal") return isSuperAdmin(me) && d.kind === "org_wide";
  return canTag(ability, d.id, "public");
}

// Classifications allowed in every chosen department, lowest first. Callers pass only
// departments that passed `canTagDepartment`, so Org-wide here is already Super Admin only.
export function allowedClassifications(
  me: Me | null,
  ability: AppAbility,
  chosen: Department[],
): Classification[] {
  return CLASSIFICATIONS.filter((c) =>
    chosen.every((d) => (d.kind === "org_wide" ? c === "public" : canTag(ability, d.id, c))),
  );
}

// Backend FR-ACC-19: Super Admin, or Dept Admin of every department of the document.
export function canManageDocument(me: Me | null, ability: AppAbility, departmentIds: string[]) {
  if (isSuperAdmin(me)) return true;
  return departmentIds.length > 0 && departmentIds.every((d) => ability.can("manage", document(d)));
}
