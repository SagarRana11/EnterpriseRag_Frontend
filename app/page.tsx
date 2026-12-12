import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { HealthStatus } from "@/components/health-status";

export default function Home() {
  return (
    <RequireSession>
      <AppShell>
        <AccountHeader />
        <HealthStatus />
      </AppShell>
    </RequireSession>
  );
}
