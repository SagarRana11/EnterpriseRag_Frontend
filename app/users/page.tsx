import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { UsersAdmin } from "@/components/users/users-admin";

export const metadata: Metadata = { title: "Users" };

export default function UsersPage() {
  return (
    <RequireSession>
      <AppShell active="users">
        <AccountHeader title="Users" description="Create accounts and decide who can sign in." />
        <UsersAdmin />
      </AppShell>
    </RequireSession>
  );
}
