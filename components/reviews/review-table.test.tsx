import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  access,
  backend,
  bodyOf,
  calls,
  reset,
  row,
  session,
} from "@/components/documents/test-page";
import { accessValue, memberMe } from "@/lib/access/test-access";
import type { ReviewSummary } from "@/lib/privacy/types";

import { ReviewsPage } from "./reviews-page";
import { button, summary } from "./test-review";

vi.mock("next/navigation", async () => ({
  useSearchParams: (await import("@/components/documents/test-page")).useSearchParams,
}));
vi.mock("@/components/auth/session-provider", async () => {
  const { session } = await import("@/components/documents/test-page");
  return { useSession: () => ({ authFetch: session.authFetch, user: { id: "u-me" } }) };
});
vi.mock("@/components/access/access-provider", async () => {
  const { access } = await import("@/components/documents/test-page");
  return { useAccess: () => access.value };
});

const LIST = "GET /api/privacy/reviews";
const BULK = "POST /api/privacy/reviews/bulk-approve";
const A = summary({ id: "a", title: "A.pdf", viewed: true, revision: 4 });
const B = summary({ id: "b", title: "B.pdf", detections: 12, uncertain: 3 });
const C = summary({
  id: "c",
  title: "C.pdf",
  owner_id: "u-x",
  owner_email: "asha@example.com",
  state: "admin_decision",
  open_requests: 2,
  overdue: true,
  can_decide: true,
  can_approve: false,
});
let list: ReviewSummary[];
let on: boolean;
let result: () => Response;

beforeEach(() => {
  reset();
  access.value = accessValue(memberMe({ hr: "dept_admin" }));
  list = [A, B, C];
  on = true;
  result = () => Response.json([]);
  backend({
    [LIST]: () => Response.json(list),
    [BULK]: () => result(),
    "GET /api/privacy/settings": () => Response.json({ review_enabled: on }),
    "GET /api/privacy/categories": () =>
      Response.json([{ id: "c-hr", name: "HR files", enabled: true, general: false }]),
  });
});
afterEach(() => vi.restoreAllMocks());
const show = () => render(<ReviewsPage pollMs={20} />);

describe("waiting reviews (FR-WEBPII-12)", () => {
  it("shows where each one stands", async () => {
    show();
    const c = await row("C.pdf");
    await waitFor(() => expect(c).toHaveTextContent("hr, HR files, asha@example.com"));
    expect(c).toHaveTextContent(/Waiting for an admin.*Overdue.*2 open requests/);
    expect(await row("B.pdf")).toHaveTextContent(/Waiting for approval.*12.*3 uncertain/);
  });

  it.each([
    [/^Mine/, ["A.pdf", "B.pdf"]],
    [/^Needs my decision/, ["C.pdf"]],
    [/^Ready to approve/, ["A.pdf", "B.pdf"]],
    [/^Overdue/, ["C.pdf"]],
  ])("filter %s", async (name, titles) => {
    show();
    await row("A.pdf");
    await button(name);
    const names = screen.getAllByRole("row").slice(1);
    expect(names.map((r) => r.getAttribute("aria-label"))).toEqual(titles);
  });

  it("says so when the review step is off", async () => {
    list = [];
    on = false;
    show();
    expect(await screen.findByText(/review step is switched off/)).toBeInTheDocument();
  });

  it("asks again while one is being checked, and stops then", async () => {
    list = [summary({ id: "a", title: "A.pdf", state: "evaluating", can_approve: false })];
    show();
    expect(await row("A.pdf")).toHaveTextContent("Checking personal data…");
    list = [A];
    await waitFor(async () => expect(await row("A.pdf")).toHaveTextContent("Waiting for approval"));
    const before = calls().length;
    await new Promise((r) => setTimeout(r, 80));
    expect(calls()).toHaveLength(before);
  });

  it("shows the new state also when answers take longer than the pause", async () => {
    list = [summary({ id: "a", title: "A.pdf", state: "evaluating", can_approve: false })];
    show();
    await row("A.pdf");
    list = [A];
    const answer = session.authFetch.getMockImplementation()!;
    session.authFetch.mockImplementation(async (url, init) => {
      await new Promise((r) => setTimeout(r, 60));
      return answer(url, init);
    });
    await waitFor(async () => expect(await row("A.pdf")).toHaveTextContent("Waiting for approval"));
  });

  it("is not for people who only read", async () => {
    access.value = accessValue(memberMe({ hr: "viewer" }));
    show();
    expect(screen.getByText(/Only people who may add documents/)).toBeInTheDocument();
    expect(calls()).toEqual([]);
  });
});

