import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { DepartmentsAdmin } from "@/components/departments/departments-admin";

export const metadata: Metadata = { title: "Departments" };

export default function DepartmentsPage() {
  return (
    <RequireSession>
      <AppShell active="departments">
        <AccountHeader
          title="Departments"
          description="Decide who belongs to each department and what they can do."
        />
        <DepartmentsAdmin />
      </AppShell>
    </RequireSession>
  );
}
