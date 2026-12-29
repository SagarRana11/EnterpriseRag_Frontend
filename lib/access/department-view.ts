import {
  allowedClassifications,
  type AppAbility,
  canTagDepartment,
  type Me,
  type MyDepartment,
} from "./ability";
import type { AccessTags, Department } from "./tags";

// Departments a person can look into, by name, with Org-wide last.
export function viewDepartments(me: Me | null): MyDepartment[] {
  return [...(me?.departments ?? [])].sort(
    (a, b) =>
      Number(a.kind !== "normal") - Number(b.kind !== "normal") || a.name.localeCompare(b.name),
  );
}

// "HR", "HR and Payments", "HR, Loans and Payments".
export function joinNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function departmentNames(me: Me | null, ids: string[]): string {
  const names = new Map((me?.departments ?? []).map((d) => [d.id, d.name]));
  const known = ids.flatMap((id) => names.get(id) ?? []);
  const hidden = ids.length - known.length;
  if (hidden) known.push(hidden === 1 ? "1 other department" : `${hidden} other departments`);
  return joinNames(known);
}

// Where a new file goes when it is added from inside a department; null when the caller may not
// add documents there.
export function tagsFor(me: Me | null, ability: AppAbility, d: MyDepartment): AccessTags | null {
  const department: Department = { ...d, status: "active" };
  if (!canTagDepartment(me, ability, department)) return null;
  const allowed = allowedClassifications(me, ability, [department]);
  return {
    departmentIds: [d.id],
    classification: allowed.includes("internal") ? "internal" : (allowed.at(-1) ?? "public"),
  };
}
