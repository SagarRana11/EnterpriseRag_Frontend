"use client";

import { useEffect, useState } from "react";

type DependencyStatus = "ok" | "down";

interface HealthResponse {
  status: "ok" | "error";
  dependencies: Record<string, DependencyStatus>;
}

type State =
  { kind: "loading" } | { kind: "unreachable" } | { kind: "loaded"; health: HealthResponse };

export const HEALTH_URL = "/api/health";

export function HealthStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    // 503 still carries a JSON body naming the failed dependencies (FR-FND-02).
    fetch(HEALTH_URL, { cache: "no-store" })
      .then(async (resp) => {
        if (!resp.ok && resp.status !== 503) throw new Error(`HTTP ${resp.status}`);
        const body = (await resp.json()) as Partial<HealthResponse>;
        if (typeof body.dependencies !== "object" || body.dependencies === null) {
          throw new Error("unexpected health body");
        }
        return body as HealthResponse;
      })
      .then((health) => !cancelled && setState({ kind: "loaded", health }))
      .catch(() => !cancelled && setState({ kind: "unreachable" }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") return <p role="status">Checking backend…</p>;
  if (state.kind === "unreachable") return <p role="status">Backend: unreachable</p>;

  const { health } = state;
  return (
    <section>
      <p role="status">Backend: {health.status === "ok" ? "healthy" : "unhealthy"}</p>
      <ul>
        {Object.entries(health.dependencies).map(([name, status]) => (
          <li key={name}>
            {name}: {status}
          </li>
        ))}
      </ul>
    </section>
  );
}
