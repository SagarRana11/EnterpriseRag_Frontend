"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { useSession } from "@/components/auth/session-provider";
import { type AppAbility, buildAbility, type Me } from "@/lib/access/ability";

interface AccessValue {
  status: "loading" | "ready" | "error";
  me: Me | null;
  ability: AppAbility;
}

const AccessContext = createContext<AccessValue | null>(null);

export function useAccess(): AccessValue {
  const value = useContext(AccessContext);
  if (!value) throw new Error("useAccess must be used inside AccessProvider");
  return value;
}

// FR-WEBACC-03: load /access/me once per signed-in user; UI gates read the ability from here.
export function AccessProvider({ children }: { children: ReactNode }) {
  const { status: session, user, authFetch } = useSession();
  const [state, setState] = useState<{
    userId: string | null;
    status: AccessValue["status"];
    me: Me | null;
  }>({ userId: null, status: "loading", me: null });
  const userId = session === "authenticated" ? (user?.id ?? null) : null;

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      try {
        const resp = await authFetch("/api/access/me");
        if (!resp.ok) throw new Error(String(resp.status));
        const me = (await resp.json()) as Me;
        if (live) setState({ userId, status: "ready", me });
      } catch {
        if (live) setState({ userId, status: "error", me: null });
      }
    })();
    return () => {
      live = false;
    };
  }, [authFetch, userId]);

  const current =
    state.userId === userId ? state : { userId, status: "loading" as const, me: null };
  const value = useMemo<AccessValue>(
    () => ({ status: current.status, me: current.me, ability: buildAbility(current.me) }),
    [current.status, current.me],
  );
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}
