import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OrchestrationPage } from "./orchestration-page";
import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";
import { handOff } from "@/lib/ui/handoff";

const session = vi.hoisted(() => ({
  user: { role: "admin" } as { role: string } | null,
  authFetch: vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(),
}));

vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));

// FR-WEBACC-03: page gates read the access context (Super Admin unless a test says otherwise).
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

// The selector has its own tests; here it stays on its default (All).
vi.mock("@/components/access/department-scope", () => ({ DepartmentScopeSelect: () => null }));

const ID = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";

function sse(frames: [string, object][]): Response {
  const text = frames.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");
  return new Response(text, { headers: { "content-type": "text/event-stream" } });
}

afterEach(() => {
  session.authFetch.mockReset();
  session.user = { role: "admin" };
  access.value = accessValue(superAdminMe());
});

describe("AC-WEBORCH-04 orchestration page", () => {
  it.each(["viewer", "contributor", "dept_admin"])(
    "D-0195: a %s chats in their departments, without steps or sources",
    async (role) => {
      access.value = accessValue(memberMe({ hr: role }));
      session.authFetch.mockImplementation((url) =>
        Promise.resolve(
          url === "/api/conversations"
            ? Response.json({ id: ID }, { status: 201 })
            : sse([
                ["step", { name: "searching" }],
                ["token", { text: "Leave is 24 days." }],
                ["done", { message_id: "m" }],
              ]),
        ),
      );
      render(<OrchestrationPage />);
      fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Leave?" } });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
      });
      expect(await screen.findByText("Leave is 24 days.")).toBeTruthy();
      expect(JSON.parse(String(session.authFetch.mock.calls[1][1]?.body))).toEqual({
        content: "Leave?",
      });
      expect(screen.queryByLabelText("Agent flow")).toBeNull();
      expect(screen.queryByRole("button", { name: /Show the steps/ })).toBeNull();
    },
  );

  it("shows no controls to someone without a department", () => {
    access.value = accessValue(memberMe({}));
    render(<OrchestrationPage />);
    expect(screen.getByText(/You have no department yet/)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("streams the answer and draws L2 lanes and node details", async () => {
    session.authFetch.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/conversations"
          ? Response.json({ id: ID }, { status: 201 })
          : sse([
              ["step", { name: "classifying" }],
              [
                "trace",
                { node: "classify", data: { intent: "knowledge", complex: true, route: "l2" } },
              ],
              ["step", { name: "planning" }],
              [
                "trace",
                {
                  node: "plan",
                  data: {
                    subquestions: ["Full-time leave", "Part-time leave", "Contractor leave"],
                  },
                },
              ],
              ["step", { name: "searching" }],
              [
                "trace",
                {
                  node: "retrieve_many",
                  data: {
                    loop: 0,
                    queries: ["a", "b"],
                    hyde_count: 0,
                    degraded: [],
                    hits: [
                      {
                        n: 1,
                        document_id: "d",
                        title: "Leave policy",
                        page_start: 3,
                        page_end: 3,
                        section: ["Annual"],
                        score: 0.91,
                        snippet: "Full-time staff get 24 days.",
                      },
                    ],
                  },
                },
              ],
              ["step", { name: "answering" }],
              ["token", { text: "Full-time get 24 days." }],
              ["trace", { node: "answer", data: { outcome: "answered", cited: [1] } }],
              ["done", { message_id: "m" }],
            ]),
      ),
    );
    render(<OrchestrationPage />);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Compare leave" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    });
    expect(await screen.findByText("Full-time get 24 days.")).toBeTruthy();
    expect(screen.getByText("Contractor leave")).toBeTruthy();
    expect(screen.getByText("Split into 3 sub-questions")).toBeTruthy();
    expect(screen.getByText("Deep (L2)")).toBeTruthy();
    expect(screen.getByText("Answered")).toBeTruthy();
    const [, init] = session.authFetch.mock.calls[1];
    // AC-WEBACC-04: a Super Admin chat defaults to departments "all" (D-0130).
    expect(JSON.parse(String(init?.body))).toEqual({
      content: "Compare leave",
      departments: "all",
    });

    fireEvent.click(screen.getByRole("button", { name: /Merged search/ }));
    expect(screen.getByText("Full-time staff get 24 days.")).toBeTruthy();
    expect(screen.getByText("0.91")).toBeTruthy();
  });

  it("shows a backend error before the stream", async () => {
    session.authFetch.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/conversations"
          ? Response.json({ id: ID }, { status: 201 })
          : Response.json({ detail: "rate limit exceeded" }, { status: 429 }),
      ),
    );
    render(<OrchestrationPage />);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "hi" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    });
    expect(await screen.findByText("rate limit exceeded")).toBeTruthy();
  });
});

describe("question handed over from Search", () => {
  it("is sent on open, within the departments that were searched", async () => {
    session.authFetch.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/conversations"
          ? Response.json({ id: ID }, { status: 201 })
          : sse([
              ["token", { text: "An approval outside policy." }],
              ["done", { message_id: "m" }],
            ]),
      ),
    );
    handOff("ask", "what is a deviation?", ["loans"]);
    render(<OrchestrationPage />);
    expect(await screen.findByText("An approval outside policy.")).toBeTruthy();
    const [, init] = session.authFetch.mock.calls[1];
    expect(JSON.parse(String(init?.body))).toEqual({
      content: "what is a deviation?",
      departments: ["loans"],
    });
  });
});
