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

// Backend: Org-wide holds public documents only.
export function tagsProblem(tags: AccessTags, departments: Department[]): string | null {
  const orgWide = departments.find((d) => d.kind === "org_wide");
  if (orgWide && tags.departmentIds.includes(orgWide.id) && tags.classification !== "public") {
    return `${orgWide.name} only accepts public documents.`;
  }
  return null;
}