describe("approving several (FR-WEBPII-13)", () => {
  it("D-0226: says how many were never opened, and sends the revisions shown", async () => {
    show();
    await row("A.pdf");
    fireEvent.click(screen.getByLabelText("Choose all that are ready to approve"));
    expect(screen.queryByLabelText("Choose C.pdf")).toBeNull();
    await button("Approve 2 documents");
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("note")).toHaveTextContent(
      "You never opened 1 of these 2.B.pdf (12 found)",
    );
    result = () => {
      list = [C];
      return Response.json([
        { review_id: "a", result: "approved" },
        { review_id: "b", result: "approved" },
      ]);
    };
    fireEvent.click(dialog.getByRole("button", { name: "Approve 2 documents" }));
    expect(await screen.findByText(/^2 documents approved/)).toBeInTheDocument();
    expect(JSON.parse(String(bodyOf(BULK)))).toEqual({
      items: [
        { review_id: "a", revision: 4 },
        { review_id: "b", revision: 1 },
      ],
    });
  });

  it("does not warn about reviews that were opened", async () => {
    show();
    await row("A.pdf");
    fireEvent.click(screen.getByLabelText("Choose A.pdf"));
    await button("Approve 1 document");
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("AC-WEBPII-08: names the one that failed, says why, and keeps it chosen", async () => {
    show();
    await row("A.pdf");
    fireEvent.click(screen.getByLabelText("Choose A.pdf"));
    fireEvent.click(screen.getByLabelText("Choose B.pdf"));
    await button("Approve 2 documents");
    result = () => {
      list = [{ ...B, revision: 2 }, C];
      return Response.json([
        { review_id: "a", result: "approved" },
        { review_id: "b", result: "conflict", detail: "the review is at revision 2 now" },
      ]);
    };
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Approve 2 documents" }));
    expect(await screen.findByText("1 document approved. Not approved: B.pdf.")).toBeVisible();
    expect(await row("B.pdf")).toHaveTextContent(/it changed or a request is open/);
    await waitFor(() => expect(screen.queryByRole("row", { name: "A.pdf" })).toBeNull());
    expect(screen.getByLabelText("Choose B.pdf")).toBeChecked();
    expect(calls().filter((c) => c === BULK)).toHaveLength(1);
  });

  it("approves the revisions that were on the page when the question came", async () => {
    const other = summary({ id: "x", title: "X.pdf", state: "evaluating", can_approve: false });
    list = [A, other];
    show();
    await row("A.pdf");
    fireEvent.click(screen.getByLabelText("Choose A.pdf"));
    await button("Approve 1 document");
    list = [
      { ...A, revision: 9 },
      { ...other, state: "uploader_review" },
    ];
    await waitFor(async () => expect(await row("X.pdf")).toHaveTextContent("Waiting for approval"));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Approve 1 document" }));
    await waitFor(() => expect(calls()).toContain(BULK));
    expect(JSON.parse(String(bodyOf(BULK)))).toEqual({ items: [{ review_id: "a", revision: 4 }] });
  });

  it("takes at most 100 at once", async () => {
    list = Array.from({ length: 120 }, (_, i) => summary({ id: `r${i}`, title: `${i}.pdf` }));
    show();
    await row("0.pdf");
    fireEvent.click(screen.getByLabelText("Choose all that are ready to approve"));
    expect(screen.getByRole("button", { name: "Approve 100 documents" })).toBeEnabled();
    fireEvent.click(screen.getByLabelText("Choose 110.pdf"));
    expect(screen.getByRole("button", { name: "Approve 101 documents" })).toBeDisabled();
  });
});
