import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { navFor } from "@/components/nav";
import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

import { EvaluationPage } from "./evaluation-page";
import { POLL_MS } from "./runs";

const session = {
  authFetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
};
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

const FIN = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const OPS = "4f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const AT = "2026-12-23T10:00:00Z";

type Routes = Record<string, (init?: RequestInit) => Response>;
function backend(routes: Routes) {
  session.authFetch.mockImplementation((url, init) =>
    Promise.resolve(routes[`${init?.method ?? "GET"} ${url}`]?.(init) ?? Response.json([])),
  );
}
const calls = (key: string) =>
  session.authFetch.mock.calls.filter(([u, i]) => `${i?.method ?? "GET"} ${u}` === key);
const sent = (key: string) => JSON.parse(String(calls(key)[0]?.[1]?.body)) as unknown;
const ok =
  (data: unknown, status = 200) =>
  () =>
    Response.json(data, { status });

const SETS = [
  { id: "s1", name: "kyc", version: 1, items: 2, created_at: AT },
  { id: "s2", name: "kyc", version: 2, items: 3, created_at: AT },
];
const run = (id: string, status: string, extra = {}) => ({
  id,
  golden_set_id: "s2",
  golden_set: "kyc",
  golden_version: 2,
  label: `run ${id}`,
  status,
  error: null,
  summary: null,
  created_at: AT,
  finished_at: null,
  ...extra,
});
const REPORT = {
  summary: {
    items: 2,
    means: { faithfulness: 0.5, correctness: 0.75, citation_accuracy: 1, refusal: null },
    by_type: { fact: { items: 2, faithfulness: 0.5, correctness: 0.75 } },
    errors: 1,
    latency_ms: { p50: 1500, p95: 4000 },
  },
  failed_items: [{ id: "Q1", type: "fact", outcome: "answered", metrics: {} }],
  gate: {
    passed: true,
    reasons: [],
    deltas: null,
    gated_metrics: ["citation_accuracy", "refusal"],
    max_drop: 0.05,
  },
};
const RESULTS = [
  {
    item_key: "Q1",
    type: "fact",
    question: "How often is EDD reviewed?",
    outcome: "answered",
    answer: "Every 6 months",
    citations: [],
    metrics: {
      faithfulness: { value: null, reason: null, error: "TimeoutError" },
      correctness: { value: 0.2, reason: "wrong period", error: null },
      refusal: { value: null, reason: null, error: null },
    },
    latency_ms: 10,
  },
];
const draft = (extra = {}) => ({
  id: "d1",
  department_id: FIN,
  source: "feedback",
  source_ref: "m",
  type: "fact",
  question: "How often is EDD reviewed?",
  answer: "Every 6 months",
  evidence: [{ doc: "RC-POL-001", all: [], grade: 3, row: false }],
  status: "pending",
  golden_set_id: null,
  created_at: AT,
  ...extra,
});
const DEPTS = [
  { id: FIN, slug: "fin", name: "Finance", kind: "normal", status: "active" },
  { id: OPS, slug: "ops", name: "Ops", kind: "normal", status: "active" },
];
const DRAFT_ROUTES: Routes = {
  "GET /api/eval/drafts?status=pending": ok([draft()]),
  "GET /api/eval/drafts/golden-sets": ok(["kyc"]),
  "GET /api/departments": ok(DEPTS),
};
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

beforeEach(() => {
  access.value = accessValue(superAdminMe());
  session.authFetch.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("AC-WEBEVAL-02 who sees what", () => {
  it("a Super Admin gets every section", () => {
    backend({});
    render(<EvaluationPage />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Runs",
      "Question sets",
      "Poor answers",
      "Draft questions",
    ]);
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "Draft questions" })).toHaveFocus();
  });

  it("a Dept Admin reviews drafts of their departments and never calls /admin/eval", async () => {
    access.value = accessValue(memberMe({ [FIN]: "dept_admin", [OPS]: "viewer" }));
    backend(DRAFT_ROUTES);
    render(<EvaluationPage />);
    expect(await screen.findByRole("button", { name: /How often/ })).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
    const from = screen.getByLabelText("From the documents of");
    await waitFor(() => expect(within(from).getAllByRole("option")).toHaveLength(1));
    expect(session.authFetch.mock.calls.some(([u]) => u.includes("/admin/"))).toBe(false);
  });

  it("others see neither the page nor its link", () => {
    const viewer = accessValue(memberMe({ [FIN]: "viewer" }));
    access.value = viewer;
    render(<EvaluationPage />);
    expect(screen.getByText(/Only Super Admins and Dept Admins/)).toBeTruthy();
    expect(session.authFetch).not.toHaveBeenCalled();
    const keys = (v: typeof viewer) => navFor(v.me, v.ability).map((n) => n.key);
    expect(keys(viewer)).not.toContain("evaluation");
    expect(keys(accessValue(memberMe({ [FIN]: "dept_admin" })))).toContain("evaluation");
  });
});

