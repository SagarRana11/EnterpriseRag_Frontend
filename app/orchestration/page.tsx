import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { OrchestrationPage } from "@/components/orchestration/orchestration-page";

export const metadata: Metadata = { title: "Assistant" };

export default function Page() {
  return (
    <RequireSession>
      <AppShell active="orchestration">
        <AccountHeader title="Assistant" />
        <OrchestrationPage />
      </AppShell>
    </RequireSession>
  );
}
