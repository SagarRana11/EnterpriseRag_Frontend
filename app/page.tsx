import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { HomePage } from "@/components/home/home-page";

export default function Home() {
  return (
    <RequireSession>
      <AppShell>
        <AccountHeader />
        <HomePage />
      </AppShell>
    </RequireSession>
  );
}
