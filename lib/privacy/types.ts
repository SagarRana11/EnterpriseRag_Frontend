// Backend privacy/schemas.py (spec 023).
export const ACTIONS = ["keep", "partial", "alias", "tag"] as const; // from open to strict
export type Action = (typeof ACTIONS)[number];

export const LABELS = [
  "employee",
  "customer",
  "business_contact",
  "public_figure",
  "sample_data",
  "unknown",
] as const;
export type Label = (typeof LABELS)[number];

export const LEVELS = ["platform", "organisation", "category"] as const;
export type PolicyLevel = (typeof LEVELS)[number];
export type Level = PolicyLevel | "exception" | "mark";

export type ReviewState =
  "evaluating" | "admin_decision" | "uploader_review" | "releasing" | "released" | "rejected";

export interface Category {
  id: string;
  name: string;
  enabled: boolean;
  general: boolean;
}

export interface EntityInfo {
  entity: string;
  partial: boolean;
  locked: Action | null;
}

export interface ReviewSummary {
  id: string;
  document_id: string;
  version_id: string;
  version: number;
  title: string;
  department_ids: string[];
  category_id: string;
  state: ReviewState;
  revision: number;
  owner_id: string;
  owner_email: string | null;
  // The caller opened its text at least once.
  viewed: boolean;
  detections: number;
  uncertain: number;
  open_requests: number;
  waiting_since: string | null;
  overdue: boolean;
  created_at: string;
  can_edit: boolean;
  can_decide: boolean;
  can_approve: boolean;
}

export interface ReviewRequest {
  id: string;
  kind: "exception" | "manual_review" | "locked_correction" | "uncertain";
  state: "open" | "accepted" | "denied" | "withdrawn";
  entity: string | null;
  label: Label | null;
  action: Action | null;
  reason: string | null;
  requested_by: string | null;
  requested_at: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  self_decided: boolean;
}

export interface Correction {
  id: string;
  kind: "wrong" | "label" | "mark";
  entity: string | null;
  label: Label | null;
  user_id: string;
  pending: boolean;
  created_at: string;
}

export interface EarlierException {
  entity: string;
  label: Label | null;
  action: Action;
  reason: string | null;
}

export interface ReviewDetail extends ReviewSummary {
  filename: string;
  requests: ReviewRequest[];
  corrections: Correction[];
  earlier_exceptions: EarlierException[];
  types: EntityInfo[];
  people: Record<string, string>;
  error: string | null;
}

// What a detection and a group have in common.
export interface Finding {
  group: number;
  unit: string | null;
  entity: string;
  value: string;
  replacement: string | null;
  label: Label;
  confidence: number;
  reason: string;
  action: Action;
  level: Level;
  uncertain: boolean;
  wrong: boolean;
  marked: boolean;
  correction_id: string | null;
}

// `start` and `end` count code points from the start of the part's text.
export interface Detection extends Finding {
  id: number;
  start: number;
  end: number;
}

export interface Group extends Finding {
  count: number;
  first_at: string;
}

export interface Part {
  at: string;
  offset: number;
  kind: string;
  page: number | null;
  section: string[];
  text: string;
  sanitized: string;
  detections: Detection[];
}

export interface PartsPage {
  revision: number;
  parts: Part[];
  total: number;
  next_offset: number | null;
}

export interface GroupsPage {
  revision: number;
  groups: Group[];
  total: number;
  next_offset: number | null;
}

export interface BulkResult {
  review_id: string;
  result: "approved" | "conflict" | "forbidden" | "not_found";
  detail: string | null;
}

export interface Rule {
  entity: string;
  label: Label | null; // null: any label
  action: Action;
}

export interface Policy {
  level: PolicyLevel;
  category_id: string | null;
  version: number;
  rules: Rule[];
  locks: Record<string, Action>;
  created_by: string | null;
  created_at: string | null;
}

export interface PolicyView {
  policy: Policy;
  entities: EntityInfo[];
  cloud_providers: string[];
}

export interface Overview {
  by_type: { entity: string; count: number; wrong: number }[];
  by_category: Record<string, number>;
  by_department: Record<string, number>;
  detections: number;
  wrong_share: number;
  missed_marks: number;
  waiting: number;
  overdue: number;
  outdated: number;
}

export interface AuditEntry {
  id: string;
  at: string;
  user_id: string | null;
  kind: string;
  review_id: string | null;
  document_id: string | null;
  refs: Record<string, unknown>;
}

export interface AuditPage {
  entries: AuditEntry[];
  next_cursor: string | null;
}

export interface OutdatedDocument {
  document_id: string;
  title: string;
  category_id: string;
  department_ids: string[];
  reason: "never_reviewed" | "policy_changed";
  changed_types: string[];
}

export interface ReEvaluateResult {
  document_id: string;
  result: "started" | "already_waiting" | "not_found";
}
