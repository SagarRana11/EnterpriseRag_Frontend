// Test helper: a fake backend for reviews. It must not import the pages.
import { fireEvent, screen } from "@testing-library/react";

import { session } from "@/components/documents/test-page";
import type {
  Correction,
  Detection,
  Part,
  ReviewDetail,
  ReviewRequest,
  ReviewSummary,
} from "@/lib/privacy/types";

export const R = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
export const ME = "u-me";
export const ADMIN = "u-admin";
const BASE = `/api/privacy/reviews/${R}`;

export const summary = (over: Partial<ReviewSummary> = {}): ReviewSummary => ({
  id: R,
  document_id: "d1",
  version_id: "v1",
  version: 1,
  title: "Staff list",
  department_ids: ["hr"],
  category_id: "c-hr",
  state: "uploader_review",
  revision: 1,
  owner_id: ME,
  owner_email: "me@example.com",
  viewed: false,
  detections: 2,
  uncertain: 0,
  open_requests: 0,
  waiting_since: new Date().toISOString(),
  overdue: false,
  created_at: new Date().toISOString(),
  can_edit: true,
  can_decide: false,
  can_approve: true,
  ...over,
});

export const request = (over: Partial<ReviewRequest> = {}): ReviewRequest => ({
  id: "q1",
  kind: "exception",
  state: "open",
  entity: "PHONE_NUMBER",
  label: "employee",
  action: "keep",
  reason: "The list is public",
  requested_by: ME,
  requested_at: new Date().toISOString(),
  decided_by: null,
  decided_at: null,
  decision_reason: null,
  self_decided: false,
  ...over,
});

export const correction = (over: Partial<Correction> = {}): Correction => ({
  id: "k1",
  kind: "wrong",
  entity: null,
  label: null,
  user_id: ME,
  pending: false,
  created_at: new Date().toISOString(),
  ...over,
});

export const TEXT = "\u{1F600} Employee Asha Rao, PAN ABCDE1234F.";
const at = (value: string) => [...TEXT.slice(0, TEXT.indexOf(value))].length;
export const detection = (over: Partial<Detection> = {}): Detection => ({
  id: 0,
  group: 0,
  unit: null,
  entity: "PERSON",
  start: at("Asha Rao"),
  end: at("Asha Rao") + 8,
  value: "Asha Rao",
  replacement: "PERSON_1-A7F3",
  label: "employee",
  confidence: 0.9,
  reason: "nearby words",
  action: "alias",
  level: "category",
  uncertain: false,
  wrong: false,
  marked: false,
  correction_id: null,
  ...over,
});
export const pan = (over: Partial<Detection> = {}) =>
  detection({
    id: 1,
    group: 1,
    entity: "IN_PAN",
    start: at("ABCDE1234F"),
    end: at("ABCDE1234F") + 10,
    value: "ABCDE1234F",
    replacement: "<IN_PAN>",
    action: "tag",
    level: "platform",
    ...over,
  });
export const part = (over: Partial<Part> = {}): Part => ({
  at: "e0",
  offset: 0,
  kind: "text",
  page: 1,
  section: [],
  text: TEXT,
  sanitized: "\u{1F600} Employee PERSON_1-A7F3, PAN <IN_PAN>.",
  detections: [detection(), pan()],
  ...over,
});

// The one review the fake backend holds. Tests change it as a request would.
export const world = {
  review: {} as ReviewDetail,
  parts: [] as Part[],
  elements: null as (() => Response) | null,
  // Answers of changes, by "METHOD /path"; the default is success.
  answer: {} as Record<string, () => Response>,
  sent: [] as [string, unknown][],
};

export function resetWorld() {
  world.review = {
    ...summary(),
    filename: "staff.pdf",
    requests: [],
    corrections: [],
    earlier_exceptions: [],
    types: [
      { entity: "IN_PAN", partial: true, locked: "partial" },
      { entity: "PERSON", partial: false, locked: null },
      { entity: "PHONE_NUMBER", partial: true, locked: null },
    ],
    people: { [ME]: "me@example.com", [ADMIN]: "boss@example.com" },
    error: null,
  };
  world.parts = [part()];
  world.elements = null;
  world.answer = {};
  world.sent = [];
  session.authFetch.mockImplementation((url, init) => Promise.resolve(answer(url, init)));
}

function answer(url: string, init?: RequestInit): Response {
  const [path, search] = url.split("?");
  const q = new URLSearchParams(search);
  const method = init?.method ?? "GET";
  const { review, parts } = world;
  if (method !== "GET") {
    const name = `${method} ${path.replace(BASE, "")}`;
    world.sent.push([name, init?.body ? JSON.parse(String(init.body)) : undefined]);
    return world.answer[name]?.() ?? Response.json({ revision: review.revision });
  }
  if (path === "/api/privacy/categories")
    return Response.json([
      { id: "c-gen", name: "General", enabled: true, general: true },
      { id: "c-hr", name: "HR files", enabled: true, general: false },
      { id: "c-old", name: "Old kind", enabled: false, general: false },
    ]);
  if (path === "/api/privacy/settings") return Response.json({ review_enabled: true });
  if (path === BASE) return Response.json(review);
  if (path === `${BASE}/elements`) {
    if (world.elements) return world.elements();
    const from = Number(q.get("offset"));
    const to = from + Number(q.get("limit"));
    return Response.json({
      revision: review.revision,
      parts: parts.slice(from, to),
      total: parts.length,
      next_offset: to < parts.length ? to : null,
    });
  }
  if (path === `${BASE}/groups`) {
    const groups = new Map<number, Detection[]>();
    for (const d of parts.flatMap((p) => p.detections))
      groups.set(d.group, [...(groups.get(d.group) ?? []), d]);
    const list = [...groups.values()]
      .map((all) => ({ ...all[0], count: all.length, first_at: "e0" }))
      .filter((g) => !q.get("entity") || g.entity === q.get("entity"))
      .filter((g) => !q.get("uncertain") || g.uncertain);
    return Response.json({
      revision: review.revision,
      groups: list,
      total: list.length,
      next_offset: null,
    });
  }
  return new Response(null, { status: 404 });
}

export const button = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }));

// Holds back the answers whose address has `what` in it, until the returned function is called.
export function hold(what: string): () => void {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  const answer = session.authFetch.getMockImplementation()!;
  session.authFetch.mockImplementation(async (url, init) => {
    if (url.includes(what)) await held;
    return answer(url, init);
  });
  return () => release();
}
