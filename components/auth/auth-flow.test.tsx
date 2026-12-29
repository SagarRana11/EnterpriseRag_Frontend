import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoginForm } from "./login-form";
import { RequireSession } from "./require-session";
import { SessionProvider } from "./session-provider";

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/docs",
  useSearchParams: () => search,
}));

const user = {
  id: "u1",
  email: "ana@example.com",
  role: "admin",
  tenant_id: "t1",
  must_change_password: false,
};

type Handler = (url: string, init: RequestInit) => Response;

function stubBackend(handler: Handler) {
  const fn = vi.fn((url: string, init: RequestInit = {}) => Promise.resolve(handler(url, init)));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const auth = (init: RequestInit) => new Headers(init.headers).get("authorization");
const token = (t: string) => Response.json({ access_token: t, expires_in: 900 });

beforeEach(() => {
  replace.mockReset();
  search = new URLSearchParams();
});
afterEach(() => vi.unstubAllGlobals());

function protectedPage() {
  return render(
    <SessionProvider>
      <RequireSession>
        <p>secret page</p>
      </RequireSession>
    </SessionProvider>,
  );
}

describe("AC-WEBAUTH-04 session restore on load", () => {
  it("restores the session from the refresh cookie", async () => {
    stubBackend((url, init) => {
      if (url === "/api/auth/refresh") return token("acc-1");
      if (url === "/api/auth/me" && auth(init) === "Bearer acc-1") return Response.json(user);
      return new Response(null, { status: 401 });
    });
    protectedPage();
    expect(await screen.findByText("secret page")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("AC-WEBAUTH-08 protected pages redirect when signed out", () => {
  it("sends anonymous users to /login with returnTo", async () => {
    stubBackend(() => new Response(null, { status: 401 }));
    protectedPage();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?returnTo=%2Fdocs"));
    expect(screen.queryByText("secret page")).not.toBeInTheDocument();
  });

  it("ignores an external returnTo after login", async () => {
    search = new URLSearchParams({ returnTo: "https://evil.example" });
    let loggedIn = false;
    stubBackend((url) => {
      if (url === "/api/auth/refresh") return new Response(null, { status: 401 });
      if (url === "/api/auth/login") {
        loggedIn = true;
        return token("acc-1");
      }
      if (url === "/api/auth/me" && loggedIn) return Response.json(user);
      return new Response(null, { status: 401 });
    });
    render(
      <SessionProvider>
        <LoginForm />
      </SessionProvider>,
    );
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "ana@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });
});

describe("AC-WEBAUTH-01/02 login form", () => {
  function loginPage() {
    return render(
      <SessionProvider>
        <LoginForm />
      </SessionProvider>,
    );
  }

  async function submit() {
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "ana@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  }

  it("signs in and returns to the requested page", async () => {
    search = new URLSearchParams({ returnTo: "/docs" });
    let loggedIn = false;
    const fn = stubBackend((url, init) => {
      if (url === "/api/auth/refresh") return new Response(null, { status: 401 });
      if (url === "/api/auth/login") {
        loggedIn = true;
        return token("acc-1");
      }
      if (url === "/api/auth/me" && loggedIn && auth(init) === "Bearer acc-1") {
        return Response.json(user);
      }
      return new Response(null, { status: 401 });
    });
    const { AccountHeader } = await import("./account-header");
    render(
      <SessionProvider>
        <LoginForm />
        <RequireSession>
          <AccountHeader />
        </RequireSession>
      </SessionProvider>,
    );
    await submit();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/docs"));
    expect(await screen.findByText(user.email)).toBeInTheDocument();
    expect(screen.getByText(/\(admin\)/)).toBeInTheDocument();
    const loginCall = fn.mock.calls.find(([u]) => u === "/api/auth/login")!;
    expect(JSON.parse(loginCall[1]!.body as string)).toEqual({
      email: "ana@example.com",
      password: "pw",
    });
  });

  it("shows one generic message for bad credentials (BR-WEBAUTH-01)", async () => {
    stubBackend(() => new Response('{"detail":"Invalid credentials"}', { status: 401 }));
    loginPage();
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
  });

  it("shows the retry time on 429 (BR-WEBAUTH-02)", async () => {
    stubBackend((url) =>
      url === "/api/auth/login"
        ? new Response("{}", { status: 429, headers: { "retry-after": "30" } })
        : new Response(null, { status: 401 }),
    );
    loginPage();
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again in 30 s.");
  });

  it("shows service unavailable when the backend is down", async () => {
    stubBackend((url) =>
      url === "/api/auth/login"
        ? new Response("{}", { status: 502 })
        : new Response(null, { status: 401 }),
    );
    loginPage();
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Service unavailable");
  });
});

describe("AC-WEBAUTH-05 expired access token", () => {
  it("refreshes once and retries a 401", async () => {
    let refreshes = 0;
    stubBackend((url, init) => {
      if (url === "/api/auth/refresh") return token(`acc-${++refreshes}`);
      if (url === "/api/auth/me") {
        return auth(init) === `Bearer acc-${refreshes}`
          ? Response.json(user)
          : new Response(null, { status: 401 });
      }
      return new Response(null, { status: 401 });
    });
    protectedPage();
    expect(await screen.findByText("secret page")).toBeInTheDocument();
    expect(refreshes).toBe(1);
  });

  it("shares one refresh between concurrent 401s", async () => {
    const { useSession } = await import("./session-provider");
    let refreshes = 0;
    let fetchFromProbe: ((u: string) => Promise<Response>) | null = null;
    function Probe() {
      fetchFromProbe = useSession().authFetch;
      return null;
    }
    stubBackend((url, init) => {
      if (url === "/api/auth/refresh") return token(`acc-${++refreshes}`);
      if (url === "/api/auth/me") return Response.json(user);
      return auth(init) === `Bearer acc-${refreshes}` && refreshes > 1
        ? Response.json({})
        : new Response(null, { status: 401 });
    });
    render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(refreshes).toBe(1));
    await act(async () => {
      await Promise.all([fetchFromProbe!("/api/x"), fetchFromProbe!("/api/y")]);
    });
    expect(refreshes).toBe(2);
  });

  it("signs out when refresh fails", async () => {
    let first = true;
    stubBackend((url) => {
      if (url === "/api/auth/refresh") {
        const ok = first;
        first = false;
        return ok ? token("acc-1") : new Response(null, { status: 401 });
      }
      return new Response(null, { status: 401 });
    });
    protectedPage();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?returnTo=%2Fdocs"));
  });
});

describe("AC-WEBAUTH-06 temporary password gate", () => {
  it("shows only the change-password screen until the change succeeds", async () => {
    let mustChange = true;
    let refreshes = 0;
    stubBackend((url, init) => {
      if (url === "/api/auth/refresh") return token(`acc-${++refreshes}`);
      if (url === "/api/auth/me")
        return Response.json({ ...user, must_change_password: mustChange });
      if (url === "/api/auth/password") {
        const body = JSON.parse(init.body as string) as { current_password: string };
        if (body.current_password !== "temp-pass") return new Response("{}", { status: 401 });
        mustChange = false;
        return token("acc-new");
      }
      return new Response(null, { status: 401 });
    });
    protectedPage();
    expect(
      await screen.findByRole("heading", { name: "Change your password" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("secret page")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "wrong" } });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "a-long-new-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "a-long-new-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Current password is incorrect.");

    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "temp-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("secret page")).toBeInTheDocument();
  });

  it("rejects mismatched confirmation without calling the backend", async () => {
    const fn = stubBackend((url) => {
      if (url === "/api/auth/refresh") return token("acc-1");
      if (url === "/api/auth/me") return Response.json({ ...user, must_change_password: true });
      return new Response(null, { status: 500 });
    });
    protectedPage();
    fireEvent.change(await screen.findByLabelText("Current password"), {
      target: { value: "temp-pass" },
    });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "a-long-new-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "different-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("do not match");
    expect(fn.mock.calls.some(([u]) => u === "/api/auth/password")).toBe(false);
  });
});

describe("AC-WEBAUTH-07 logout", () => {
  it("calls logout with the access token and redirects", async () => {
    const { AccountHeader } = await import("./account-header");
    const fn = stubBackend((url) => {
      if (url === "/api/auth/refresh") return token("acc-1");
      if (url === "/api/auth/me") return Response.json(user);
      if (url === "/api/auth/logout") return new Response(null, { status: 204 });
      return new Response(null, { status: 401 });
    });
    render(
      <SessionProvider>
        <RequireSession>
          <AccountHeader />
        </RequireSession>
      </SessionProvider>,
    );
    expect(await screen.findByText(user.email)).toBeInTheDocument();
    expect(screen.getByText(/\(admin\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    const call = fn.mock.calls.find(([u]) => u === "/api/auth/logout")!;
    expect(auth(call[1]!)).toBe("Bearer acc-1");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?returnTo=%2Fdocs"));
  });
});
