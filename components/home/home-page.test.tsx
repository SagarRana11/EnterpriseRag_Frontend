import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";
import { takeHandOff } from "@/lib/ui/handoff";

import { HomePage } from "./home-page";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const session = vi.hoisted(() => ({
  authFetch: vi.fn<(url: string) => Promise<Response>>(),
}));
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));
vi.mock("@/components/health-status", () => ({ HealthStatus: () => null }));

const doc = (id: string, title: string, status: string, updated: string) => ({
  id,
  title,
  source: "upload",
  active_version_id: null,
  latest_version: { id: `${id}-v`, status, mime_type: "application/pdf", size_bytes: 1 },
  updated_at: updated,
});

beforeEach(() => {
  push.mockReset();
  access.value = accessValue(superAdminMe());
  session.authFetch.mockReset().mockResolvedValue(Response.json([]));
});

describe("Home", () => {
  it.each([
    ["Ask", "ask", "/orchestration"],
    ["Search", "search", "/search"],
  ] as const)("%s hands the text to its page without putting it in the URL", (name, target, to) => {
    render(<HomePage />);
    if (name === "Search") fireEvent.click(screen.getByRole("button", { name }));
    const box = screen.getByLabelText("Question or search");
    fireEvent.change(box, { target: { value: "leave policy" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(push).toHaveBeenCalledWith(to);
    expect(takeHandOff(target)?.text).toBe("leave policy");
  });

  it("shows newest documents first with counts by state", async () => {
    session.authFetch.mockResolvedValue(
      Response.json([
        doc("a", "Old", "ready", "2026-01-01T00:00:00Z"),
        doc("b", "New", "quarantined", "2026-02-01T00:00:00Z"),
      ]),
    );
    render(<HomePage />);
    const items = await screen.findAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual([
      expect.stringContaining("New"),
      expect.stringContaining("Old"),
    ]);
    expect(screen.getByText("1 needs attention")).toBeInTheDocument();
  });

  it("says so when documents cannot be loaded", async () => {
    session.authFetch.mockResolvedValue(new Response(null, { status: 503 }));
    render(<HomePage />);
    expect(await screen.findByText(/Could not load your documents/)).toBeInTheDocument();
  });

  it("shows a contributor the documents but no question box", async () => {
    access.value = accessValue(memberMe({ fin: "contributor" }));
    render(<HomePage />);
    expect(await screen.findByText("Nothing to search yet")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("link", { name: "Connect Google Drive" })).toBeNull();
  });

  it("offers a viewer no controls and makes no calls", () => {
    access.value = accessValue(memberMe({ fin: "viewer" }));
    render(<HomePage />);
    expect(screen.getByText("Your account is ready")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(session.authFetch).not.toHaveBeenCalled();
  });
});
