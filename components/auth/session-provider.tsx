"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { errorMessage } from "@/lib/auth/messages";

export interface SessionUser {
  id: string;
  email: string;
  role: "admin" | "user";
  tenant_id: string;
  must_change_password: boolean;
}

export type SessionStatus = "loading" | "anonymous" | "authenticated";

type Result = { ok: true } | { ok: false; error: string };

interface SessionValue {
  status: SessionStatus;
  user: SessionUser | null;
  login(email: string, password: string): Promise<Result>;
  logout(): Promise<void>;
  changePassword(current: string, next: string): Promise<Result>;
  authFetch(input: string, init?: RequestInit): Promise<Response>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}

function withAuth(init: RequestInit | undefined, token: string | null): RequestInit {
  const headers = new Headers(init?.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);
  return { ...init, headers };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  // FR-WEBAUTH-03: the access token lives only in memory (a ref, never storage).
  const tokenRef = useRef<string | null>(null);
  const refreshing = useRef<Promise<boolean> | null>(null);
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUser] = useState<SessionUser | null>(null);

  const signOutLocally = useCallback(() => {
    tokenRef.current = null;
    setUser(null);
    setStatus("anonymous");
  }, []);

  // One refresh in flight per tab: concurrent 401s share it, so the rotated token is not reused
  // (reuse detection, FR-AUTH-05). Cross-tab races are accepted (TD-0029).
  const refresh = useCallback((): Promise<boolean> => {
    refreshing.current ??= fetch("/api/auth/refresh", { method: "POST" })
      .then(async (resp) => {
        if (!resp.ok) return false;
        tokenRef.current = ((await resp.json()) as { access_token: string }).access_token;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshing.current = null;
      });
    return refreshing.current;
  }, []);

  // FR-WEBAUTH-05: one refresh and one retry on 401, then sign out.
  const authFetch = useCallback(
    async (input: string, init?: RequestInit): Promise<Response> => {
      const first = await fetch(input, withAuth(init, tokenRef.current));
      if (first.status !== 401) return first;
      if (!(await refresh())) {
        signOutLocally();
        return first;
      }
      const second = await fetch(input, withAuth(init, tokenRef.current));
      if (second.status === 401) signOutLocally();
      return second;
    },
    [refresh, signOutLocally],
  );

  const loadUser = useCallback(async (): Promise<boolean> => {
    const resp = await authFetch("/api/auth/me");
    if (!resp.ok) return false;
    setUser((await resp.json()) as SessionUser);
    setStatus("authenticated");
    return true;
  }, [authFetch]);

  // FR-WEBAUTH-04: restore the session from the refresh cookie on page load.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = (await refresh()) && (await loadUser());
      if (!ok && !cancelled) signOutLocally();
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh, loadUser, signOutLocally]);

  const login = useCallback(
    async (email: string, password: string): Promise<Result> => {
      let resp: Response;
      try {
        resp = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
      } catch {
        return { ok: false, error: "Service unavailable. Try again later." };
      }
      if (!resp.ok) return { ok: false, error: await errorMessage(resp) };
      tokenRef.current = ((await resp.json()) as { access_token: string }).access_token;
      if (!(await loadUser())) {
        signOutLocally();
        return { ok: false, error: "Service unavailable. Try again later." };
      }
      return { ok: true };
    },
    [loadUser, signOutLocally],
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", withAuth({ method: "POST" }, tokenRef.current));
    } finally {
      signOutLocally();
    }
  }, [signOutLocally]);

  const changePassword = useCallback(
    async (current: string, next: string): Promise<Result> => {
      // Refresh first: the backend answers a wrong current password with 401 too, so after a
      // fresh token a 401 can only mean the password was wrong (no retry, no sign-out).
      if (!(await refresh())) {
        signOutLocally();
        return { ok: false, error: "Your session expired. Sign in again." };
      }
      let resp: Response;
      try {
        resp = await fetch(
          "/api/auth/password",
          withAuth(
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ current_password: current, new_password: next }),
            },
            tokenRef.current,
          ),
        );
      } catch {
        return { ok: false, error: "Service unavailable. Try again later." };
      }
      if (resp.ok) {
        tokenRef.current = ((await resp.json()) as { access_token: string }).access_token;
        await loadUser();
        return { ok: true };
      }
      if (resp.status === 401) return { ok: false, error: "Current password is incorrect." };
      if (resp.status === 422) {
        return {
          ok: false,
          error: "New password must be 12 to 128 characters and meet the password policy.",
        };
      }
      return { ok: false, error: await errorMessage(resp) };
    },
    [refresh, loadUser, signOutLocally],
  );

  const value = useMemo(
    () => ({ status, user, login, logout, changePassword, authFetch }),
    [status, user, login, logout, changePassword, authFetch],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
