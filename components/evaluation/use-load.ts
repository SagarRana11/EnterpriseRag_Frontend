import { useCallback, useEffect, useState } from "react";

import { useSession } from "@/components/auth/session-provider";

// Loads JSON from `url`. A failed reload keeps the last data; a new url starts empty.
export function useLoad<T>(url: string | null) {
  const { authFetch } = useSession();
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ url: string; data: T | null; failed: boolean } | null>(null);

  useEffect(() => {
    if (!url) return;
    let live = true;
    void (async () => {
      let data: T | null = null;
      try {
        const resp = await authFetch(url);
        if (resp.ok) data = (await resp.json()) as T;
      } catch {
        // Shown as a failed load below.
      }
      if (!live) return;
      setState((prev) =>
        data === null
          ? { url, data: prev?.url === url ? prev.data : null, failed: true }
          : { url, data, failed: false },
      );
    })();
    return () => {
      live = false;
    };
  }, [authFetch, url, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = state && state.url === url ? state : null;
  // `answer` is new with every reply, also when it says the same.
  return { data: current?.data ?? null, failed: current?.failed ?? false, answer: state, reload };
}

export type Notice = { kind: "ok" | "error"; text: string } | null;

// The backend's own message when it sent one, else the fallback.
export async function detail(resp: Response, fallback: string): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown };
    if (typeof body.detail === "string" && body.detail !== "Forbidden") return body.detail;
  } catch {
    // Not JSON: use the fallback.
  }
  return resp.status === 403 ? "You are not allowed to do that." : fallback;
}

export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
