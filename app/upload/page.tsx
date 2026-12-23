import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { UploadReport } from "@/components/upload/upload-report";

export const metadata: Metadata = { title: "Upload" };

export default function Page() {
  return (
    <RequireSession>
      <AppShell active="upload">
        <AccountHeader
          title="Upload"
          description="Add documents and follow each one through its checks."
        />
        <UploadReport />
      </AppShell>
    </RequireSession>
  );
}
