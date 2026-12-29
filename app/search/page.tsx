import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { SearchPage } from "@/components/search/search-page";

export const metadata: Metadata = { title: "Search" };

export default function Page() {
  return (
    <RequireSession>
      <AppShell active="search">
        <AccountHeader
          title="Search"
          description="See the exact passages the assistant would read."
        />
        <SearchPage />
      </AppShell>
    </RequireSession>
  );
}