describe("AC-WEBEVAL-03 question sets", () => {
  const choose = () => {
    fireEvent.change(screen.getByLabelText("Set name"), { target: { value: "kyc" } });
    fireEvent.change(screen.getByLabelText(/JSONL file/), {
      target: { files: [new File(["{}"], "q.jsonl")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import questions" }));
  };

  it("shows the backend's line error", async () => {
    backend({
      "GET /api/admin/eval/golden-sets": ok(SETS),
      "POST /api/admin/eval/golden-sets": ok({ detail: "line 2: duplicate id Q1" }, 422),
    });
    render(<EvaluationPage />);
    openTab("Question sets");
    choose();
    expect(await screen.findByRole("alert")).toHaveTextContent("line 2: duplicate id Q1");
  });

  it("imports under a name and shows the new version", async () => {
    let sets = SETS;
    backend({
      "GET /api/admin/eval/golden-sets": () => Response.json(sets),
      "POST /api/admin/eval/golden-sets": () => {
        const made = { id: "s3", name: "kyc", version: 3, items: 1, created_at: AT };
        sets = [...SETS, made];
        return Response.json(made, { status: 201 });
      },
    });
    render(<EvaluationPage />);
    openTab("Question sets");
    choose();
    expect(await screen.findByText("kyc version 3 imported with 1 question.")).toBeTruthy();
    expect(await screen.findByText(/^Version 3, 1 question,/)).toBeTruthy();
    const body = calls("POST /api/admin/eval/golden-sets")[0][1]?.body as FormData;
    expect(body.get("name")).toBe("kyc");
    expect((body.get("file") as File).name).toBe("q.jsonl");
  });
});

describe("AC-WEBEVAL-04/05 runs", () => {
  it("starts the newest version for all departments and follows it to its report", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let runs: unknown[] = [];
    backend({
      "GET /api/admin/eval/golden-sets": ok(SETS),
      "GET /api/admin/eval/runs": () => Response.json(runs),
      "POST /api/admin/eval/runs": () => {
        runs = [run("a", "pending")];
        return Response.json(runs[0], { status: 202 });
      },
      "GET /api/admin/eval/runs/a/report": ok(REPORT),
      "GET /api/admin/eval/runs/a/results": ok(RESULTS),
    });
    render(<EvaluationPage />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Start run" })).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Label (optional)"), { target: { value: " new " } });
    fireEvent.click(screen.getByLabelText("All"));
    fireEvent.click(screen.getByRole("button", { name: "Start run" }));
    expect(await screen.findByText("Waiting")).toBeTruthy();
    expect(sent("POST /api/admin/eval/runs")).toEqual({
      golden_set: "kyc",
      version: 2,
      label: "new",
      departments: "all",
    });
    expect(calls("GET /api/admin/eval/runs/a/report")).toHaveLength(0);

    runs = [run("a", "running")];
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
    expect(await screen.findByText("Running")).toBeTruthy();
    expect(screen.queryByText("Pass")).toBeNull();

    runs = [run("a", "done", { summary: REPORT.summary })];
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
    expect(await screen.findByText("Pass")).toBeTruthy();
    const before = calls("GET /api/admin/eval/runs").length;
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 3));
    expect(calls("GET /api/admin/eval/runs")).toHaveLength(before);
  });

  it("a failed run shows its error and no verdict", async () => {
    backend({ "GET /api/admin/eval/runs": ok([run("a", "failed", { error: "RuntimeError" })]) });
    render(<EvaluationPage />);
    expect(await screen.findByText(/stopped before it finished \(RuntimeError\)/)).toBeTruthy();
    expect(screen.queryByText("Pass")).toBeNull();
    expect(calls("GET /api/admin/eval/runs/a/report")).toHaveLength(0);
  });

  it("compares with an earlier run: changes, reasons and FR-WEBEVAL-07 wording", async () => {
    backend({
      "GET /api/admin/eval/runs": ok([run("a", "done"), run("b", "done"), run("c", "failed")]),
      "GET /api/admin/eval/runs/a/report": ok(REPORT),
      "GET /api/admin/eval/runs/a/report?baseline=b": ok({
        ...REPORT,
        gate: {
          ...REPORT.gate,
          passed: false,
          reasons: ["citation_accuracy dropped 0.080 (> 0.05)"],
          deltas: { faithfulness: 0.1, correctness: 0, citation_accuracy: -0.08, refusal: null },
        },
      }),
      "GET /api/admin/eval/runs/a/results": ok(RESULTS),
    });
    render(<EvaluationPage />);
    expect(await screen.findByText("Pass")).toBeTruthy();
    const scores = screen.getByRole("region", { name: "Scores" });
    expect(within(scores).getByRole("row", { name: /Refusal/ })).toHaveTextContent(
      "Not applicable",
    );
    const compare = screen.getByLabelText("Compare with");
    expect(within(compare).getAllByRole("option")).toHaveLength(2);
    fireEvent.change(compare, { target: { value: "b" } });
    expect(await screen.findByText("Fail")).toBeTruthy();
    expect(screen.getByText("Citation accuracy dropped 0.080 (> 0.05)")).toBeTruthy();
    expect(screen.getByRole("cell", { name: "-0.080" })).toBeTruthy();

    const problem = (await screen.findByText("How often is EDD reviewed?")).closest("li")!;
    expect(problem).toHaveTextContent("ErrorTimeoutError");
    expect(problem).toHaveTextContent("0.200wrong period");
    expect(problem).toHaveTextContent("RefusalNot applicable");
  });
});

