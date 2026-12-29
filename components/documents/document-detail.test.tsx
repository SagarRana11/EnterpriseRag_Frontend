import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

import { DocumentsPage } from "./documents-page";
import {
  access,
  asSuper,
  backend,
  calls,
  checks,
  dept,
  doc,
  go,
  reset,
  session,
  VER,
} from "./test-page";

vi.mock("next/navigation", async () => ({
  useSearchParams: (await import("./test-page")).useSearchParams,
}));
vi.mock("@/components/auth/session-provider", async () => {
  const { session } = await import("./test-page");
  return { useSession: () => session };
});
vi.mock("@/components/access/access-provider", async () => {
  const { access } = await import("./test-page");
  return { useAccess: () => access.value };
});

const BASE = `/api/documents/d1/versions/${VER}`;
const PARSED = `GET ${BASE}/parsed`;
const ORIGINAL = `GET ${BASE}/original`;
type Version = Record<string, unknown>;
let version: Version;
let over: object;
let list: () => Response | Promise<Response>;
let action: (url: string, init: RequestInit) => Response;
const current = () => Response.json([doc("d1", "memo.pdf", over, version)]);

const suspicious: Version = {
  injection_risk: "suspicious",
  injection_reason: "Tells the reader to ignore rules",
  quarantine_reason: null,
};
// Backend spec 021: the new fields are present.
const reviewable: Version = {
  ...suspicious,
  injection_incomplete: false,
  injection_reviewed_at: null,
};
const injection = (result: string, detail: string) => [
  { name: "malware", result: "passed", detail: null },
  { name: "prompt_injection", result, detail },
];

const show = (timing = {}) => render(<DocumentsPage {...timing} />);

beforeEach(() => {
  reset();
  access.value = accessValue(memberMe({ hr: "dept_admin" }));
  version = {};
  over = {};
  list = current;
  action = () => Response.json({});
  session.authFetch.mockImplementation((url, init) => {
    if (init?.method === "POST") return Promise.resolve(action(url, init));
    if (url === "/api/documents") return Promise.resolve(list());
    if (url.endsWith("/parsed"))
      return Promise.resolve(
        Response.json({
          schema_version: 1,
          page_count: 2,
          elements: [{ kind: "text", text: "Email: <EMAIL_ADDRESS>", page: 1, section: ["Pay"] }],
        }),
      );
    return Promise.resolve(new Response(null, { status: 404 }));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const open = async (timing = {}) => {
  go("open=d1");
  show(timing);
  await screen.findByRole("article", { name: "memo.pdf" });
};
const click = (name: string | RegExp) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));

describe("an open document (FR-WEBDOCS-05, 07)", () => {
  it("replaces the list, folds the departments and goes back", async () => {
    asSuper(dept("hr", "HR"), dept("pay", "Payments"));
    show();
    await screen.findByRole("row", { name: "memo.pdf" });
    expect(screen.queryByRole("button", { name: "Show department names" })).toBeNull();
    await click("Open memo.pdf");
    expect(window.history.pushState).toHaveBeenCalledWith(null, "", "/documents?open=d1");
    expect(screen.getByRole("heading", { name: "memo.pdf" })).toHaveFocus();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("button", { name: "HR 1 document" })).toHaveAttribute("title", "HR");
    await click("Show department names");
    expect(screen.getByRole("button", { name: "HR 1 document" })).not.toHaveAttribute("title");
    await click("All documents");
    expect(await screen.findByRole("row", { name: "memo.pdf" })).toBeInTheDocument();
  });

  it("choosing a department closes it and shows that list", async () => {
    asSuper(dept("hr", "HR"), dept("pay", "Payments"));
    await open();
    await click("Payments 0 documents");
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.getByRole("heading", { name: /^Payments/ })).toBeInTheDocument();
  });

  it("says when the document is gone, with a way back", async () => {
    go("open=other");
    show();
    expect(await screen.findByText(/This document is gone/)).toBeInTheDocument();
    await click("Back to All documents");
    expect(await screen.findByRole("row", { name: "memo.pdf" })).toBeInTheDocument();
  });
});

