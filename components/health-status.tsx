"use client";

import { useEffect, useState } from "react";

import styles from "./health-status.module.css";
import ui from "./ui/ui.module.css";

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

  if (state.kind === "loading") {
    return (
      <section className={styles.panel}>
        <p role="status" className={styles.summary}>
          Checking backend…
        </p>
      </section>
    );
  }
  if (state.kind === "unreachable") {
    return (
      <section className={styles.panel}>
        <p role="status" className={styles.summary}>
          <span className={styles.dotDown} aria-hidden="true" />
          Backend: unreachable
        </p>
      </section>
    );
  }

  const { health } = state;
  const ok = health.status === "ok";
  return (
    <section className={styles.panel} aria-labelledby="health-title">
      <h2 id="health-title" className={ui.srOnly}>
        System health
      </h2>
      <p role="status" className={styles.summary}>
        <span className={ok ? styles.dotOk : styles.dotDown} aria-hidden="true" />
        Backend: {ok ? "healthy" : "unhealthy"}
      </p>
      <ul className={styles.list}>
        {Object.entries(health.dependencies).map(([name, status]) => (
          <li key={name} className={status === "ok" ? styles.ok : styles.down}>
            {name}: {status}
          </li>
        ))}
      </ul>
    </section>
  );
}
