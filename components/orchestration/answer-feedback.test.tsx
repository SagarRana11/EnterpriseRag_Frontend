import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { accessValue, superAdminMe } from "@/lib/access/test-access";

import { OrchestrationPage } from "./orchestration-page";

const session = vi.hoisted(() => ({
  authFetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
}));
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));
vi.mock("@/components/access/access-provider", () => ({
  useAccess: () => accessValue(superAdminMe()),
}));
vi.mock("@/components/access/department-scope", () => ({ DepartmentScopeSelect: () => null }));

const ID = "8b6c3a52-6f4e-4c1e-9a55-0b1f4b8f2d11";
const MSG = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
const TOKEN = 'event: token\ndata: {"text":"24 days."}\n\n';
const DONE = `event: done\ndata: {"message_id":"${MSG}"}\n\n`;

let rate: () => Promise<Response>;
let stream: () => BodyInit;

beforeEach(() => {
  rate = () => Promise.resolve(Response.json({}));
  stream = () => TOKEN + DONE;
  session.authFetch.mockReset().mockImplementation((url) => {
    if (url === "/api/conversations") return Promise.resolve(Response.json({ id: ID }));
    if (url.endsWith("/feedback")) return rate();
    return Promise.resolve(
      new Response(stream(), { headers: { "content-type": "text/event-stream" } }),
    );
  });
});

async function ask() {
  render(<OrchestrationPage />);
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Leave?" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
  });
  await screen.findByText("24 days.");
}
const good = () => screen.getByRole("button", { name: "Good answer" });
const bad = () => screen.getByRole("button", { name: "Bad answer" });
const press = (b: HTMLElement) => act(async () => void fireEvent.click(b));
const ratings = () => session.authFetch.mock.calls.filter(([url]) => url.endsWith("/feedback"));

describe("answer feedback", () => {
  it("AC-WEBFB-02: rates the right message, replaces the rating, ignores a repeat", async () => {
    await ask();
    await press(good());
    expect(good().getAttribute("aria-pressed")).toBe("true");
    await press(good());
    await press(bad());
    expect(good().getAttribute("aria-pressed")).toBe("false");
    expect(ratings().map(([url, init]) => [url, init?.method, init?.body])).toEqual([
      [`/api/conversations/${ID}/messages/${MSG}/feedback`, "PUT", '{"rating":"up"}'],
      [`/api/conversations/${ID}/messages/${MSG}/feedback`, "PUT", '{"rating":"down"}'],
    ]);
  });

  it("AC-WEBFB-03: an interrupted answer cannot be rated", async () => {
    stream = () => TOKEN;
    await ask();
    expect(screen.getByText(/was interrupted/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Good answer" })).toBeNull();
  });

  it("AC-WEBFB-03: an answer still streaming cannot be rated", async () => {
    stream = () => new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode(TOKEN)) });
    await ask();
    expect(screen.queryByRole("button", { name: "Good answer" })).toBeNull();
  });

  it("AC-WEBFB-04: a failed save brings the earlier rating back and says so", async () => {
    await ask();
    await press(good());
    rate = () => Promise.resolve(new Response(null, { status: 500 }));
    await press(bad());
    expect(good().getAttribute("aria-pressed")).toBe("true");
    expect(bad().getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
  });

  it("FR-WEBFB-02: a second choice waits until the first is saved", async () => {
    let answer: (r: Response) => void = () => {};
    rate = () => new Promise((resolve) => (answer = resolve));
    await ask();
    await press(good());
    await press(bad());
    expect(ratings()).toHaveLength(1);
    expect(bad().getAttribute("aria-disabled")).toBe("true");
    await act(async () => answer(Response.json({})));
    await press(bad());
    expect(ratings()).toHaveLength(2);
  });

  it("AC-WEBCON-04: the conversation can be exported once it has an answer", async () => {
    const url = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: url, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await ask();
    await press(screen.getByRole("button", { name: "Export" }));
    expect(url).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    click.mockRestore();
  });
});