describe("FR-WEBEVAL-09 poor answers", () => {
  it("reads an answer only when opened, and promotes it once", async () => {
    let promoted = false;
    const item = () => ({
      message_id: "m1",
      conversation_id: "c1",
      rating: "down",
      updated_at: AT,
      promoted,
    });
    backend({
      "GET /api/admin/eval/feedback": () => Response.json([item()]),
      "GET /api/admin/eval/feedback/m1": () =>
        Response.json({ ...item(), question: "How often?", answer: "Every 6 months" }),
      "POST /api/admin/eval/feedback/m1/promote": () => {
        promoted = true;
        return Response.json(draft(), { status: 201 });
      },
    });
    render(<EvaluationPage />);
    openTab("Poor answers");
    const show = await screen.findByRole("button", { name: "Show answer" });
    expect(calls("GET /api/admin/eval/feedback/m1")).toHaveLength(0); // each read is audited
    fireEvent.click(show);
    expect(await screen.findByText("Every 6 months")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Make a test question" }));
    expect(await screen.findByText("Test question made")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Make a test question" })).toBeNull();
    expect(calls("GET /api/admin/eval/feedback/m1")).toHaveLength(1);
  });
});

describe("AC-WEBEVAL-06 draft review", () => {
  const DECIDE = "POST /api/eval/drafts/d1/decision";
  const open = async (routes: Routes = {}) => {
    backend({ ...DRAFT_ROUTES, ...routes });
    render(<EvaluationPage />);
    openTab("Draft questions");
    fireEvent.click(await screen.findByRole("button", { name: /How often/ }));
    await screen.findByRole("option", { name: "kyc" });
  };
  const approve = () => fireEvent.click(screen.getByRole("button", { name: "Approve question" }));
  const pick = (name: string) => {
    const select = screen.getByLabelText("Add to question set");
    const option = within(select).getByRole<HTMLOptionElement>("option", { name });
    fireEvent.change(select, { target: { value: option.value } });
  };

  it("approves with the edits into the chosen set", async () => {
    await open({ [DECIDE]: ok(draft({ status: "approved" })) });
    expect(screen.getByText(/Add a phrase/)).toBeTruthy(); // FR-WEBEVAL-12
    approve();
    expect(screen.getByRole("alert")).toHaveTextContent("Choose the question set");
    expect(calls(DECIDE)).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Expected answer"), { target: { value: "Yearly" } });
    fireEvent.change(screen.getByLabelText(/Phrases/), { target: { value: "12 months" } });
    pick("kyc");
    approve();
    expect(await screen.findByText("Question added to kyc.")).toBeTruthy();
    expect(sent(DECIDE)).toEqual({
      action: "approve",
      golden_set: "kyc",
      edit: {
        type: "fact",
        question: "How often is EDD reviewed?",
        answer: "Yearly",
        evidence: [{ doc: "RC-POL-001", all: ["12 months"], grade: 3, row: false }],
      },
    });
  });

  it("makes a new set only on purpose", async () => {
    await open({ [DECIDE]: ok(draft({ status: "approved" })) });
    pick("New set…");
    const name = screen.getByLabelText("New set name");
    fireEvent.change(name, { target: { value: " kyc " } });
    approve();
    expect(screen.getByRole("alert")).toHaveTextContent("kyc already exists");
    fireEvent.change(name, { target: { value: "aml" } });
    approve();
    expect(await screen.findByText("Question added to aml.")).toBeTruthy();
  });

  it("asks before rejecting and sends no edits", async () => {
    await open({ [DECIDE]: ok(draft({ status: "rejected" })) });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(calls(DECIDE)).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Reject question" }));
    expect(await screen.findByText("Question rejected.")).toBeTruthy();
    expect(sent(DECIDE)).toEqual({ action: "reject" });
  });

  it("shows a refused decision on the draft and keeps the edits", async () => {
    await open({ [DECIDE]: ok({ detail: "draft already approved" }, 422) });
    fireEvent.change(screen.getByLabelText("Expected answer"), { target: { value: "Yearly" } });
    pick("kyc");
    approve();
    expect(await screen.findByRole("alert")).toHaveTextContent("draft already approved");
    expect(screen.getByLabelText("Expected answer")).toHaveValue("Yearly");
  });

  it("FR-WEBEVAL-13 drafts questions for a department", async () => {
    await open({ "POST /api/eval/drafts/generate": ok({ status: "queued" }, 202) });
    fireEvent.change(screen.getByLabelText("From the documents of"), { target: { value: OPS } });
    fireEvent.change(screen.getByLabelText("Table"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Draft questions" }));
    expect(await screen.findByText(/Drafting from Ops/)).toBeTruthy();
    expect(sent("POST /api/eval/drafts/generate")).toEqual({
      department_id: OPS,
      per_type: { fact: 2, paraphrase: 2, table: 0, unanswerable: 1 },
    });
  });
});
