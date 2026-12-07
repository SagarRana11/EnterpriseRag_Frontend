import { AccountHeader } from "@/components/auth/account-header";
import home from "@/components/auth/home.module.css";
import { RequireSession } from "@/components/auth/require-session";
import { HealthStatus } from "@/components/health-status";

export default function Home() {
  return (
    <RequireSession>
      <main className={home.page}>
        <AccountHeader />
        <HealthStatus />
      </main>
    </RequireSession>
  );
}