describe("while it is processed (FR-WEBDOCS-06)", () => {
  const names = ["malware", "parsing", "prompt_injection", "pii"];
  const at = (done: number): Version => ({
    status: "processing",
    checks: names.map((name, i) => ({
      name,
      result: i < done ? "passed" : i === done ? "running" : "pending",
      detail: null,
    })),
  });

  it("AC-WEBDOCS-06: checks update by themselves; the original waits for the malware scan", async () => {
    version = at(0);
    await open({ pollMs: 20 });
    expect(screen.getByText("Scanning for malware…")).toBeInTheDocument();
    expect(screen.getByText("Malware scan")).toBeInTheDocument();
    expect(screen.getByText(/original shows once the malware scan has passed/)).toBeInTheDocument();
    expect(calls()).not.toContain(ORIGINAL);

    version = at(2);
    expect(await screen.findByText("2 of 4 done")).toBeInTheDocument();
    expect(calls()).toContain(ORIGINAL);
    // Parsing is over, but its output is stored only when every step is.
    expect(calls()).not.toContain(PARSED);
    expect(screen.getByText("Parsed content shows once every check is over.")).toBeInTheDocument();

    version = {};
    expect(await screen.findByText("Email: <EMAIL_ADDRESS>")).toBeInTheDocument();
    expect(screen.getByText("Indexed, 7 chunks")).toBeInTheDocument();
  });

  it("never asks for the original of a file with malware", async () => {
    version = {
      status: "failed",
      checks: [
        { name: "malware", result: "issue_found", detail: "Malware detected" },
        ...checks("not_run", ["parsing", "prompt_injection", "pii"]),
      ],
    };
    await open();
    expect(screen.getByText("Malware detected")).toBeInTheDocument();
    expect(screen.getByText("This version has no parsed content.")).toBeInTheDocument();
    expect(calls()).not.toContain(ORIGINAL);
    expect(calls()).not.toContain(PARSED);
  });

  it("FR-WEBUPLOAD-07: shows parsed elements and raw JSON", async () => {
    await open();
    expect(await screen.findByText("2 pages, 1 element")).toBeInTheDocument();
    await click("Show raw JSON");
    expect(screen.getByText(/"schema_version": 1/)).toBeInTheDocument();
  });

  it("says when parsed content cannot be loaded", async () => {
    backend({ "GET /api/documents": current });
    await open();
    expect(await screen.findByText("Parsed output unavailable.")).toBeInTheDocument();
  });
});

