import type { Metadata } from "next";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { DriveAdmin } from "@/components/drive/drive-admin";

export const metadata: Metadata = { title: "Google Drive" };

export default function Page() {
  return (
    <RequireSession>
      <AppShell active="drive">
        <AccountHeader
          title="Google Drive"
          description="Connect an account and choose what to keep in sync."
        />
        <Suspense>
          <DriveAdmin />
        </Suspense>
      </AppShell>
    </RequireSession>
  );
}
