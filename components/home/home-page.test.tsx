import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";
import { handOff } from "@/lib/ui/handoff";

import { HomePage } from "./home-page";

const session = vi.hoisted(() => ({
  authFetch: vi.fn<(url: string) => Promise<Response>>(),
}));
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));
vi.mock("@/components/access/department-scope", () => ({ DepartmentScopeSelect: () => null }));
vi.mock("@/components/health-status", () => ({ HealthStatus: () => null }));

beforeEach(() => {
  access.value = accessValue(superAdminMe());
  session.authFetch.mockReset().mockResolvedValue(Response.json([]));
});

const answers = (text: string) =>
  session.authFetch.mockImplementation((url) =>
    Promise.resolve(
      url === "/api/conversations"
        ? Response.json({ id: "c1" }, { status: 201 })
        : new Response(
            `event: token\ndata: ${JSON.stringify({ text })}\n\nevent: done\ndata: {"message_id":"m"}\n\n`,
          ),
    ),
  );
const ask = (text: string) => {
  const box = screen.getByLabelText("Message");
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: "Enter" });
};

describe("Home", () => {
  it.each([
    ["a Super Admin", superAdminMe()],
    ["a Dept Admin", memberMe({ fin: "dept_admin" })],
  ])("is only the assistant for %s: no search, no documents", (_, me) => {
    access.value = accessValue(me);
    render(<HomePage />);
    expect(screen.getByLabelText("Message")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Search" })).toBeNull();
    expect(session.authFetch).not.toHaveBeenCalled();
  });

  it("AC-WEBORCH-05: answers on Home, then starts over with New conversation", async () => {
    answers("Leave is 24 days.");
    render(<HomePage />);
    ask("leave policy");
    expect(await screen.findByText("Leave is 24 days.")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "New conversation" }));
    expect(screen.getByRole("heading", { name: "What do you need to know?" })).toBeInTheDocument();
  });

  it("FR-WEBORCH-07: asks a question from the command menu while Home is open", async () => {
    answers("From the menu.");
    render(<HomePage />);
    // Let the check for a waiting question on open pass first.
    await act(() => new Promise((done) => setTimeout(done, 5)));
    act(() => handOff("ask", "leave policy"));
    expect(await screen.findByText("From the menu.")).toBeInTheDocument();
  });

  it("D-0195: a viewer can ask from Home", async () => {
    access.value = accessValue(memberMe({ fin: "viewer" }));
    answers("Leave is 24 days.");
    render(<HomePage />);
    expect(screen.queryByText("Your account is ready")).toBeNull();
    ask("leave policy");
    expect(await screen.findByText("Leave is 24 days.")).toBeInTheDocument();
  });

  it("offers someone without a department no controls and makes no calls", () => {
    access.value = accessValue(memberMe({}));
    render(<HomePage />);
    expect(screen.getByText("Your account is ready")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(session.authFetch).not.toHaveBeenCalled();
  });
});
