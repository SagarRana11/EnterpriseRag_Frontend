import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { DriveAdmin } from "@/components/drive/drive-admin";

export default function DrivePage() {
  return (
    <RequireSession>
      <AppShell active="drive">
        <AccountHeader title="Google Drive" />
        <Suspense>
          <DriveAdmin />
        </Suspense>
      </AppShell>
    </RequireSession>
  );
}
