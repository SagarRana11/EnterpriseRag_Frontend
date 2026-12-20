import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { OrchestrationPage } from "@/components/orchestration/orchestration-page";

export default function OrchestrationRoute() {
  return (
    <RequireSession>
      <AppShell active="orchestration">
        <AccountHeader title="Agent flow" />
        <OrchestrationPage />
      </AppShell>
    </RequireSession>
  );
}
