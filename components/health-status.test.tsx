import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HEALTH_URL, HealthStatus } from "./health-status";

function mockFetch(impl: () => Promise<unknown>) {
  const fn = vi.fn(impl);
  vi.stubGlobal("fetch", fn);
  return fn;
}

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AC-FND-08 HealthStatus", () => {
  it("shows healthy and each dependency when backend is ok", async () => {
    const fetchFn = mockFetch(() =>
      jsonResponse({ status: "ok", dependencies: { postgres: "ok", redis: "ok" } }),
    );
    render(<HealthStatus />);
    expect(await screen.findByText("Backend: healthy")).toBeInTheDocument();
    expect(screen.getByText("postgres: ok")).toBeInTheDocument();
    expect(screen.getByText("redis: ok")).toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledWith(HEALTH_URL, { cache: "no-store" });
  });

  it("shows unhealthy and the failed dependency on 503", async () => {
    mockFetch(() =>
      jsonResponse({ status: "error", dependencies: { postgres: "ok", redis: "down" } }, 503),
    );
    render(<HealthStatus />);
    expect(await screen.findByText("Backend: unhealthy")).toBeInTheDocument();
    expect(screen.getByText("redis: down")).toBeInTheDocument();
  });

  it("shows unreachable when the request fails", async () => {
    mockFetch(() => Promise.reject(new TypeError("network")));
    render(<HealthStatus />);
    expect(await screen.findByText("Backend: unreachable")).toBeInTheDocument();
  });

  it.each([
    ["500 with JSON detail", () => jsonResponse({ detail: "boom" }, 500)],
    ["200 with unexpected shape", () => jsonResponse({ detail: "x" })],
    ["non-JSON body", () => Promise.resolve(new Response("<html>", { status: 502 }))],
  ])("shows unreachable on %s", async (_label, impl) => {
    mockFetch(impl);
    render(<HealthStatus />);
    expect(await screen.findByText("Backend: unreachable")).toBeInTheDocument();
  });

  it("shows a loading state first", () => {
    mockFetch(() => new Promise(() => {}));
    render(<HealthStatus />);
    expect(screen.getByText("Checking backend…")).toBeInTheDocument();
  });
});
