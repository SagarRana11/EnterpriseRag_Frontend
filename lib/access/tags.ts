// Backend access/schemas.py (spec 013): Department, Classification.
export type Classification = "public" | "internal" | "confidential";

export const CLASSIFICATIONS: Classification[] = ["public", "internal", "confidential"];

export interface Department {
  id: string;
  slug: string;
  name: string;
  kind: "normal" | "org_wide" | "unassigned";
  status: "provisioning" | "active" | "archived";
}

export interface AccessTags {
  departmentIds: string[];
  classification: Classification;
  // FR-WEBPII-04: only while the review step is on.
  categoryId?: string;
}

export const MAX_DEPARTMENTS = 20; // backend FR-ACC-08 (1..20)

export const EMPTY_TAGS: AccessTags = { departmentIds: [], classification: "internal" };

// Only active departments take new documents; Unassigned is a migration holding area.
export function taggable(departments: Department[]): Department[] {
  return departments.filter((d) => d.status === "active" && d.kind !== "unassigned");
}

export function tagsReady(tags: AccessTags): boolean {
  return tags.departmentIds.length > 0 && tags.departmentIds.length <= MAX_DEPARTMENTS;
}

// Backend RequestedDepartments (FR-ACC-05/12): named departments, "all" (Super Admin), or omitted.
export type DepartmentScope = string[] | "all";

// Request body field; an empty selection is omitted so the backend uses the caller's default scope.
export function scopeField(scope: DepartmentScope): { departments?: string[] | "all" } {
  if (scope === "all") return { departments: "all" };
  return scope.length ? { departments: scope } : {};
}

// Backend policy.csv (BR-ACC-01), in plain words.
export const READERS: Record<Classification, string> = {
  public: "Every member of these departments can read it.",
  internal: "Every member of these departments can read it.",
  confidential: "Only department admins and Super Admins can read it.",
};
