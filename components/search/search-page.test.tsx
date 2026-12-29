import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SearchPage } from "./search-page";
import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";
import { takeHandOff } from "@/lib/ui/handoff";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const session = {
  user: { role: "admin" } as { role: string },
  authFetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
};
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));

// FR-WEBACC-03: page gates read the access context (Super Admin unless a test says otherwise).
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

// The selector has its own tests; here it starts on All and one button narrows it.
vi.mock("@/components/access/department-scope", () => ({
  DepartmentScopeSelect: ({ onChange }: { onChange: (scope: string[]) => void }) => (
    <button type="button" onClick={() => onChange(["loans"])}>
      Pick loans
    </button>
  ),
}));

const DOC = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const hit = (text: string, rerank: number | null, mmr: number | null) => ({
  text,
  citation: {
    document_id: DOC,
    title: "Handbook",
    filename: "handbook.pdf",
    version: 2,
    section: ["Leave", "Annual"],
    page_start: 4,
    page_end: 5,
    timestamp_start: null,
    timestamp_end: null,
  },
  scores: { rrf: 0.5, rerank, mmr_rank: mmr },
});

const query = () => screen.getByLabelText("Query");
function search(text: string) {
  fireEvent.change(query(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}
const body = (i = 0) => JSON.parse(String(session.authFetch.mock.calls[i][1]?.body)) as unknown;

beforeEach(() => {
  access.value = accessValue(superAdminMe());
  session.user = { role: "admin" };
  session.authFetch.mockReset();
  push.mockReset();
});

describe("AC-WEBSEARCH-04 roles", () => {
  it("D-0195: a Dept Admin searches without naming departments, never with all", async () => {
    access.value = accessValue(memberMe({ hr: "dept_admin", pay: "viewer" }));
    session.authFetch.mockResolvedValue(Response.json({ hits: [], degraded: [] }));
    render(<SearchPage />);
    search("leave");
    await screen.findByText("No matching chunks.");
    expect(body()).toEqual({ query: "leave" });
  });

  it.each(["viewer", "contributor"])("a %s sees no controls", (role) => {
    access.value = accessValue(memberMe({ hr: role }));
    render(<SearchPage />);
    expect(screen.getByText("Admins only.")).toBeTruthy();
    expect(screen.queryByLabelText("Query")).toBeNull();
  });
});

describe("AC-WEBSEARCH-02 client validation", () => {
  it.each([
    ["", "Enter a query."],
    ["x".repeat(2001), "Query is longer than 2000 characters."],
  ])("rejects %j without a request", (text, message) => {
    render(<SearchPage />);
    search(text);
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(session.authFetch).not.toHaveBeenCalled();
  });

  it("rejects a bad document id without a request", () => {
    render(<SearchPage />);
    fireEvent.change(screen.getByLabelText("Document ids (optional)"), {
      target: { value: `${DOC}, nope` },
    });
    search("leave");
    expect(screen.getByRole("alert").textContent).toBe("Not a document id: nope");
    expect(session.authFetch).not.toHaveBeenCalled();
  });
});

describe("AC-WEBSEARCH-03 results", () => {
  it("sends filters and shows hits in order with citation, scores and degraded banner", async () => {
    session.authFetch.mockResolvedValue(
      Response.json({
        hits: [hit("Annual leave is 24 days.", 0.91, 1), hit("Parental leave rules.", null, null)],
        degraded: ["rerank"],
      }),
    );
    render(<SearchPage />);
    fireEvent.change(screen.getByLabelText("Source"), { target: { value: "upload" } });
    fireEvent.change(screen.getByLabelText("Document ids (optional)"), {
      target: { value: DOC },
    });
    search("  annual leave  ");
    await screen.findByLabelText("Result 1");
    expect(session.authFetch.mock.calls[0][0]).toBe("/api/retrieval/search");
    // AC-WEBACC-04: a Super Admin search defaults to departments "all".
    expect(body()).toEqual({
      query: "annual leave",
      source: "upload",
      document_ids: [DOC],
      departments: "all",
    });
    const first = screen.getByLabelText("Result 1");
    expect(first.textContent).toContain("Annual leave is 24 days.");
    expect(first.textContent).toContain("Handbook");
    expect(first.textContent).toContain("v2 · Leave › Annual · pp. 4–5");
    expect(first.textContent).toContain("0.9100");
    expect(screen.getByLabelText("Result 2").textContent).toContain("—");
    expect(screen.getByRole("status").textContent).toContain("reranking");
  });

  it("clamps long text behind Show more", async () => {
    session.authFetch.mockResolvedValue(
      Response.json({ hits: [hit("a".repeat(700), 0.5, 1)], degraded: [] }),
    );
    render(<SearchPage />);
    search("long");
    const card = await screen.findByLabelText("Result 1");
    expect(card.textContent).not.toContain("a".repeat(700));
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(card.textContent).toContain("a".repeat(700));
  });
});

describe("FR-WEBSEARCH-04 clamped text", () => {
  it("shows the matching part of a long passage before Show more", async () => {
    const text = `${"Other rules apply. ".repeat(60)}Loans are charged off at 120 days.`;
    session.authFetch.mockResolvedValue(Response.json({ hits: [hit(text, 0.5, 1)], degraded: [] }));
    render(<SearchPage />);
    search("when are loans charged off");
    const card = await screen.findByLabelText("Result 1");
    expect(card.textContent).toContain("charged off at 120 days");
    expect(card.textContent).not.toContain(text);
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(card.textContent).toContain(text);
  });
});

describe("AC-WEBSEARCH-05 empty, errors, recent", () => {
  it("shows no-match and backend error messages", async () => {
    session.authFetch
      .mockResolvedValueOnce(Response.json({ hits: [], degraded: [] }))
      .mockResolvedValueOnce(Response.json({ detail: "search unavailable" }, { status: 503 }));
    render(<SearchPage />);
    search("nothing");
    await screen.findByText("No matching chunks.");
    search("again");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("search unavailable"));
    expect(screen.queryByText("No matching chunks.")).toBeNull();
  });

  it("re-runs a recent query with one click", async () => {
    session.authFetch.mockImplementation(() =>
      Promise.resolve(Response.json({ hits: [], degraded: [] })),
    );
    render(<SearchPage />);
    search("first query");
    await screen.findByText("No matching chunks.");
    search("second query");
    await waitFor(() => expect(session.authFetch).toHaveBeenCalledTimes(2));
    const recent = await screen.findByRole("button", { name: "first query" });
    fireEvent.click(recent);
    await waitFor(() => expect(session.authFetch).toHaveBeenCalledTimes(3));
    expect(body(2)).toEqual({ query: "first query", departments: "all" });
  });
});

describe("Ask Assistant", () => {
  it("hands the searched question and its departments to the Assistant", async () => {
    session.authFetch.mockResolvedValue(
      Response.json({ hits: [hit("A deviation is any approval.", 0.7, 1)], degraded: [] }),
    );
    render(<SearchPage />);
    expect(screen.queryByRole("button", { name: "Ask Assistant" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pick loans" }));
    search("what is a deviation?");
    const ask = await screen.findByRole("button", { name: "Ask Assistant" });
    // Text typed after the search does not change what the shown results belong to.
    fireEvent.change(query(), { target: { value: "something else" } });
    fireEvent.click(ask);
    expect(push).toHaveBeenCalledWith("/");
    expect(takeHandOff("ask")).toEqual({ text: "what is a deviation?", scope: ["loans"] });
  });
});
