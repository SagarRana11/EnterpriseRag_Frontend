import type { Metadata } from "next";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { DocumentsPage } from "@/components/documents/documents-page";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return (
    <RequireSession>
      <AppShell active="documents">
        <AccountHeader
          title="Documents"
          description="Add files from your computer or Google Drive, and follow each one until it can be searched."
        />
        <Suspense>
          <DocumentsPage />
        </Suspense>
      </AppShell>
    </RequireSession>
  );
}
