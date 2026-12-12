import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { SearchPage } from "@/components/search/search-page";

export default function SearchRoute() {
  return (
    <RequireSession>
      <AppShell active="search">
        <AccountHeader title="Search" />
        <SearchPage />
      </AppShell>
    </RequireSession>
  );
}
