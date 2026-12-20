import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { DepartmentsAdmin } from "@/components/departments/departments-admin";

export default function DepartmentsPage() {
  return (
    <RequireSession>
      <AppShell active="departments">
        <AccountHeader title="Departments" />
        <DepartmentsAdmin />
      </AppShell>
    </RequireSession>
  );
}
