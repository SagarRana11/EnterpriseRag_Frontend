"use client";

import { useAccess } from "@/components/access/access-provider";
import { AccessPending } from "@/components/access/access-pending";
import { HealthStatus } from "@/components/health-status";
import { OrchestrationPage } from "@/components/orchestration/orchestration-page";
import ui from "@/components/ui/ui.module.css";
import { canAsk } from "@/lib/access/ability";

import styles from "./home.module.css";

// FR-WEBORCH-07: Home is the assistant and nothing else.
export function HomePage() {
  const { status, me } = useAccess();
  if (status === "ready" && canAsk(me)) return <OrchestrationPage />;
  return (
    <div className={styles.page}>
      {status !== "ready" ? (
        <AccessPending status={status} />
      ) : (
        <section className={ui.empty}>
          <strong>Your account is ready</strong>
          Nothing is shared with you yet. Ask a department admin for a role.
        </section>
      )}
      {/* Tells a broken backend apart from missing permissions. */}
      {status === "error" && <HealthStatus />}
    </div>
  );
}