describe("document risk (specs 011, 014)", () => {
  it("AC-WEBRISK-02: shows a suspicious version with its reason", async () => {
    version = suspicious;
    await open();
    expect(screen.getByText("Suspicious")).toBeInTheDocument();
    expect(screen.getByText("Tells the reader to ignore rules")).toBeInTheDocument();
  });

  it.each([
    ["benign", { injection_risk: "benign" }],
    ["unrated", { injection_risk: null }],
    ["already approved", { quarantine_reason: "Quarantined by an Admin" }],
  ])("AC-WEBRISK-02: a version that is %s shows nothing", async (_, v) => {
    version = { ...suspicious, ...v };
    await open();
    expect(screen.queryByText("Suspicious")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove from search memo.pdf" })).toBeNull();
  });

  it("AC-WEBRISK-03: a manager quarantines after confirming, then approves", async () => {
    version = suspicious;
    const sent: [string, unknown][] = [];
    action = (url, init) => {
      sent.push([url, init.body]);
      const reason = { ...suspicious, quarantine_reason: "Quarantined by an Admin" };
      version = url.endsWith("/quarantine") ? { ...reason, status: "quarantined" } : reason;
      return Response.json({});
    };
    await open();
    await click("Remove from search memo.pdf");
    expect(sent).toEqual([]);
    await click("Remove from search");
    expect(screen.getByText("Quarantined")).toBeInTheDocument();
    expect(screen.getByText("Tells the reader to ignore rules")).toBeInTheDocument();
    expect(screen.getByText("Quarantined by an Admin")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject memo.pdf" })).toBeInTheDocument();
    await click("Approve memo.pdf");
    await click("Approve");
    expect(screen.queryByText("Quarantined")).toBeNull();
    expect(sent).toEqual([
      [`${BASE}/quarantine`, undefined],
      [`${BASE}/quarantine-decision`, '{"decision":"approve"}'],
    ]);
  });

  it("AC-WEBRISK-04: a contributor sees the risk, no actions, and never asks for the original", async () => {
    access.value = accessValue(memberMe({ hr: "contributor" }));
    version = reviewable;
    await open();
    await screen.findByText("Email: <EMAIL_ADDRESS>");
    expect(screen.getByText("Suspicious")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mark as safe|Remove from search/ })).toBeNull();
    expect(screen.queryByLabelText("Original document")).toBeNull();
    expect(calls()).not.toContain(ORIGINAL);
  });

  it("AC-WEBRISK-05: a 409 says that the state changed and shows it", async () => {
    version = suspicious;
    action = () => {
      version = { ...suspicious, status: "rejected" };
      return Response.json({ detail: "no" }, { status: 409 });
    };
    await open();
    await click("Remove from search memo.pdf");
    await click("Remove from search");
    expect(screen.getByText(/Someone changed this document/)).toBeInTheDocument();
    expect(screen.getByText("Rejected")).toBeInTheDocument();
    expect(screen.queryByText("Suspicious")).toBeNull();
  });

  it.each([200, 409])(
    "AC-WEBRISK-05: after a %i, a failed reload never shows the old state as current",
    async (status) => {
      version = suspicious;
      action = () => {
        list = () => new Response(null, { status: 502 });
        return Response.json({}, { status });
      };
      await open();
      await click("Remove from search memo.pdf");
      await click("Remove from search");
      expect(screen.getByText(/Could not load the current state/)).toBeInTheDocument();
      expect(screen.queryByText(/This is its current state/)).toBeNull();
      expect(screen.queryByText("Suspicious")).toBeNull();
    },
  );

  it("FR-WEBRISK-05: a late reply is ignored, and a later poll clears the warning", async () => {
    vi.useFakeTimers();
    over = { index_status: "pending" };
    version = suspicious;
    go("open=d1");
    show({ indexPollMs: 1000 });
    await act(() => vi.advanceTimersByTimeAsync(10));
    const replies: ((r: Response) => void)[] = [];
    list = () => new Promise((resolve) => replies.push(resolve));
    await act(() => vi.advanceTimersByTimeAsync(1100));
    await click("Remove from search memo.pdf");
    await click("Remove from search");
    expect(replies).toHaveLength(2); // the poll under way, then the reload
    await act(async () => replies[1](new Response(null, { status: 502 })));
    await act(async () => replies[0](current()));
    expect(screen.getByText(/Could not load the current state/)).toBeInTheDocument();
    expect(screen.queryByText("Suspicious")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1100));
    expect(replies).toHaveLength(3); // one poll, not one per reply
    version = { ...suspicious, status: "quarantined", quarantine_reason: "By an Admin" };
    await act(async () => replies[2](current()));
    expect(screen.queryByText(/Could not load the current state/)).toBeNull();
    expect(screen.getByText("Quarantined")).toBeInTheDocument();
  });

  it("BR-WEBRISK-01: a 403 is explained and changes nothing", async () => {
    version = suspicious;
    action = () => new Response(null, { status: 403 });
    await open();
    await click("Remove from search memo.pdf");
    await click("Remove from search");
    expect(screen.getByRole("alert")).toHaveTextContent("You are not allowed to do that.");
  });

  it("AC-WEBRRV-01, AC-WEBRRV-02: marking safe removes the row and passes the check", async () => {
    version = { ...reviewable, checks: injection("issue_found", "Suspicious: x") };
    const sent: string[] = [];
    action = (url) => {
      sent.push(url);
      version = {
        ...reviewable,
        injection_reviewed_at: "2026-12-27T13:00:00Z",
        checks: injection("passed", "Marked safe by a manager"),
      };
      return Response.json({});
    };
    await open();
    await click("Mark as safe memo.pdf");
    expect(screen.getByRole("dialog")).toHaveTextContent(
      /warning goes away.*stays in search.*recorded as the reviewer/,
    );
    expect(sent).toEqual([]);
    await click("Mark as safe");
    expect(sent).toEqual([`${BASE}/mark-safe`]);
    expect(screen.queryByText("Suspicious")).toBeNull();
    expect(screen.getByText("Marked safe by a manager")).toBeInTheDocument();
  });

  it("AC-WEBRRV-03: an incomplete check does not read as a finding", async () => {
    version = {
      ...reviewable,
      injection_incomplete: true,
      injection_reason: "not judged: judge cap reached",
      checks: injection("incomplete", "Not fully checked"),
    };
    await open();
    expect(
      screen.getByText("Some sections were not checked for hidden instructions."),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Not fully checked")).toHaveLength(1); // the check does not repeat it
    expect(screen.queryByText(/judge cap|issue found|Suspicious/)).toBeNull();
    expect(screen.getByText("1 passed · 1 not fully checked")).toBeInTheDocument();
    // Still a warning: the document's own status must not turn green.
    expect(screen.getByText("Indexed, 7 chunks")).toHaveAttribute("data-tone", "warn");
  });

  it("FR-WEBRRV-06: an unknown check state is shown as text", async () => {
    version = { checks: injection("needs_review", "later") };
    await open();
    if (!screen.queryByText("needs review")) await click(/Security and quality checks/);
    expect(screen.getByText("needs review")).toBeInTheDocument();
  });

  it("AC-WEBRRV-06: an older backend gets no Mark as safe button", async () => {
    version = suspicious;
    access.value = accessValue(superAdminMe());
    await open();
    expect(screen.getByRole("button", { name: "Remove from search memo.pdf" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as safe memo.pdf" })).toBeNull();
  });
});
